// browse existing challenges and join predefined groups
const mongoose = require('mongoose');
const Challenge = require('../models/Challenge');
const Message = require('../models/Message');
const Participation = require('../models/Participation');
const User = require('../models/User');
const appDate = require('../utils/appDate');
const templates = require('../config/challengeTemplates');

// validate the start date selected for a predefined group
function calendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date;
}

function withDuration(challenge) {
  // date-only values count whole calendar days, including the last day
  const duration = (calendarDate(challenge.endDate) - calendarDate(challenge.startDate)) / 86400000 + 1;
  return { ...challenge, duration };
}

// load starter cards from config and open community challenges from MongoDB
exports.getChallenges = async (req, res) => {
  const sections = ['75-Day Challenges', 'Build a Daily Habit'].map(name => ({
    name,
    templates: templates.filter(template => template.category === name)
  }));
  const community = await Challenge.find({
    templateKey: { $exists: false }, demoSeed: { $exists: false }, endDate: { $gte: appDate() }
  }).sort({ createdAt: -1, _id: -1 }).lean();
  res.render('challenge-templates', { title: 'Locked In', sections, community });
};

// show a starter preview and count current members for each upcoming group
async function renderTemplate(res, template, error = '', status = 200, startDate = '') {
  const today = appDate();
  const groups = await Challenge.find({ templateKey: template.key, startDate: { $gte: today }, demoSeed: { $exists: false } })
    .select('startDate').sort({ startDate: 1 }).lean();
  const groupIds = groups.map(group => group._id);
  const memberships = await Participation.find({ challenge: { $in: groupIds }, leftAt: null })
    .select('challenge -_id').lean();
  const participantCounts = new Map();
  for (const membership of memberships) {
    const groupId = String(membership.challenge);
    participantCounts.set(groupId, (participantCounts.get(groupId) || 0) + 1);
  }
  for (const group of groups) {
    group.participantCount = participantCounts.get(String(group._id)) || 0;
  }

  return res.status(status).render('challenge-template', {
    title: 'Locked In', template, groups, today, error, startDate: startDate >= today ? startDate : today
  });
}

// look up a starter by its URL key before showing its preview
exports.getTemplate = async (req, res) => {
  const template = templates.find(item => item.key === req.params.key);
  if (!template) return res.status(404).send('Challenge not found.');
  return renderTemplate(res, template);
};

// join or create the group for the selected date without allowing overlapping memberships
exports.joinTemplate = async (req, res) => {
  const template = templates.find(item => item.key === (req.params.key ?? req.body?.templateKey));
  if (!template) return res.status(404).send('Challenge not found.');

  const startDate = req.body?.startDate;
  const date = typeof startDate === 'string' ? calendarDate(startDate) : null;
  if (!date || startDate < appDate()) {
    return renderTemplate(res, template, 'Choose a valid start date of today or later.', 400);
  }
  date.setUTCDate(date.getUTCDate() + template.duration - 1);
  const endDate = date.toISOString().slice(0, 10);
  if (!calendarDate(endDate)) return renderTemplate(res, template, 'Choose an earlier start date.', 400);

  const userId = req.user.id;
  const templateKey = template.key;
  const joinGroup = () => mongoose.connection.transaction(async session => {
    if (startDate < appDate()) return { error: 'Choose a start date of today or later.', status: 400 };
    let challenge = await Challenge.findOne({ templateKey, startDate }).session(session);
    if (challenge?.demoSeed) return { error: 'Demo groups are read-only.', status: 403 };
    if (challenge) {
      const membership = await Participation.findOne({ user: userId, challenge: challenge.id }).session(session);
      if (membership?.leftAt) return { error: 'You already left this group.', status: 409 };
      if (membership) return { id: challenge.id };
    }

    const memberships = await Participation.find({ user: userId, leftAt: null })
      .select('challenge').session(session);
    const joinedChallengeIds = memberships.map(membership => membership.challenge);
    const overlapping = await Challenge.exists({
      _id: { $in: joinedChallengeIds },
      templateKey,
      startDate: { $lte: endDate },
      endDate: { $gte: startDate }
    }).session(session);
    if (overlapping) return { error: 'You already joined this challenge for dates that overlap.', status: 409 };

    // use the same user record so two joins cannot both pass the overlap check
    await User.updateOne({ _id: userId }, { $inc: { __v: 1 } }, { session, timestamps: false });
    const joinedAt = new Date();
    if (!challenge) {
      [challenge] = await Challenge.create([{
        templateKey,
        name: template.name,
        category: template.category,
        description: template.description,
        dailyKpis: template.dailyKpis,
        daysPerWeek: template.daysPerWeek,
        screeningQuestions: template.screeningQuestions,
        startDate,
        endDate,
        firstJoinedAt: joinedAt
      }], { session });
    }
    await Participation.create([{ user: userId, challenge: challenge.id, joinedAt }], { session });
    return { id: challenge.id };
  });

  let result;
  try {
    result = await joinGroup();
  } catch (error) {
    // another member may have created this dated group first
    if (error.code !== 11000 || !error.keyPattern?.templateKey) throw error;
    result = await joinGroup();
  }

  if (result.error) return renderTemplate(res, template, result.error, result.status, startDate);
  res.redirect(303, '/dashboard#challenge-' + result.id);
};

// keep the Create Challenge link available while custom challenges are on hold
exports.getNewChallenge = (req, res) => {
  res.render('challenge-form', { title: 'Locked In' });
};

async function findVisibleChallenge(req) {
  const challenge = await Challenge.findById(req.params.id).populate('createdBy', 'username').lean();
  return challenge && (!challenge.demoSeed || req.app.locals.showDemoData) ? challenge : null;
}

async function renderChallenge(res, challenge, membership, commentError = null) {
  const canDiscuss = Boolean(membership && !membership.leftAt);
  const comments = canDiscuss ? await Message.find({
    kind: 'challenge', challenge: challenge._id, deletedAt: null
  }).select('sender body createdAt').populate('sender', 'username')
    .sort({ createdAt: -1, _id: -1 }).limit(50).lean() : [];

  res.locals.showSampleActivity = Boolean(challenge.demoSeed);
  const today = appDate();
  return res.status(commentError ? 422 : 200).render('challenge', {
    title: 'Locked In',
    challenge: withDuration(challenge),
    membership,
    canDiscuss,
    comments,
    commentError,
    canJoin: !membership && !challenge.templateKey && today <= challenge.endDate,
    canCheckIn: Boolean(membership && !membership.leftAt && today >= challenge.startDate && today <= challenge.endDate)
  });
}

exports.getChallenge = async (req, res) => {
  const challenge = await findVisibleChallenge(req);
  if (!challenge) {
    return res.status(404).send('Challenge not found.');
  }
  const membership = await Participation.findOne({ user: req.user.id, challenge: challenge._id }).lean();
  return renderChallenge(res, challenge, membership);
};

exports.postComment = async (req, res) => {
  const challenge = await findVisibleChallenge(req);
  if (!challenge) return res.status(404).send('Challenge not found.');

  const membership = await Participation.findOne({ user: req.user.id, challenge: challenge._id, leftAt: null }).lean();
  if (!membership) return res.status(403).send('Join this challenge to comment.');

  const body = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';
  if (!body || body.length > 2000) {
    return renderChallenge(res, challenge, membership, 'Enter a comment between 1 and 2,000 characters.');
  }

  await Message.create({ kind: 'challenge', challenge: challenge._id, sender: req.user.id, body });
  return res.redirect(303, `/challenges/${challenge._id}#discussion`);
};
