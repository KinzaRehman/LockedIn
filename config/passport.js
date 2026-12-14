const { Strategy: LocalStrategy } = require('passport-local');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const findUserByEmail = require('../services/findUserByEmail');

module.exports = function configurePassport(passport) {
  passport.use(new LocalStrategy({ usernameField: 'identifier' }, async (identifier, password, done) => {
    try {
      const selection = '+password +sessionVersion';
      const user = (identifier.includes('@') && await findUserByEmail(identifier, selection)) ||
        await User.findOne({ username: identifier }).select(selection);
      const invalidCredentials = { message: 'Invalid username, email, or password.' };
      if (!user || user.demoSeed) return done(null, false, invalidCredentials);

      if (!/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(user.password)) {
        return done(null, false, {
          message: 'Unable to log in. Use Forgot your password to reset your password, then try again.'
        });
      }

      if (!await bcrypt.compare(password, user.password)) {
        return done(null, false, invalidCredentials);
      }

      return done(null, user);
    } catch (error) {
      return done(error);
    }
  }));

  passport.serializeUser((user, done) => {
    done(null, { id: user.id, version: user.sessionVersion || 0 });
  });

  passport.deserializeUser(async (account, done) => {
    try {
      const user = await User.findById(account.id).select('+sessionVersion');

      if (!user || user.demoSeed || (user.sessionVersion || 0) !== account.version) {
        return done(null, false);
      }

      return done(null, user);
    } catch (error) {
      return done(error);
    }
  });
};
