// Browse starter and community challenges, join starter groups, and manage custom challenges.
const mongoose = require('mongoose');
const Challenge = require('../models/Challenge');
const Participation = require('../models/Participation');
const User = require('../models/User');
const appDate = require('../utils/appDate');
const parseFormNumber = require('../utils/parseFormNumber');
const templates = require('../config/challengeTemplates');

// Check that a date from the form is a real calendar day.
function calendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date;
}

function withDuration(challenge) {
  // Date-only values count whole calendar days, including the last day.
  const duration = (calendarDate(challenge.endDate) - calendarDate(challenge.startDate)) / 86400000 + 1;
  return { ...challenge, duration };
}

// Turn the repeated form inputs into KPI and screening-question rows.
function formFields(body = {}) {
  const text = value => typeof value === 'string' ? value.trim() : '';
  const values = name => Array.isArray(body[name]) ? body[name] : body[name] === undefined ? [] : [body[name]];
  const labels = values('kpiLabel');
  const units = values('kpiUnit');
  const targets = values('kpiTarget');
  const types = values('kpiType');
  const kpiIds = values('kpiId');
  const prompts = values('questionPrompt');
  const questionIds = values('questionId');

  const dailyKpis = labels.map((label, index) => ({
    _id: text(kpiIds[index]), label: text(label), unit: text(units[index]),
    target: text(targets[index]), targetType: text(types[index])
  }));

  const screeningQuestions = prompts.map((prompt, index) => ({
    _id: text(questionIds[index]), prompt: text(prompt)
  })).filter(question => question.prompt || question._id);

  return {
    name: text(body.name), description: text(body.description), category: text(body.category),
    startDate: text(body.startDate), endDate: text(body.endDate), daysPerWeek: text(body.daysPerWeek),
    dailyKpis, screeningQuestions
  };
}

// Return the first problem so the form can show it beside the user’s entries.
function validateChallenge(fields, existing) {
  if (!fields.name || !fields.description || !fields.category ||
      fields.name.length > 100 || fields.description.length > 2000 || fields.category.length > 60) {
    return 'Enter a name, category, and description within the form limits.';
  }

  if (existing?.firstJoinedAt) return '';

  if (!calendarDate(fields.startDate) || !calendarDate(fields.endDate) || fields.endDate < fields.startDate) {
    return 'Enter valid start and end dates. The end date must be on or after the start date.';
  }
  const today = appDate();
  if (fields.startDate < today && fields.startDate !== existing?.startDate) {
    return 'Choose a start date of today or later.';
  }

  if (!/^[1-7]$/.test(fields.daysPerWeek)) return 'Choose a weekly commitment from 1 to 7 days.';
  if (fields.dailyKpis.length < 1 || fields.dailyKpis.length > 10) return 'Enter between 1 and 10 daily KPIs.';
  const hasInvalidKpi = fields.dailyKpis.some(kpi => {
    const target = parseFormNumber(kpi.target);
    return !kpi.label || kpi.label.length > 80 || !kpi.unit || kpi.unit.length > 30 ||
      !Number.isFinite(target) || (kpi.targetType === 'minimum' && target <= 0) ||
      !['minimum', 'maximum'].includes(kpi.targetType);
  });
  if (hasInvalidKpi) {
    return 'Each KPI needs a label, unit, and finite target. Minimum targets must be greater than zero.';
  }
  if (fields.screeningQuestions.length > 10 ||
      fields.screeningQuestions.some(question => !question.prompt || question.prompt.length > 300)) {
    return 'Use up to 10 screening questions of at most 300 characters each. Remove any question you want to leave out.';
  }

  // Keep IDs for existing rows and let Mongoose assign IDs to new rows.
  for (const key of ['dailyKpis', 'screeningQuestions']) {
    const allowedIds = new Set(existing?.[key].map(row => String(row._id)));
    const submittedIds = fields[key].map(row => row._id).filter(Boolean);
    if (new Set(submittedIds).size !== submittedIds.length || submittedIds.some(id => !allowedIds.has(id))) {
      return 'One or more rows changed. Reload the form and try again.';
    }
  }
  return '';
}

// Convert form numbers and let MongoDB assign IDs to new rows.
function prepareForSave(fields) {
  fields.daysPerWeek = Number(fields.daysPerWeek);
  for (const kpi of fields.dailyKpis) {
    kpi.target = Number(kpi.target);
    if (!kpi._id) delete kpi._id;
  }
  for (const question of fields.screeningQuestions) {
    if (!question._id) delete question._id;
  }
  return fields;
}

// Load starter cards from config and open community challenges from MongoDB.
// Load a challenge and decide which actions the current user can take.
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

// Show a starter preview and count current members for each upcoming group.
async function renderTemplate(res, template, error = '', status = 200) {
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

  return res.status(status).render('challenge-template', { title: 'Locked In', template, groups, today, error });
}

// Look up a starter by its URL key before showing its preview.
exports.getTemplate = async (req, res) => {
  const template = templates.find(item => item.key === req.params.key);
  if (!template) return res.status(404).send('Challenge not found.');
  return renderTemplate(res, template);
};

// Join or create the group for the selected date without allowing overlapping memberships.
exports.joinTemplate = async (req, res) => {
  const template = templates.find(item => item.key === req.params.key);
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

    // use the same user record so two joins can't both pass the overlap check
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
    // Another member may have created this dated group first.
    if (error.code !== 11000 || !error.keyPattern?.templateKey) throw error;
    result = await joinGroup();
  }

  if (result.error) return renderTemplate(res, template, result.error, result.status);
  res.redirect(303, '/dashboard#challenge-' + result.id);
};

// Show the challenge form with one blank KPI row.
exports.getNewChallenge = (req, res) => {
  res.render('challenge-form', {
    title: 'Locked In', editing: false, challenge: { dailyKpis: [{}], screeningQuestions: [{}] }
  });
};

// Save a custom challenge under the signed-in user’s account.
exports.createChallenge = async (req, res) => {
  const fields = formFields(req.body);
  const error = validateChallenge(fields);
  if (error) {
    return res.status(400).render('challenge-form', { title: 'Locked In', editing: false, challenge: fields, error });
  }

  const challenge = await Challenge.create({ ...prepareForSave(fields), createdBy: req.user.id });
  res.redirect(303, '/challenges/' + challenge.id);
};

exports.getChallenge = async (req, res) => {
  const challenge = await Challenge.findById(req.params.id).populate('createdBy', 'username').lean();
  if (!challenge || (challenge.demoSeed && !req.app.locals.showDemoData)) {
    return res.status(404).send('Challenge not found.');
  }
  res.locals.showSampleActivity = Boolean(challenge.demoSeed);

  const membership = await Participation.findOne({ user: req.user.id, challenge: challenge._id }).lean();
  const today = appDate();
  res.render('challenge', {
    title: 'Locked In',
    challenge: withDuration(challenge),
    isOwner: !challenge.templateKey && String(challenge.createdBy?._id) === req.user.id,
    membership,
    canJoin: !membership && !challenge.templateKey && today <= challenge.endDate,
    canCheckIn: Boolean(membership && !membership.leftAt && today >= challenge.startDate && today <= challenge.endDate)
  });
};

// Check ownership once for the edit and delete routes.
async function findOwnedChallenge(req, res, next) {
  const challenge = await Challenge.findById(req.params.id);
  if (!challenge) return res.status(404).send('Challenge not found.');
  const creatorId = String(challenge.createdBy);
  if (challenge.templateKey || creatorId !== req.user.id) {
    return res.status(403).send('Only the creator can change a custom challenge.');
  }
  req.challenge = challenge;
  next();
}

exports.ensureOwner = findOwnedChallenge;

// Fill the shared challenge form with the creator’s saved values.
exports.getEditChallenge = (req, res) => {
  res.render('challenge-form', { title: 'Locked In', editing: true, challenge: req.challenge });
};

// Save edits while preserving requirements once someone has joined.
exports.updateChallenge = async (req, res) => {
  const challenge = req.challenge;
  if (req.body?.version !== String(challenge.__v)) {
    return res.status(409).send('This challenge changed. Reload the edit page and try again.');
  }

  if (challenge.firstJoinedAt && Object.keys(req.body).some(key =>
    ['startDate', 'endDate', 'daysPerWeek'].includes(key) || key.startsWith('kpi') || key.startsWith('question')
  )) {
    return res.status(409).send('Challenge requirements are locked after the first join.');
  }

  const fields = formFields(req.body);
  const error = validateChallenge(fields, challenge);
  if (error) {
    return res.status(400).render('challenge-form', {
      title: 'Locked In', editing: true, challenge: { ...fields, id: challenge.id, __v: challenge.__v, firstJoinedAt: challenge.firstJoinedAt }, error
    });
  }

  // After the first join, only the descriptive fields can change.
  if (challenge.firstJoinedAt) {
    challenge.set({ name: fields.name, category: fields.category, description: fields.description });
  } else {
    challenge.set(prepareForSave(fields));
  }
  try {
    await challenge.save();
  } catch (error) {
    if (error instanceof mongoose.Error.VersionError || error instanceof mongoose.Error.DocumentNotFoundError) {
      return res.status(409).send('This challenge changed. Reload the edit page and try again.');
    }
    throw error;
  }
  res.redirect(303, '/challenges/' + challenge.id);
};

// Delete only a challenge owned by this user that has never had a participant.
exports.deleteChallenge = async (req, res) => {
  // Check the lock in the delete itself, in case someone just joined.
  const result = await Challenge.deleteOne({
    _id: req.challenge.id, createdBy: req.user.id, firstJoinedAt: null
  });
  if (!result.deletedCount) return res.status(409).send('Only challenges that have never had participants can be deleted.');
  res.redirect(303, '/dashboard');
};
