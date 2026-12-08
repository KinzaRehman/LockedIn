// calculate the overall and group rankings from saved check-ins
const Challenge = require('../models/Challenge');
const Participation = require('../models/Participation');
const CheckIn = require('../models/CheckIn');
const appDate = require('../utils/appDate');
const templates = require('../config/challengeTemplates');
const { showSampleLeaderboard, sampleLeaderboard } = require('../services/sampleLeaderboard');

const millisecondsPerDay = 24 * 60 * 60 * 1000;

// score eligible days by week, then weight the weeks by expected check-ins
function scoreParticipation(challenge, participation, checkIns, today) {
  // Count only dates within both the challenge and the member's participation, through today.
  const joinedDate = appDate(participation.joinedAt);
  const startDate = joinedDate > challenge.startDate ? joinedDate : challenge.startDate;
  const endDates = [challenge.endDate, today];
  if (participation.leftAt) endDates.push(appDate(participation.leftAt));
  const endDate = endDates.sort()[0];

  const eligibleCheckIns = checkIns.filter(checkIn => {
    const date = checkIn.date;
    return date >= startDate && date <= endDate;
  });

  // Each daily score averages the KPI percentages, Minimum targets earn proportional
  // credit up to 100%, and maximum targets earn 100% at or below the limit and 0% above it
  const dailyScores = new Map(eligibleCheckIns.map(checkIn => [
    checkIn.date, CheckIn.calculateDailyPercentage(challenge.dailyKpis, checkIn.results)
  ]));
  let totalExpectedDays = 0;
  let weightedScore = 0;
  let creditedDays = 0;

  // use UTC midnights for date-only arithmetic so daylight saving cannot change the day count
  const lastDay = Date.parse(endDate + 'T00:00:00Z');
  let day = Date.parse(startDate + 'T00:00:00Z');
  while (day <= lastDay) {
    const mondayOffset = (new Date(day).getUTCDay() + 6) % 7;
    const eligibleDays = Math.min(7 - mondayOffset, (lastDay - day) / millisecondsPerDay + 1);
    // Weeks run Monday through Sunday. Prorate the check-in goal for partial weeks.
    const expectedDays = challenge.daysPerWeek * eligibleDays / 7;
    let daysLogged = 0;
    let totalDailyScore = 0;

    for (let offset = 0; offset < eligibleDays; offset++) {
      const date = new Date(day + offset * millisecondsPerDay).toISOString().slice(0, 10);
      if (dailyScores.has(date)) {
        totalDailyScore += dailyScores.get(date);
        daysLogged++;
      }
    }

    // Multiply the average logged score by the share of expected check-ins completed.
    // For example, three check-ins averaging 80% with a goal of five earn 48%.
    const performance = daysLogged ? totalDailyScore / daysLogged : 0;
    const consistency = Math.min(daysLogged / expectedDays, 1);
    const weeklyScore = performance * consistency;
    // Weight each week by its expected check-ins so partial weeks count proportionally.
    weightedScore += weeklyScore * expectedDays;
    creditedDays += Math.min(daysLogged, expectedDays);
    totalExpectedDays += expectedDays;
    day += eligibleDays * millisecondsPerDay;
  }

  const daysLogged = eligibleCheckIns.length;
  // Members with no eligible check-ins have no challenge score and remain unranked.
  const score = daysLogged && totalExpectedDays ? weightedScore / totalExpectedDays : null;
  const performance = creditedDays ? weightedScore / creditedDays : 0;
  const consistency = totalExpectedDays ? creditedDays / totalExpectedDays * 100 : 0;
  return { daysLogged, score, performance, consistency, totalExpectedDays };
}

// hide usernames that contain an email address
function displayUsername(user) {
  if (!user?.username) return 'Unknown member';
  if (user.demoSeed) return user.username.replace(/^demo_/, '');
  return /[^\s@]+@[^\s@]+\.[^\s@]+/.test(user.username) ? 'Member' : user.username;
}

// Rank by the displayed one-decimal score. Ties share a rank and skip the next
// position (for example, 1, 1, 3). Sort tied names alphabetically.
function rankRows(rows) {
  rows.sort((first, second) =>
    (Number(second.percentage ?? -1) - Number(first.percentage ?? -1)) ||
    first.username.localeCompare(second.username)
  );

  let rank = 0;
  let previousPercentage = null;
  for (const [index, row] of rows.entries()) {
    if (row.percentage === null) {
      row.rank = null;
      continue;
    }
    if (row.percentage !== previousPercentage) rank = index + 1;
    row.rank = rank;
    previousPercentage = row.percentage;
  }
}

// use zero when there are no scores to average
function average(values) {
  return values.length ? values.reduce((total, value) => total + value, 0) / values.length : 0;
}

async function loadLeaderboard(today, selected, showDemoData) {
  const filter = {};
  if (selected) filter.templateKey = selected;
  if (!showDemoData) filter.demoSeed = { $exists: false };
  const challenges = await Challenge.find(filter)
    .select('name category templateKey demoSeed startDate endDate daysPerWeek dailyKpis')
    .sort({ createdAt: -1, _id: -1 }).lean();
  const groups = challenges.filter(challenge => challenge.templateKey);
  const memberships = await Participation.find({ challenge: { $in: groups.map(group => group._id) } })
    .select('user challenge joinedAt leftAt').populate('user', 'username demoSeed').lean();
  const checkIns = await CheckIn.find({
    participation: { $in: memberships.map(membership => membership._id) },
    date: { $lte: today }
  }).select('participation date results').lean();
  return { challenges, memberships, checkIns };
}

// combine group scores by template so joining more groups does not add extra weight
exports.getLeaderboardIndex = async (req, res) => {
  const today = appDate();
  const selected = req.query.challenge === undefined ? '' : req.query.challenge;
  if (selected !== '' && !templates.some(template => template.key === selected)) {
    return res.status(400).send('Choose a challenge from the leaderboard filter.');
  }

  const showDemoData = req.app.locals.showDemoData;
  const live = await loadLeaderboard(today, selected, showDemoData);
  const showSamples = live.memberships.length === 0 && await showSampleLeaderboard();
  const { challenges, memberships, checkIns } = showSamples
    ? sampleLeaderboard(today, selected)
    : live;
  const groupsById = new Map(challenges.map(group => [String(group._id), group]));

  const checkInsByMembership = new Map();
  for (const checkIn of checkIns) {
    const membershipId = String(checkIn.participation);
    if (!checkInsByMembership.has(membershipId)) checkInsByMembership.set(membershipId, []);
    checkInsByMembership.get(membershipId).push(checkIn);
  }

  const members = new Map();
  for (const membership of memberships) {
    if (!membership.user || (membership.user.demoSeed && !showDemoData && !showSamples)) continue;
    const userId = String(membership.user._id);
    const group = groupsById.get(String(membership.challenge));
    const records = checkInsByMembership.get(String(membership._id)) || [];
    const summary = scoreParticipation(group, membership, records, today);
    const duration = (Date.parse(group.endDate) - Date.parse(group.startDate)) / millisecondsPerDay + 1;

    if (!members.has(userId)) {
      members.set(userId, {
        username: displayUsername(membership.user),
        isDemo: Boolean(membership.user.demoSeed),
        isCurrentUser: userId === req.user.id,
        byTemplate: new Map(),
        daysLogged: 0,
        duration: 0
      });
    }

    const member = members.get(userId);
    if (!member.byTemplate.has(group.templateKey)) {
      member.byTemplate.set(group.templateKey, { name: group.name, summaries: [] });
    }
    if (summary.totalExpectedDays > 0) member.byTemplate.get(group.templateKey).summaries.push(summary);
    member.daysLogged += summary.daysLogged;
    member.duration += duration;
  }

  const rows = [];
  for (const member of members.values()) {
    const joinedTemplates = [...member.byTemplate.values()];
    // average the groups within a template first, so repeating it does not give it extra weight
    const templateScores = [];
    const performanceValues = [];
    const consistencyValues = [];
    for (const { summaries } of joinedTemplates) {
      if (!summaries.length) continue;
      // An eligible group with no check-ins contributes zero to its template average.
      templateScores.push(average(summaries.map(group => group.score ?? 0)));
      performanceValues.push(average(summaries.map(group => group.performance)));
      consistencyValues.push(average(summaries.map(group => group.consistency)));
    }
    rows.push({
      username: member.username,
      isDemo: member.isDemo,
      isCurrentUser: member.isCurrentUser,
      challengeNames: joinedTemplates.map(template => template.name).sort(),
      daysLogged: member.daysLogged,
      duration: member.duration,
      // Give each eligible template equal weight in the overall score.
      percentage: member.daysLogged ? average(templateScores).toFixed(1) : null,
      performance: member.daysLogged ? average(performanceValues).toFixed(1) : null,
      consistency: consistencyValues.length ? average(consistencyValues).toFixed(1) : null
    });
  }
  rankRows(rows);

  res.locals.showSampleActivity = challenges.some(challenge => challenge.demoSeed) || rows.some(row => row.isDemo);
  res.render('leaderboard', {
    title: 'Locked In', challenges: showSamples ? [...live.challenges, ...challenges] : challenges,
    templates, selected, rows,
    yourRow: rows.find(row => row.isCurrentUser)
  });
};

// rank the members of one start-date group or custom challenge
exports.getChallengeLeaderboard = async (req, res) => {
  const today = appDate();
  const challenge = await Challenge.findById(req.params.id).select('name startDate endDate daysPerWeek dailyKpis demoSeed').lean();
  if (!challenge || (challenge.demoSeed && !req.app.locals.showDemoData)) {
    return res.status(404).send('Challenge not found.');
  }

  const participations = await Participation.find({ challenge: challenge._id })
    .select('user joinedAt leftAt').populate('user', 'username demoSeed').lean();
  const checkIns = await CheckIn.find({
    participation: { $in: participations.map(row => row._id) },
    date: { $gte: challenge.startDate, $lte: today < challenge.endDate ? today : challenge.endDate }
  }).select('participation date results').lean();

  const visibleMembers = participations.filter(participation => req.app.locals.showDemoData || !participation.user?.demoSeed);
  renderChallengeLeaderboard(req, res, challenge, visibleMembers, checkIns, today);
};

exports.getSampleChallengeLeaderboard = async (req, res) => {
  if (!await showSampleLeaderboard()) return res.status(404).send('Challenge not found.');

  const today = appDate();
  const { challenges, memberships, checkIns } = sampleLeaderboard(today);
  const challenge = challenges.find(group => group._id === req.params.key);
  if (!challenge) return res.status(404).send('Challenge not found.');

  renderChallengeLeaderboard(req, res, challenge,
    memberships.filter(membership => membership.challenge === challenge._id), checkIns, today);
};

function renderChallengeLeaderboard(req, res, challenge, participations, checkIns, today) {
  const checkInsByParticipation = new Map();
  for (const checkIn of checkIns) {
    const id = String(checkIn.participation);
    if (!checkInsByParticipation.has(id)) checkInsByParticipation.set(id, []);
    checkInsByParticipation.get(id).push(checkIn);
  }

  const rows = participations.map(participation => {
    const records = checkInsByParticipation.get(String(participation._id)) || [];
    const { daysLogged, score } = scoreParticipation(challenge, participation, records, today);
    return {
      username: displayUsername(participation.user),
      isDemo: Boolean(participation.user?.demoSeed),
      isCurrentUser: String(participation.user?._id) === req.user.id,
      hasLeft: Boolean(participation.leftAt),
      daysLogged,
      // use the same precision for ranking and display
      percentage: score === null ? null : score.toFixed(1)
    };
  });

  rankRows(rows);

  res.locals.showSampleActivity = Boolean(challenge.demoSeed) || rows.some(row => row.isDemo);
  res.render('challenge-leaderboard', {
    title: 'Locked In',
    challenge: { id: challenge._id, name: challenge.name, sampleUrl: challenge.sampleUrl },
    rows,
    throughDate: today < challenge.endDate ? today : challenge.endDate
  });
}
