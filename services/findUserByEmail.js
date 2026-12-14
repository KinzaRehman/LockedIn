const User = require('../models/User');

module.exports = async function findUserByEmail(email, selection = '') {
  const normalized = email.trim().toLowerCase();
  const exact = await User.findOne({ email: normalized }).select(selection);
  if (exact) return exact;

  return User.findOne({
    $expr: {
      $eq: [{ $toLower: { $trim: { input: '$email' } } }, { $literal: normalized }]
    }
  }).select(selection);
};
