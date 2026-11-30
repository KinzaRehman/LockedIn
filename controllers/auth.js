const passport = require('passport');
const bcrypt = require('bcryptjs');
const { randomBytes, createHash } = require('node:crypto');
const User = require('../models/User');
const findUserByEmail = require('../services/findUserByEmail');
const { sendPasswordReset } = require('../services/passwordResetEmail');

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const tokenPattern = /^[a-f0-9]{64}$/;

function validPassword(password) {
  return typeof password === 'string' && password.length >= 8 && Buffer.byteLength(password) <= 72;
}

exports.getLogin = (req, res) => {
  res.render('login', { title: 'Locked In', email: '' });
};

exports.postLogin = (req, res, next) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
    return res.status(400).render('login', {
      title: 'Locked In', email: typeof email === 'string' ? email : '', error: 'Email and password are required.'
    });
  }

  passport.authenticate('local', (error, user, info) => {
    if (error) return next(error);
    if (!user) return res.status(401).render('login', { title: 'Locked In', email, error: info.message });

    // Passport starts a fresh session after the password is checked.
    req.logIn(user, error => {
      if (error) return next(error);
      res.redirect(303, '/dashboard');
    });
  })(req, res, next);
};

exports.getSignup = (req, res) => {
  res.render('signup', { title: 'Locked In', username: '', email: '' });
};

exports.postSignup = async (req, res, next) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = req.body?.password;
  const fields = { title: 'Locked In', username, email };
  const duplicateMessage = 'Email or username already exists.';

  if (!username || username.length > 100 || email.length > 254 || !emailPattern.test(email) || !validPassword(password)) {
    return res.status(400).render('signup', {
      ...fields, error: 'Enter a username (up to 100 characters), a valid email, and a password of at least 8 characters and at most 72 bytes.'
    });
  }

  if (await User.exists({ username }) || await findUserByEmail(email)) {
    return res.status(409).render('signup', { ...fields, error: duplicateMessage });
  }

  let user;
  try {
    // Store the bcrypt hash and keep the password out of the session.
    user = await User.create({ username, email, password: await bcrypt.hash(password, 12) });
  } catch (error) {
    if (error.code !== 11000) throw error;
    if (error.keyPattern?.['local.email'] || error.keyPattern?.userName) {
      return res.status(503).render('signup', {
        ...fields, error: 'Signup is temporarily unavailable while the account database is updated.'
      });
    }
    return res.status(409).render('signup', { ...fields, error: duplicateMessage });
  }

  req.logIn(user, error => {
    if (error) return next(error);
    res.redirect(303, '/questionnaire');
  });
};

exports.logout = (req, res, next) => {
  // Remove the server session before clearing its cookie.
  req.session.destroy(error => {
    if (error) return next(error);
    res.clearCookie('locked-in.sid', {
      httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax'
    });
    res.redirect(303, '/login');
  });
};

exports.getForgotPassword = (req, res) => {
  res.render('forgot-password', { title: 'Locked In', email: '' });
};

exports.postForgotPassword = async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const fields = { title: 'Locked In', email };
  if (email.length > 254 || !emailPattern.test(email)) {
    return res.status(400).render('forgot-password', { ...fields, error: 'Enter a valid email address.' });
  }

  const user = await findUserByEmail(email);
  if (user && !user.demoSeed) {
    // Send the raw token in the link and save only its hash.
    const token = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const resetUrl = new URL('/reset-password', process.env.APP_URL || process.env.CLIENT_URL || 'http://localhost:5000');
    resetUrl.searchParams.set('token', token);

    // If the account email changed in the meantime, skip this request.
    const result = await User.updateOne({
      _id: user.id,
      $expr: { $eq: ['$email', { $literal: user.email }] }
    }, {
      $set: { passwordResetToken: tokenHash, passwordResetExpires: new Date(Date.now() + 30 * 60 * 1000) }
    });
    if (result.matchedCount) {
      try {
        await sendPasswordReset(user.email.trim().toLowerCase(), resetUrl.toString());
      } catch (error) {
        await User.updateOne({ _id: user.id, passwordResetToken: tokenHash }, {
          $unset: { passwordResetToken: 1, passwordResetExpires: 1 }
        });
        console.error('Password recovery delivery failed:', error.name);
      }
    }
  }

  // Return the same message for known and unknown addresses.
  const terminalDelivery = process.env.NODE_ENV !== 'production' &&
    (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM);
  const message = terminalDelivery
    ? 'If that email belongs to an account, the reset link is in the terminal running the server. No email is sent in this local setup. Open the latest link from that terminal within 30 minutes.'
    : 'If an account exists for that email, a password reset link has been sent. The link expires in 30 minutes.';
  res.render('forgot-password', { ...fields, message });
};

exports.getResetPassword = (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  res.render('reset-password', { title: 'Locked In', token: tokenPattern.test(token) ? token : '' });
};

exports.postResetPassword = async (req, res) => {
  const { token, password, confirmation } = req.body || {};
  const fields = { title: 'Locked In', token: '' };

  if (typeof token !== 'string' || !tokenPattern.test(token)) {
    return res.status(400).render('reset-password', { ...fields, error: 'This reset link is invalid. Request a new one.' });
  }

  if (!validPassword(password) || password !== confirmation) {
    return res.status(400).render('reset-password', {
      ...fields, token, error: password !== confirmation
        ? 'Passwords do not match.'
        : 'Use at least 8 characters and at most 72 bytes for your password.'
    });
  }

  // Consume the token and change the password in one write.
  const user = await User.findOneAndUpdate({
    passwordResetToken: createHash('sha256').update(token).digest('hex'),
    passwordResetExpires: { $gt: new Date() },
    demoSeed: { $exists: false }
  }, {
    $set: { password: await bcrypt.hash(password, 12) },
    $unset: { passwordResetToken: 1, passwordResetExpires: 1 },
    $inc: { sessionVersion: 1 }
  });

  if (!user) {
    return res.status(400).render('reset-password', {
      ...fields, error: 'This reset link has expired or was already used. Request a new one.'
    });
  }

  res.render('reset-password', { ...fields, message: 'Password updated. You can now log in with your new password.' });
};
