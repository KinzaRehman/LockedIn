// Handle joining a custom challenge and leaving a joined challenge.
const mongoose = require('mongoose');
const Challenge = require('../models/Challenge');
const Participation = require('../models/Participation');
const appDate = require('../utils/appDate');

// Explain why a member cannot join, including past membership or a challenge that has ended.
function joinError(challenge, membership) {
  if (membership) return membership.leftAt ? 'You already left this challenge.' : 'You already joined this challenge.';
  if (challenge.endDate < appDate()) return 'This challenge has ended.';
  if (challenge.dailyKpis.some(kpi => kpi.targetType === 'minimum' && kpi.target <= 0)) {
    return 'Ask the creator to update the minimum targets before joining.';
  }
  return '';
}

// Open the custom screening form or send starter groups to their date picker.
exports.getJoin = async (req, res) => {
  const challenge = await Challenge.findById(req.params.id).lean();
  if (!challenge) return res.status(404).send('Challenge not found.');
  if (challenge.templateKey) return res.redirect('/challenges/templates/' + challenge.templateKey);
  const membership = await Participation.findOne({ user: req.user.id, challenge: challenge._id });
  const error = joinError(challenge, membership);
  if (error) return res.status(409).send(error);

  res.render('join-challenge', { title: 'Locked In', challenge, answers: {} });
};

// Check the screening answers and save the membership before returning to the dashboard.
exports.join = async (req, res) => {
  const body = req.body || {};
  const result = await mongoose.connection.transaction(async session => {
    const challenge = await Challenge.findById(req.params.id).session(session).lean();
    if (!challenge) return { status: 404, error: 'Challenge not found.' };
    if (challenge.templateKey) return { status: 409, error: 'Choose your start date from the predefined challenge page.' };
    const membership = await Participation.findOne({ user: req.user.id, challenge: challenge._id }).session(session);
    const error = joinError(challenge, membership);
    if (error) return { status: 409, error };
    if (body.version !== String(challenge.__v)) {
      return { status: 409, error: 'This challenge changed. Reopen the join form and try again.' };
    }

    const answers = {};
    const screeningAnswers = [];
    let invalid = false;
    for (const question of challenge.screeningQuestions) {
      const value = body['answer-' + question._id];
      const answer = typeof value === 'string' ? value.trim() : '';
      answers[String(question._id)] = answer;
      if (!answer || answer.length > 1000) invalid = true;
      screeningAnswers.push({ questionId: question._id, answer });
    }
    if (invalid || Object.keys(body).filter(key => key.startsWith('answer-')).length !== screeningAnswers.length) {
      return { status: 400, challenge, answers, error: 'Answer each screening question using up to 1,000 characters.' };
    }

    const joinedAt = new Date();
    if (!challenge.firstJoinedAt) {
      // Claim the challenge before saving the first membership so an edit or delete cannot slip between them.
      await Challenge.updateOne({ _id: challenge._id }, {
        $set: { firstJoinedAt: joinedAt }, $inc: { __v: 1 }
      }, { session });
    }
    await Participation.create([{ user: req.user.id, challenge: challenge._id, joinedAt, screeningAnswers }], { session });
    return { status: 303 };
  }).catch(error => {
    if (error.code === 11000) return { status: 409, error: 'You already joined this challenge.' };
    throw error;
  });

  if (result.status === 400) return res.status(400).render('join-challenge', { title: 'Locked In', ...result });
  if (result.status !== 303) return res.status(result.status).send(result.error);
  res.redirect(303, '/dashboard#challenge-' + req.params.id.toLowerCase());
};

// Record the leave date so previous check-ins remain in the user’s history.
exports.leave = async (req, res) => {
  const updated = await Participation.updateOne({
    user: req.user.id, challenge: req.params.id, leftAt: null
  }, { $set: { leftAt: new Date() } });
  if (!updated.matchedCount) return res.status(404).send('Active participation not found.');
  res.redirect(303, '/dashboard');
};
