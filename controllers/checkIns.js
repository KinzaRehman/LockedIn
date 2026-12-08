// load the personal dashboard and save daily progress from both check-in forms
const mongoose = require('mongoose');
const Challenge = require('../models/Challenge');
const Participation = require('../models/Participation');
const CheckIn = require('../models/CheckIn');
const appDate = require('../utils/appDate');
const parseFormNumber = require('../utils/parseFormNumber');
const templates = require('../config/challengeTemplates');

// check membership and challenge dates in New York time
function canCheckIn(membership, today) {
  const challenge = membership?.challenge;
  return challenge && !membership.leftAt && today >= appDate(membership.joinedAt) &&
    today >= challenge.startDate && today <= challenge.endDate;
}

// index the results by KPI ID so each form input can find its value
function resultValues(results) {
  const values = {};
  for (const result of results) {
    values[String(result.kpiId)] = result.actual;
  }
  return values;
}

// use the same calculation as the leaderboard and round the score for display
function dailyScore(challenge, results) {
  return results.length ? Math.round(CheckIn.calculateDailyPercentage(challenge.dailyKpis, results)) : null;
}

// show the standalone form with saved values or the values that failed validation
function renderCheckIn(res, membership, today, results, error = '') {
  const challenge = membership.challenge;
  return res.status(error ? 400 : 200).render('check-in', {
    title: 'Locked In', challenge, today, values: resultValues(results),
    percentage: error ? null : dailyScore(challenge, results), error
  });
}

// load active challenges and past check-ins for the dashboard
async function renderDashboard(req, res, today, submission = {}) {
  const [created, memberships] = await Promise.all([
    Challenge.find({ createdBy: req.user.id }).sort({ createdAt: -1, _id: -1 }).lean(),
    Participation.find({ user: req.user.id }).sort({ joinedAt: -1 }).populate('challenge').lean()
  ]);
  const membershipIds = memberships.map(membership => membership._id);
  const filter = { participation: { $in: membershipIds } };
  const [pastCheckIns, todaysCheckIns] = await Promise.all([
    CheckIn.find({ ...filter, date: { $lt: today } }).select('participation -_id').lean(),
    CheckIn.find({ ...filter, date: today }).select('participation results -_id').lean()
  ]);

  const counts = new Map();
  for (const checkIn of pastCheckIns) {
    const id = String(checkIn.participation);
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  const todaysResults = new Map(todaysCheckIns.map(checkIn => [String(checkIn.participation), checkIn.results]));

  // use one entry per challenge even when the creator has also joined
  const challenges = new Map();
  for (const challenge of created) {
    challenges.set(String(challenge._id), { challenge, isOwner: true });
  }
  for (const membership of memberships) {
    const challenge = membership.challenge;
    if (!challenge || challenge.demoSeed) continue;
    const id = String(challenge._id);
    challenges.set(id, { challenge, membership, isOwner: Boolean(challenges.get(id)?.isOwner) });
  }

  const cards = [];
  const upcoming = [];
  const createdOnly = [];
  const past = [];
  // convert calendar dates at UTC midnight so daylight saving cannot change the day count
  const millisecondsPerDay = 86400000;
  for (const [challengeId, row] of challenges) {
    const { challenge, membership } = row;
    const membershipId = String(membership?._id);
    const results = todaysResults.get(membershipId) || [];
    row.daysLogged = (counts.get(membershipId) || 0) + (results.length ? 1 : 0);
    if (membership?.leftAt || challenge.endDate < today) {
      past.push(row);
    } else if (challenge.startDate > today || (membership && appDate(membership.joinedAt) > today)) {
      upcoming.push(row);
    } else if (canCheckIn(membership, today)) {
      const submitted = challengeId === submission.challengeId;
      const start = Date.parse(challenge.startDate);
      cards.push({
        ...row,
        day: (Date.parse(today) - start) / millisecondsPerDay + 1,
        duration: (Date.parse(challenge.endDate) - start) / millisecondsPerDay + 1,
        values: resultValues(submitted && submission.results ? submission.results : results),
        percentage: dailyScore(challenge, results),
        error: submitted ? submission.error : '',
        message: !submission.error && challengeId === req.query.saved && results.length ? 'Progress saved' : ''
      });
    } else {
      createdOnly.push(row);
    }
  }
  const groups = [
    { name: 'Upcoming', rows: upcoming },
    { name: 'Created challenges', rows: createdOnly },
    { name: 'Completed and past', rows: past }
  ];
  // A challenge can disappear from the dashboard if the submission crosses midnight
  const showPageError = submission.error && !cards.some(card => card.error);
  return res.status(submission.status || 200).render('dashboard', {
    title: 'Locked In', cards, groups, today, templates, error: showPageError ? submission.error : ''
  });
}

// start the dashboard request with the current New York date
exports.getDashboard = (req, res) => renderDashboard(req, res, appDate());

// load the saved check-in for today
exports.getCheckIn = async (req, res) => {
  const today = appDate();
  const membership = await Participation.findOne({
    user: req.user.id,
    challenge: req.params.id
  }).populate('challenge').lean();
  if (!canCheckIn(membership, today)) return res.status(403).send('Only active members can check in during the challenge.');

  const checkIn = await CheckIn.findOne({ participation: membership._id, date: today }).lean();
  return renderCheckIn(res, membership, today, checkIn?.results || []);
};

// validate once for both forms and update the same record when the user saves again
exports.saveCheckIn = async (req, res) => {
  const body = req.body || {};
  const result = await mongoose.connection.transaction(async session => {
    const today = appDate();
    const membership = await Participation.findOne({ user: req.user.id, challenge: req.params.id })
      .session(session).populate('challenge').lean();
    if (!canCheckIn(membership, today)) return { status: 403, error: 'Only active members can check in during the challenge.' };
    if (body.date !== today) return { status: 409, today, error: 'The date changed. Reopen today’s check-in before saving.' };

    const results = [];
    let invalid = false;
    for (const kpi of membership.challenge.dailyKpis) {
      const value = body['result-' + kpi._id];
      const text = typeof value === 'string' ? value.trim() : '';
      const actual = parseFormNumber(text);
      if (!Number.isFinite(actual) || (kpi.targetType === 'minimum' && actual < 0)) invalid = true;
      if (kpi.personalGoal && text !== '0' && text !== '1') invalid = true;
      results.push({ kpiId: kpi._id, actual: text });
    }
    if (invalid || Object.keys(body).filter(key => key.startsWith('result-')).length !== results.length) {
      const error = membership.challenge.dailyKpis.some(kpi => kpi.personalGoal)
        ? 'Enter a valid result for each KPI and choose Met or Not met for each personal goal.'
        : 'Enter one finite result for each KPI. Minimum KPI results must be zero or greater.';
      return { status: 400, membership, today, results, error };
    }

    // write the membership too so a check-in and a leave cannot both use stale membership state
    await Participation.updateOne({ _id: membership._id }, { $inc: { __v: 1 } }, { session });
    await CheckIn.updateOne({ participation: membership._id, date: today }, {
      $set: { results: results.map(row => ({ kpiId: row.kpiId, actual: Number(row.actual) })) }
    }, { upsert: true, runValidators: true, session });

    return { status: 303 };
  });

  if (body.from === 'dashboard') {
    const challengeId = req.params.id.toLowerCase();
    if (result.status === 303) {
      return res.redirect(303, '/dashboard?saved=' + challengeId + '#challenge-' + challengeId);
    }
    if (result.status === 400 || result.status === 409) {
      return renderDashboard(req, res, result.today, { ...result, challengeId });
    }
  }
  if (result.status === 400) return renderCheckIn(res, result.membership, result.today, result.results, result.error);
  if (result.status !== 303) return res.status(result.status).send(result.error);
  res.redirect(303, '/challenges/' + req.params.id + '/check-in');
};
