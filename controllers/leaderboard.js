const Challenge = require('../models/Challenge');
const Participation = require('../models/Participation');
const CheckIn = require('../models/CheckIn');
const appDate = require('../utils/appDate');

const millisecondsPerDay = 24 * 60 * 60 * 1000;

function scoreParticipation(challenge, participation, checkIns, today) {
  const joinedDate = appDate(participation.joinedAt);
  const startDate = joinedDate > challenge.startDate ? joinedDate : challenge.startDate;
  const endDates = [challenge.endDate, today];
  if (participation.leftAt) endDates.push(appDate(participation.leftAt));
  const endDate = endDates.sort()[0];

  const eligibleCheckIns = checkIns.filter(checkIn => {
    const date = checkIn.date;
    return date >= startDate && date <= endDate;
  });
  if (eligibleCheckIns.length === 0) return { daysLogged: 0, score: null };

  const dailyScores = new Map(eligibleCheckIns.map(checkIn => [
    checkIn.date, CheckIn.calculateDailyPercentage(challenge.dailyKpis, checkIn.results)
  ]));
  let totalExpectedDays = 0;
  let weightedScore = 0;

  // Use UTC midnights for date-only arithmetic so daylight saving cannot change the day count.
  const lastDay = Date.parse(endDate + 'T00:00:00Z');
  let day = Date.parse(startDate + 'T00:00:00Z');
  while (day <= lastDay) {
    const mondayOffset = (new Date(day).getUTCDay() + 6) % 7;
    const eligibleDays = Math.min(7 - mondayOffset, (lastDay - day) / millisecondsPerDay + 1);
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

    const performance = daysLogged ? totalDailyScore / daysLogged : 0;
    const consistency = Math.min(daysLogged / expectedDays, 1);
    const weeklyScore = performance * consistency;
    weightedScore += weeklyScore * expectedDays;
    totalExpectedDays += expectedDays;
    day += eligibleDays * millisecondsPerDay;
  }

  const score = totalExpectedDays ? weightedScore / totalExpectedDays : null;
  return { daysLogged: eligibleCheckIns.length, score };
}

exports.getLeaderboardIndex = async (req, res) => {
  const challenges = await Challenge.find().select('name category').sort({ createdAt: -1, _id: -1 }).lean();
  res.render('leaderboard', { title: 'Locked In', challenges });
};

exports.getChallengeLeaderboard = async (req, res) => {
  const today = appDate();
  const challenge = await Challenge.findById(req.params.id).select('name startDate endDate daysPerWeek dailyKpis').lean();
  if (!challenge) return res.status(404).send('Challenge not found.');

  const participations = await Participation.find({ challenge: challenge._id })
    .select('user joinedAt leftAt').populate('user', 'username').lean();
  const checkIns = await CheckIn.find({
    participation: { $in: participations.map(row => row._id) },
    date: { $gte: challenge.startDate, $lte: today < challenge.endDate ? today : challenge.endDate }
  }).select('participation date results').lean();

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
      username: participation.user?.username || 'Unknown member',
      isCurrentUser: String(participation.user?._id) === req.user.id,
      hasLeft: Boolean(participation.leftAt),
      daysLogged,
      // Use the same precision for ranking and display.
      percentage: score === null ? null : score.toFixed(1)
    };
  });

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

  res.render('challenge-leaderboard', {
    title: 'Locked In',
    challenge: { id: challenge._id, name: challenge.name },
    rows,
    throughDate: today < challenge.endDate ? today : challenge.endDate
  });
};
