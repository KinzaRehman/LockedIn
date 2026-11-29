const path = require('node:path');
const { randomBytes } = require('node:crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDB = require('../config/database');
const appDate = require('../utils/appDate');
const User = require('../models/User');
const Challenge = require('../models/Challenge');

require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });

const samples = [
  ['Reading', 'Learning', 'Read every day and hit your daily minutes goal.', 'Reading', 'minutes', 20, 'minimum'],
  ['Workout', 'Fitness', 'Move your body every day, even if it is just a short session.', 'Exercise', 'minutes', 15, 'minimum'],
  ['Drink water', 'Wellness', 'Hit your daily water goal.', 'Water', 'glasses', 6, 'minimum'],
  ['Meditation', 'Wellness', 'Take a few quiet minutes for yourself every day.', 'Meditation', 'minutes', 5, 'minimum'],
  ['Journaling', 'Reflection', 'Write a few lines every day about how it went.', 'Journal entries', 'entries', 1, 'minimum'],
  ['No added sugar', 'Nutrition', 'Skip added sugar for the day.', 'Added sugar', 'grams', 0, 'maximum']
];

async function seedChallenges() {
  const developmentDatabase = '/locked-in-ejs-dev';
  const uri = new URL(process.env.MONGO_URI);
  if (process.env.NODE_ENV === 'production' || uri.protocol !== 'mongodb+srv:' ||
      uri.pathname !== developmentDatabase || uri.searchParams.has('dbName')) {
    throw new Error('Seed only the Atlas development database.');
  }

  await connectDB();
  await Promise.all([User.init(), Challenge.init()]);

  // Use a fixture account with an unknown password and a reserved email address.
  const ownerId = new mongoose.Types.ObjectId('654d9a10819bbdeb00000001');
  await User.updateOne({
    _id: ownerId, username: 'Locked In Demo (seed)', email: 'locked-in-seed@example.invalid'
  }, {
    $setOnInsert: { password: await bcrypt.hash(randomBytes(32).toString('hex'), 12) }
  }, { upsert: true, timestamps: false });

  const now = Date.now();
  const startDate = appDate(new Date(now));
  const endDate = new Date(Date.parse(startDate + 'T00:00:00Z') + 6 * 86400000).toISOString().slice(0, 10);

  // Fixed IDs let the script fill in missing samples without replacing edits.
  for (const [index, sample] of samples.entries()) {
    const [name, category, description, label, unit, target, targetType] = sample;
    const _id = new mongoose.Types.ObjectId('654d9a10819bbdeb0000010' + index);
    await Challenge.updateOne({ _id, createdBy: ownerId }, {
      $setOnInsert: {
        name, category, description, startDate, endDate, daysPerWeek: 7,
        dailyKpis: [{ label, unit, target, targetType }], screeningQuestions: [],
        createdAt: new Date(now), updatedAt: new Date(now)
      }
    }, { upsert: true, runValidators: true, timestamps: false });
  }
  console.log('Development samples are ready.');
}

seedChallenges().catch(error => {
  // Avoid printing Atlas connection details.
  console.error('Could not seed development challenges. Check NODE_ENV and MONGO_URI.', error.name);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
