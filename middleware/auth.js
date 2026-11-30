// Send users to the right page before an Express route runs.
// Require a signed-in user for member-only pages.
exports.ensureAuth = (req, res, next) => {
  if (req.isAuthenticated()) return next();
  return res.redirect('/login');
};

// Send signed-in users to their dashboard if they open login or sign-up.
exports.ensureGuest = (req, res, next) => {
  if (!req.isAuthenticated()) return next();
  return res.redirect('/dashboard');
};
