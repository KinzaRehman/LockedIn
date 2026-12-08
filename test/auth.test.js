const assert = require('node:assert/strict');
const { randomUUID, createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { spawn } = require('node:child_process');
const { test } = require('node:test');
const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const appDate = require('../utils/appDate');

test('EJS accounts, sessions, profiles, recovery, and rate limits', { timeout: 60000 }, async () => {
  const env = dotenv.parse(readFileSync('.env'));
  const uri = new URL(env.MONGO_URI);
  assert(uri.protocol === 'mongodb+srv:' && uri.pathname === '/locked-in-ejs-dev' && !uri.searchParams.has('dbName'),
    'Use the Atlas development database in the root .env.');

  const marker = 'auth-test-' + randomUUID();
  const emails = ['', '-updated', '-legacy'].map(suffix => marker + suffix + '@example.invalid');
  const oldPassword = 'Original-pass-24';
  const newPassword = 'Updated-pass-24';
  const fixtureIds = [];
  const challengeId = new mongoose.Types.ObjectId();
  const sessionIds = new Set();
  const child = spawn(process.execPath, ['server.js'], { env: {
    ...process.env, MONGO_URI: env.MONGO_URI, PORT: '0', NODE_ENV: 'development',
    APP_URL: 'http://localhost:5000', RESEND_API_KEY: '', EMAIL_FROM: ''
  } });
  let output = '';
  child.stdout.on('data', data => { output += data; });
  child.on('error', () => {});

  try {
    let port;
    for (let attempt = 0; attempt < 60 && !port && child.exitCode === null; attempt++) {
      await new Promise(resolve => setTimeout(resolve, 200));
      port = output.match(/running on port (\d+)/)?.[1];
    }
    assert(port && port !== '0', 'The test server did not start.');
    const base = 'http://127.0.0.1:' + port;

    // each client has its own cookies and form token, like a separate browser
    function browser() {
      return {
        cookie: '',
        csrf: '',
        async request(path, fields) {
          const options = { redirect: 'manual', headers: { cookie: this.cookie } };
          if (fields) {
            options.method = 'POST';
            options.body = new URLSearchParams({ _csrf: this.csrf, ...fields });
          }
          const response = await fetch(base + path, options);
          const setCookie = response.headers.get('set-cookie');
          if (setCookie) {
            this.cookie = setCookie.split(';')[0];
            const id = decodeURIComponent(this.cookie.split('=')[1]).match(/^s:([^.]+)\./)?.[1];
            if (id) sessionIds.add(id);
          }
          const body = await response.text();
          const token = body.match(/name="_csrf" value="([a-f0-9]{64})"/)?.[1];
          if (token) this.csrf = token;
          return {
            status: response.status, location: response.headers.get('location'),
            retryAfter: response.headers.get('retry-after'), body
          };
        }
      };
    }

    await mongoose.connect(env.MONGO_URI);
    const users = mongoose.connection.collection('users');
    const member = browser();
    const guest = browser();
    assert.equal((await guest.request('/profile')).location, '/login');
    await member.request('/signup');
    assert.equal((await member.request('/signup', { _csrf: 'wrong' })).status, 403);
    const signupFields = { username: marker, email: emails[0], password: oldPassword };
    assert.equal((await member.request('/signup', signupFields)).location, '/questionnaire');
    const account = await users.findOne({ email: emails[0] });
    fixtureIds.push(account._id);
    assert(await bcrypt.compare(oldPassword, account.password));
    await guest.request('/signup');
    assert.equal((await guest.request('/signup', signupFields)).status, 409);

    await member.request('/profile');
    const profile = { username: marker, email: emails[1], motivation: '<b>Focus</b>' };
    assert.equal((await member.request('/profile', profile)).status, 403);
    assert.equal((await member.request('/profile', { ...profile, currentPassword: oldPassword })).status, 303);
    assert((await member.request('/profile')).body.includes('&lt;b&gt;Focus&lt;/b&gt;'));

    const today = appDate();
    const template = await member.request('/challenges/templates/10k-steps');
    assert.match(template.body, new RegExp('name="startDate" value="' + today + '" min="' + today + '"'));
    const kpiId = new mongoose.Types.ObjectId();
    await mongoose.connection.collection('challenges').insertOne({
      _id: challengeId, createdBy: account._id, name: marker,
      startDate: today, endDate: today, daysPerWeek: 7, __v: 0, screeningQuestions: [],
      dailyKpis: [{ _id: kpiId, label: 'Steps', unit: 'steps', targetType: 'minimum', target: 10000 }]
    });
    const checkInPath = '/challenges/' + challengeId + '/check-in';
    const beforeJoining = await member.request('/dashboard');
    assert.match(beforeJoining.body, /action="\/dashboard\/start-challenge"/);
    assert(beforeJoining.body.includes('Join to log progress'));
    assert(!beforeJoining.body.includes(checkInPath));
    const joined = await member.request('/challenges/' + challengeId + '/join', { version: '0' });
    assert.equal(joined.location, '/dashboard#challenge-' + challengeId);
    const dashboard = await member.request('/dashboard');
    assert.equal(dashboard.status, 200);
    assert.match(dashboard.body, /Log today’s progress/);
    assert(dashboard.body.includes(checkInPath) && dashboard.body.includes('Save progress'));
    const saved = await member.request(checkInPath, { from: 'dashboard', date: today, ['result-' + kpiId]: '5000' });
    assert.equal(saved.status, 303, saved.body);
    assert.match((await member.request(saved.location)).body, /Progress saved/);
    const oldCookie = member.cookie;
    assert.equal((await member.request('/logout', {})).location, '/login');
    member.cookie = oldCookie;
    assert.equal((await member.request('/profile')).location, '/login');
    await member.request('/login');
    assert.equal((await member.request('/login', { email: emails[1], password: 'wrong' })).status, 401);
    assert.equal((await member.request('/login', { identifier: ' ' + marker + ' ', password: oldPassword })).location, '/dashboard');

    const legacy = await users.insertOne({
      username: marker + '-legacy', email: ' ' + emails[2].toUpperCase() + ' ',
      password: await bcrypt.hash(oldPassword, 10)
    });
    fixtureIds.push(legacy.insertedId);
    await guest.request('/login');
    assert.equal((await guest.request('/login', { identifier: emails[2].toUpperCase(), password: oldPassword })).location, '/dashboard');

    await guest.request('/forgot-password');
    const unknown = await guest.request('/forgot-password', { email: marker + '-unknown@example.invalid' });
    const known = await guest.request('/forgot-password', { email: emails[1] });
    const statusMessage = body => body.match(/<p role="status">([^<]+)<\/p>/)?.[1];
    assert(statusMessage(known.body) && statusMessage(known.body) === statusMessage(unknown.body));
    const token = output.match(/\/reset-password\?token=([a-f0-9]{64})/)?.[1];
    assert(token, 'Local password recovery did not produce a test link.');
    const pending = await users.findOne({ _id: account._id });
    assert(pending.passwordResetToken === createHash('sha256').update(token).digest('hex'));
    await guest.request('/reset-password?token=' + token);
    const reset = { token, password: newPassword, confirmation: newPassword };
    assert.equal((await guest.request('/reset-password', { ...reset, confirmation: 'wrong' })).status, 400);
    assert.equal((await guest.request('/reset-password', reset)).status, 200);
    assert.equal((await guest.request('/reset-password', reset)).status, 400);

    assert.equal((await member.request('/profile')).location, '/login');
    await member.request('/login');
    assert.equal((await member.request('/login', { email: emails[1], password: oldPassword })).status, 401);
    assert.equal((await member.request('/login', { email: emails[1], password: newPassword })).location, '/dashboard');

    await users.updateOne({ _id: account._id }, { $set: {
      passwordResetToken: createHash('sha256').update(token).digest('hex'), passwordResetExpires: new Date(0)
    } });
    assert.equal((await guest.request('/reset-password', reset)).status, 400);

    const limited = browser();
    await limited.request('/signup');
    for (let index = 0; index < 3; index++) {
      assert.equal((await limited.request('/signup', {})).status, 400);
    }
    const signupLimit = await limited.request('/signup', signupFields);
    assert.equal(signupLimit.status, 429);
    assert(Number(signupLimit.retryAfter) > 0);
    assert.match(signupLimit.body, /Too many signup attempts/);

    // A full signup bucket still allows a normal login before the login limit
    await limited.request('/login');
    for (let index = 0; index < 4; index++) {
      assert.equal((await limited.request('/login', { email: emails[1], password: 'wrong' })).status, 401);
    }
    assert.equal((await limited.request('/login', { email: emails[1], password: newPassword })).location, '/dashboard');
    const nextGuest = browser();
    assert.equal((await nextGuest.request('/login')).status, 200);
    const loginLimit = await nextGuest.request('/login', { email: emails[1], password: newPassword });
    assert.equal(loginLimit.status, 429);
    assert(Number(loginLimit.retryAfter) > 0);
    assert.match(loginLimit.body, /Too many login attempts/);
  } finally {
    child.kill('SIGTERM');
    if (mongoose.connection.name === 'locked-in-ejs-dev') {
      const participations = mongoose.connection.collection('participations');
      const ids = await participations.distinct('_id', { challenge: challengeId });
      await mongoose.connection.collection('checkins').deleteMany({ participation: { $in: ids } });
      await participations.deleteMany({ challenge: challengeId });
      await mongoose.connection.collection('challenges').deleteOne({ _id: challengeId });
      await mongoose.connection.collection('users').deleteMany({
        $or: [{ _id: { $in: fixtureIds } }, { email: { $in: emails } }]
      });
      await mongoose.connection.collection('sessions').deleteMany({ _id: { $in: [...sessionIds] } });
    }
    await mongoose.disconnect();
  }
});
