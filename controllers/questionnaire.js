// Load and save the signed-in user’s private questionnaire answers.
const QuestionnaireResponse = require('../models/QuestionnaireResponse');

const categories = QuestionnaireResponse.categories;
const textFields = ['motivation', 'action', 'obstacle', 'accountability'];

// Prefill the form with this user’s saved answers when they exist.
exports.getQuestionnaire = async (req, res) => {
  const answers = await QuestionnaireResponse.findOne({ user: req.user.id }).lean();
  res.render('questionnaire', { title: 'Locked In', answers: answers || {}, categories });
};

// Validate the submitted answers before saving, and return the draft when something needs fixing.
exports.saveQuestionnaire = async (req, res) => {
  const body = req.body || {};
  const answers = {};
  let error = '';

  // Only update answers sent by the visible form. Leave the old goal alone.
  for (const field of textFields) {
    if (!Object.hasOwn(body, field)) continue;
    if (typeof body[field] !== 'string') {
      error = 'Enter one text answer per question.';
      continue;
    }
    answers[field] = body[field].trim();
    if (answers[field].length > 2000) error = 'Use up to 2,000 characters per written answer.';
  }

  // Browsers skip unchecked boxes, so the marker tells us when to clear the list.
  if (body.hasCategoryFields === 'yes' || Object.hasOwn(body, 'category')) {
    const selected = [].concat(body.category ?? []);
    answers.category = [...new Set(selected.filter(category => categories.includes(category)))];
    if (selected.some(category => !categories.includes(category))) error = 'Choose categories from the list.';
  }

  if (Object.hasOwn(body, 'deadline')) {
    const deadline = body.deadline;
    if (typeof deadline !== 'string') {
      error = 'Choose a valid deadline or leave it blank.';
    } else {
      answers.deadline = deadline;
      if (deadline !== '') {
        const date = new Date(deadline + 'T00:00:00Z');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) || deadline.startsWith('0000') ||
            !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== deadline) {
          error = 'Choose a valid deadline or leave it blank.';
        }
      }
    }
  }

  if (Object.hasOwn(body, 'commitmentDays')) {
    const days = body.commitmentDays;
    if (days === '') {
      answers.commitmentDays = null;
    } else if (typeof days === 'string' && /^[1-7]$/.test(days)) {
      answers.commitmentDays = Number(days);
    } else {
      error = 'Choose 1–7 days per week or leave it blank.';
    }
  }

  const filter = { user: req.user.id };
  if (error) {
    const saved = await QuestionnaireResponse.findOne(filter).lean();
    return res.status(400).render('questionnaire', {
      title: 'Locked In', answers: { ...saved, ...answers }, categories, error
    });
  }

  await QuestionnaireResponse.updateOne(filter, { $set: answers }, {
    upsert: true, runValidators: true
  });
  res.redirect(303, '/challenges');
};
