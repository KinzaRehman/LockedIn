// Protect form submissions by checking a token tied to the user’s session.
const { randomBytes, timingSafeEqual } = require('node:crypto');

// Make the session token available to the hidden input in an EJS form.
exports.addToken = (req, res, next) => {
  // Keep a copy in the session so POST requests can prove they came from our form.
  req.session.csrfToken ||= randomBytes(32).toString('hex');
  res.locals.csrfToken = req.session.csrfToken;
  next();
};

// Reject a missing or incorrect token before the route changes any data.
exports.checkToken = (req, res, next) => {
  const submitted = req.body?._csrf;
  const expected = req.session.csrfToken;

  if (typeof submitted !== 'string' || submitted.length !== 64 || !/^[a-f0-9]+$/.test(submitted) ||
      !expected || !timingSafeEqual(Buffer.from(submitted, 'hex'), Buffer.from(expected, 'hex'))) {
    return res.status(403).send('This form has expired. Reload the page and try again.');
  }

  next();
};
