const path = require('node:path');
const { randomBytes } = require('node:crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const appDate = require('../utils/appDate');
const templates = require('../config/challengeTemplates');
const fixture = require('../data/leaderboard-demo.json');
const User = require('../models/User');
const Challenge = require('../models/Challenge');
const Participation = require('../models/Participation');
const CheckIn = require('../models/CheckIn');
const Message = require('../models/Message');
const QuestionnaireResponse = require('../models/QuestionnaireResponse');

require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });

class SeedError extends Error {}

const marker = { demoSeed: fixture.dataset };

function addDays(date, days) {
  const day = new Date(date + 'T00:00:00Z');
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

async function loadDemo(session, requestedDate, password) {
  const existingGroup = await Challenge.findOne(marker).session(session);
  let anchor = requestedDate || appDate();
  if (existingGroup) {
    const fixtureGroup = fixture.groups.find(group => group.template === existingGroup.templateKey);
    if (!fixtureGroup) throw new SeedError('Remove the previous demo dataset before changing its groups.');
    anchor = addDays(existingGroup.startDate, -fixtureGroup.startOffsetDays);
    if (requestedDate && requestedDate !== anchor) {
      throw new SeedError('Remove the demo dataset before choosing a different anchor date.');
    }
  }

  const groups = new Map();
  for (const group of fixture.groups) {
    const template = templates.find(item => item.key === group.template);
    const startDate = addDays(anchor, group.startOffsetDays);
    const filter = { templateKey: template.key, startDate };
    let challenge = await Challenge.findOne(filter).session(session);
    if (challenge && challenge.demoSeed !== fixture.dataset) {
      throw new SeedError('A community group uses a demo start date. Choose an earlier --as-of date.');
    }
    if (!challenge) {
      [challenge] = await Challenge.create([{
        ...filter, ...marker, name: template.name, category: template.category,
        description: template.description, daysPerWeek: template.daysPerWeek,
        dailyKpis: template.dailyKpis, screeningQuestions: [],
        endDate: addDays(startDate, template.duration - 1)
      }], { session });
    }
    groups.set(group.key, challenge);
  }

  for (const { username, memberships } of fixture.users) {
    if (!/^demo_[a-z0-9]+$/.test(username)) throw new SeedError('Use a demo_ username in the fixture.');
    const email = username + '@example.invalid';
    const existing = await User.find({ $or: [{ username }, { email }] }).session(session);
    if (existing.some(user => user.demoSeed !== fixture.dataset ||
        user.username !== username || user.email !== email)) {
      throw new SeedError('A demo username or email is already in use. Change it in the fixture.');
    }
    let [user] = existing;
    if (!user) [user] = await User.create([{ username, email, password, ...marker }], { session });

    for (const membership of memberships) {
      const group = groups.get(membership.group);
      const joinedDate = addDays(group.startDate, membership.joinDay - 1);
      const filter = { user: user._id, challenge: group._id };
      if (!Number.isInteger(membership.joinDay) || joinedDate < group.startDate || joinedDate > anchor) {
        throw new SeedError('Check the fixture join day.');
      }
      const joinedAt = new Date(joinedDate + 'T12:00:00Z');
      const participation = await Participation.findOneAndUpdate(filter, {
        $setOnInsert: { joinedAt }
      }, { returnDocument: 'after', upsert: true, runValidators: true, session });
      const dates = new Set();
      for (const checkIn of membership.checkIns) {
        const date = addDays(group.startDate, checkIn.day - 1);
        if (!Number.isInteger(checkIn.day) || date < joinedDate || date > anchor ||
            date > group.endDate || dates.has(date)) {
          throw new SeedError('Check the fixture check-in dates.');
        }
        dates.add(date);
        const results = group.dailyKpis.map(kpi => {
          const actual = checkIn.results[kpi.label];
          if (!Number.isFinite(actual) || actual < 0 || (kpi.personalGoal && actual !== 0 && actual !== 1)) {
            throw new SeedError('Check the fixture result for ' + kpi.label + '.');
          }
          return { kpiId: kpi._id, actual };
        });
        await CheckIn.updateOne({ participation: participation._id, date }, {
          $set: { results }
        }, { upsert: true, runValidators: true, session });
      }
    }
  }
}

async function removeDemo(session) {
  const users = await User.find(marker).distinct('_id').session(session);
  const groups = await Challenge.find(marker).distinct('_id').session(session);
  const mixedMembership = await Participation.exists({
    $or: [
      { user: { $in: users }, challenge: { $nin: groups } },
      { challenge: { $in: groups }, user: { $nin: users } }
    ]
  }).session(session);
  const messages = await Message.exists({
    $or: [
      { sender: { $in: users } }, { recipient: { $in: users } },
      { challenge: { $in: groups } }, { 'reports.reporter': { $in: users } }
    ]
  }).session(session);
  const blocks = await User.exists({ _id: { $nin: users }, blockedUsers: { $in: users } }).session(session);
  const ownedChallenges = await Challenge.exists({ createdBy: { $in: users } }).session(session);
  const responses = await QuestionnaireResponse.exists({ user: { $in: users } }).session(session);

  // Leave everything in place if the demo data has links outside the seed.
  if (mixedMembership || messages || blocks || ownedChallenges || responses) {
    throw new SeedError('Demo records have other activity linked to them. No records were removed.');
  }

  const memberships = await Participation.find({
    user: { $in: users }, challenge: { $in: groups }
  }).distinct('_id').session(session);
  await CheckIn.deleteMany({ participation: { $in: memberships } }).session(session);
  await Participation.deleteMany({ _id: { $in: memberships } }).session(session);
  await Challenge.deleteMany({ ...marker, _id: { $in: groups } }).session(session);
  await User.deleteMany({ ...marker, _id: { $in: users } }).session(session);
}

async function main() {
  const uri = new URL(process.env.MONGO_URI || 'about:blank');
  const databaseOverride = [...uri.searchParams.keys()].some(key => key.toLowerCase() === 'dbname');
  if (process.env.NODE_ENV === 'production' || uri.protocol !== 'mongodb+srv:' ||
      uri.pathname !== '/locked-in-ejs-dev' || databaseOverride) {
    throw new SeedError('Use the locked-in-ejs-dev Atlas database in development mode.');
  }
  const [option, extra] = process.argv.slice(2);
  const remove = option === '--remove';
  const requestedDate = option?.startsWith('--as-of=') ? option.slice(8) : undefined;
  if (extra || (option && !remove && !requestedDate)) throw new SeedError('Use --remove or --as-of=YYYY-MM-DD.');
  if (requestedDate && (!/^\d{4}-\d{2}-\d{2}$/.test(requestedDate) ||
      !Number.isFinite(Date.parse(requestedDate)) || addDays(requestedDate, 0) !== requestedDate ||
      requestedDate > appDate())) {
    throw new SeedError('Choose a valid anchor date on or before today in New York.');
  }

  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  if (mongoose.connection.name !== 'locked-in-ejs-dev') throw new SeedError('Unexpected database name.');
  await Promise.all([User.init(), Challenge.init(), Participation.init(), CheckIn.init()]);
  if (remove) {
    await mongoose.connection.transaction(removeDemo);
    console.log('Demo dataset removed from locked-in-ejs-dev.');
  } else {
    // These accounts never sign in. The password is random and never printed.
    const password = await bcrypt.hash(randomBytes(32).toString('hex'), 12);
    await mongoose.connection.transaction(session => loadDemo(session, requestedDate, password));
    console.log('Demo dataset loaded in locked-in-ejs-dev.');
  }
}

main().catch(error => {
  console.error(error instanceof SeedError ? error.message : 'Demo seed failed. Check the development connection or fixture.');
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
