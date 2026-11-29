const QuestionnaireResponse = require('../models/QuestionnaireResponse');

exports.getQuestionnaire = async (req, res) => {
  const answers = await QuestionnaireResponse.findOne({ user: req.user.id }).lean();
  res.render('questionnaire', { title: 'Locked In', answers: answers || {} });
};

exports.saveQuestionnaire = async (req, res) => {
  const body = req.body || {};
  const answers = {};

  for (const field of ['goal', 'motivation', 'obstacle', 'action']) {
    answers[field] = typeof body[field] === 'string' ? body[field].trim() : '';
  }

  const days = body.commitmentDays ?? '';
  answers.commitmentDays = days;
  if (Object.values(answers).some(answer => answer.length > 2000) ||
      (days !== '' && (typeof days !== 'string' || !/^[1-7]$/.test(days)))) {
    return res.status(400).render('questionnaire', {
      title: 'Locked In', answers, error: 'Use up to 2,000 characters per answer and choose 1–7 days or leave it blank.'
    });
  }

  answers.commitmentDays = days === '' ? null : Number(days);
  // Use the signed-in account so each person can only save their own answers.
  await QuestionnaireResponse.updateOne({ user: req.user.id }, { $set: answers }, {
    upsert: true, runValidators: true
  });
  res.redirect(303, '/challenges');
};
