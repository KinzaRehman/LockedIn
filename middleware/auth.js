exports.ensureAuth = (req, res, next) => {
  if (req.isAuthenticated()) return next();
  return res.redirect('/login');
};

exports.ensureGuest = (req, res, next) => {
  if (!req.isAuthenticated()) return next();
  return res.redirect('/dashboard');
};
