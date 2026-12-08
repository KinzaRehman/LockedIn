// tell Passport how to verify a login and restore the account on later requests
const { Strategy: LocalStrategy } = require('passport-local');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const findUserByEmail = require('../services/findUserByEmail');

// register the sign-in strategy and the session callbacks
module.exports = function configurePassport(passport) {
  // the login controller calls this strategy when the sign-in form is submitted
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

      // compare the entered password with the existing bcrypt hash
      if (!await bcrypt.compare(password, user.password)) {
        return done(null, false, invalidCredentials);
      }

      return done(null, user);
    } catch (error) {
      return done(error);
    }
  }));

  // keep only the ID and reset version in the session
  passport.serializeUser((user, done) => {
    done(null, { id: user.id, version: user.sessionVersion || 0 });
  });

  // look up the current account each time Passport restores a signed-in session
  passport.deserializeUser(async (account, done) => {
    try {
      const user = await User.findById(account.id).select('+sessionVersion');

      // A password reset makes sessions issued with the old version invalid
      if (!user || user.demoSeed || (user.sessionVersion || 0) !== account.version) {
        return done(null, false);
      }

      return done(null, user);
    } catch (error) {
      return done(error);
    }
  });
};
