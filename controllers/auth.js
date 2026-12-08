// sign-in, account creation, and password recovery for the forms in routes/main.js
const passport = require('passport');
const bcrypt = require('bcryptjs');
const { randomBytes, createHash } = require('node:crypto');
const User = require('../models/User');
const findUserByEmail = require('../services/findUserByEmail');
const { passwordResetEmailConfigured, sendPasswordReset } = require('../services/passwordResetEmail');

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const tokenPattern = /^[a-f0-9]{64}$/;

// check the password length and the 72 byte bcrypt limit
function validPassword(password) {
  return typeof password === 'string' && password.length >= 8 && Buffer.byteLength(password) <= 72;
}

// show the login form
exports.getLogin = (req, res) => {
  res.render('login', { title: 'Locked In', identifier: '' });
};

// check the login with Passport and start a session
exports.postLogin = (req, res, next) => {
  const submittedIdentifier = req.body?.identifier ?? req.body?.email;
  const identifier = typeof submittedIdentifier === 'string' ? submittedIdentifier.trim() : '';
  const password = req.body?.password;
  if (!identifier || typeof password !== 'string' || !password) {
    return res.status(400).render('login', {
      title: 'Locked In', identifier, error: 'Enter your username or email and your password.'
    });
  }

  req.body.identifier = identifier;
  passport.authenticate('local', (error, user, info) => {
    if (error) return next(error);
    if (!user) return res.status(401).render('login', { title: 'Locked In', identifier, error: info.message });

    // Passport starts a fresh session after the password is checked
    req.logIn(user, error => {
      if (error) return next(error);
      res.redirect(303, '/dashboard');
    });
  })(req, res, next);
};

// start with a blank sign up form
exports.getSignup = (req, res) => {
  res.render('signup', { title: 'Locked In', username: '', email: '' });
};

// validate the new account, hash the password, and sign the user in
exports.postSignup = async (req, res, next) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = req.body?.password;
  const fields = { title: 'Locked In', username, email };
  const duplicateMessage = 'Email or username already exists.';

  let error = '';
  if (!username || username.length > 100) {
    error = 'Enter a username of up to 100 characters.';
  } else if (email.length > 254 || !emailPattern.test(email)) {
    error = 'Enter a valid email address.';
  } else if (!validPassword(password)) {
    error = 'Use at least 8 characters and at most 72 bytes for your password.';
  }
  if (error) {
    return res.status(400).render('signup', { ...fields, error });
  }

  if (await User.exists({ username }) || await findUserByEmail(email)) {
    return res.status(409).render('signup', { ...fields, error: duplicateMessage });
  }

  let user;
  try {
    // store the bcrypt hash and keep the password out of the session
    user = await User.create({ username, email, password: await bcrypt.hash(password, 12) });
  } catch (error) {
    if (error.code !== 11000) throw error;
    if (error.keyPattern?.['local.email'] || error.keyPattern?.userName) {
      return res.status(503).render('signup', {
        ...fields, error: 'Sign-up is unavailable right now. Try again later.'
      });
    }
    return res.status(409).render('signup', { ...fields, error: duplicateMessage });
  }

  req.logIn(user, error => {
    if (error) return next(error);
    res.redirect(303, '/questionnaire');
  });
};

// end the session and clear its cookie
exports.logout = (req, res, next) => {
  // remove the server session before clearing its cookie
  req.session.destroy(error => {
    if (error) return next(error);
    res.clearCookie('locked-in.sid', {
      httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax'
    });
    res.redirect(303, '/login');
  });
};

// ask for the email address that should receive the reset link
exports.getForgotPassword = (req, res) => {
  res.render('forgot-password', { title: 'Locked In', email: '' });
};

// issue a short-lived reset link and show the same response for any account email
exports.postForgotPassword = async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const fields = { title: 'Locked In', email };
  if (email.length > 254 || !emailPattern.test(email)) {
    return res.status(400).render('forgot-password', { ...fields, error: 'Enter a valid email address.' });
  }

  const emailConfigured = passwordResetEmailConfigured();
  if (process.env.NODE_ENV === 'production' && !emailConfigured) {
    console.error('Password recovery requires RESEND_API_KEY and EMAIL_FROM.');
    return res.status(503).render('forgot-password', {
      ...fields, error: 'Password reset email is temporarily unavailable. Try again later.'
    });
  }

  const user = await findUserByEmail(email);
  if (user && !user.demoSeed) {
    // send the raw token in the link and save only its hash
    const token = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const baseUrl = process.env.APP_URL || process.env.RENDER_EXTERNAL_URL ||
      process.env.CLIENT_URL || 'http://localhost:5000';
    const resetUrl = new URL('/reset-password', baseUrl);
    resetUrl.searchParams.set('token', token);

    // if the account email changed in the meantime, skip this request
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
        console.error('Password recovery delivery failed:', error.status ?? error.name);
      }
    }
  }

  // return the same message for known and unknown addresses
  const message = emailConfigured
    ? 'If this is the email on your account, check your inbox and spam folder for a reset link. The link expires in 30 minutes.'
    : 'If the account exists, check the server terminal for a reset link. It expires in 30 minutes.';
  res.render('forgot-password', { ...fields, message });
};

// open the reset form with the token from the link
exports.getResetPassword = (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  res.render('reset-password', { title: 'Locked In', token: tokenPattern.test(token) ? token : '' });
};

// replace the password only if the reset token is still valid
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

  // consume the token and change the password in one write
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

  res.render('reset-password', { ...fields, message: 'Password updated. You can log in now.' });
};
