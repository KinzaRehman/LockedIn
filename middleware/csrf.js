const { randomBytes, timingSafeEqual } = require('node:crypto');

exports.addToken = (req, res, next) => {
  // Keep a copy in the session so POST requests can prove they came from our form.
  req.session.csrfToken ||= randomBytes(32).toString('hex');
  res.locals.csrfToken = req.session.csrfToken;
  next();
};

exports.checkToken = (req, res, next) => {
  const submitted = req.body?._csrf;
  const expected = req.session.csrfToken;

  if (typeof submitted !== 'string' || submitted.length !== 64 || !/^[a-f0-9]+$/.test(submitted) ||
      !expected || !timingSafeEqual(Buffer.from(submitted, 'hex'), Buffer.from(expected, 'hex'))) {
    return res.status(403).send('This form has expired. Reload the page and try again.');
  }

  next();
};
