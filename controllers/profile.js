// Show and update the signed-in user’s profile.
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const findUserByEmail = require('../services/findUserByEmail');

// Fill the profile form with the account Passport loaded for this request.
exports.getProfile = (req, res) => {
  res.render('profile', {
    title: 'Locked In',
    profile: req.user,
    message: req.query.saved === '1' ? 'Profile saved.' : ''
  });
};

// Update this account and require its current password before changing the email.
exports.postProfile = async (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const motivation = typeof req.body?.motivation === 'string' ? req.body.motivation.trim() : '';
  const fields = { title: 'Locked In', profile: { username, email, motivation } };
  const duplicateMessage = 'Email or username already exists.';

  let error = '';
  if (!username || username.length > 100) {
    error = 'Enter a username of up to 100 characters.';
  } else if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    error = 'Enter a valid email address.';
  } else if (motivation.length > 1000) {
    error = 'Use up to 1,000 characters for your motivation.';
  }
  if (error) {
    return res.status(400).render('profile', { ...fields, error });
  }

  const filter = { _id: req.user.id };
  const update = { $set: { username, motivation } };

  if (email !== req.user.email?.trim().toLowerCase()) {
    // Changing the recovery address requires the current password.
    const password = req.body.currentPassword;
    const account = await User.findById(req.user.id).select('+password');
    if (!account?.password || typeof password !== 'string' || !await bcrypt.compare(password, account.password)) {
      return res.status(403).render('profile', { ...fields, error: 'Enter your current password to change your email.' });
    }

    const existing = await findUserByEmail(email);
    if (existing && existing.id !== req.user.id) {
      return res.status(409).render('profile', { ...fields, error: duplicateMessage });
    }

    // Cancel links sent to the previous address and reject a concurrent password or email change.
    filter.password = account.password;
    filter.$expr = { $eq: ['$email', { $literal: req.user.email }] };
    update.$set.email = email;
    update.$unset = { passwordResetToken: 1, passwordResetExpires: 1 };
  }

  try {
    const result = await User.updateOne(filter, update, { runValidators: true });
    if (!result.matchedCount) {
      return res.status(409).render('profile', { ...fields, error: 'Your account changed. Reload the page and try again.' });
    }
  } catch (error) {
    if (error.code !== 11000) throw error;
    return res.status(409).render('profile', { ...fields, error: duplicateMessage });
  }

  res.redirect(303, '/profile?saved=1');
};
