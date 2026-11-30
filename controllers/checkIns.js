const mongoose = require('mongoose');
const Participation = require('../models/Participation');
const CheckIn = require('../models/CheckIn');
const appDate = require('../utils/appDate');
const parseFormNumber = require('../utils/parseFormNumber');

function canCheckIn(membership, today) {
  const challenge = membership?.challenge;
  return challenge && !membership.leftAt && today >= appDate(membership.joinedAt) &&
    today >= challenge.startDate && today <= challenge.endDate;
}

function renderCheckIn(res, membership, today, results, error = '') {
  const challenge = membership.challenge;
  const values = {};
  for (const result of results) {
    values[String(result.kpiId)] = result.actual;
  }
  const percentage = results.length && !error
    ? Math.round(CheckIn.calculateDailyPercentage(challenge.dailyKpis, results))
    : null;

  return res.status(error ? 400 : 200).render('check-in', {
    title: 'Locked In', challenge, today, values, percentage, error
  });
}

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

exports.saveCheckIn = async (req, res) => {
  const body = req.body || {};
  const result = await mongoose.connection.transaction(async session => {
    const today = appDate();
    const membership = await Participation.findOne({ user: req.user.id, challenge: req.params.id })
      .session(session).populate('challenge').lean();
    if (!canCheckIn(membership, today)) return { status: 403, error: 'Only active members can check in during the challenge.' };
    if (body.date !== today) return { status: 409, error: 'The date changed. Reopen today’s check-in before saving.' };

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

    // Write the membership too so a check-in and a leave cannot both use stale membership state.
    await Participation.updateOne({ _id: membership._id }, { $inc: { __v: 1 } }, { session });
    await CheckIn.updateOne({ participation: membership._id, date: today }, {
      $set: { results: results.map(row => ({ kpiId: row.kpiId, actual: Number(row.actual) })) }
    }, { upsert: true, runValidators: true, session });

    return { status: 303 };
  });

  if (result.status === 400) return renderCheckIn(res, result.membership, result.today, result.results, result.error);
  if (result.status !== 303) return res.status(result.status).send(result.error);
  res.redirect(303, '/challenges/' + req.params.id + '/check-in');
};
