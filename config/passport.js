const { Strategy: LocalStrategy } = require('passport-local');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const findUserByEmail = require('../services/findUserByEmail');

module.exports = function configurePassport(passport) {
  passport.use(new LocalStrategy({ usernameField: 'email' }, async (email, password, done) => {
    try {
      const user = await findUserByEmail(email, '+password +sessionVersion');
      if (!user || user.demoSeed) return done(null, false, { message: 'Invalid email or password.' });

      if (!/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(user.password)) {
        return done(null, false, {
          message: 'Unable to log in. Use Forgot your password to reset your password, then try again.'
        });
      }

      // Compare the entered password with the existing bcrypt hash.
      if (!await bcrypt.compare(password, user.password)) {
        return done(null, false, { message: 'Invalid email or password.' });
      }

      return done(null, user);
    } catch (error) {
      return done(error);
    }
  }));

  // Keep only the ID and reset version in the session.
  passport.serializeUser((user, done) => {
    done(null, { id: user.id, version: user.sessionVersion || 0 });
  });

  passport.deserializeUser(async (account, done) => {
    try {
      const user = await User.findById(account.id).select('+sessionVersion');

      // A password reset makes sessions issued with the old version invalid.
      if (!user || user.demoSeed || (user.sessionVersion || 0) !== account.version) {
        return done(null, false);
      }

      return done(null, user);
    } catch (error) {
      return done(error);
    }
  });
};
