// Track short limits per account across all inbox threads in this server process.
const attempts = new Map();
const windowMs = 60 * 1000;
const cleanup = setInterval(() => {
  for (const [key, entry] of attempts) {
    if (entry.expires <= Date.now()) attempts.delete(key);
  }
}, windowMs);
cleanup.unref();

module.exports = function messageRateLimit(action, limit) {
  return (req, res, next) => {
    const key = action + ':' + req.user.id;
    const now = Date.now();
    let entry = attempts.get(key);
    if (!entry || entry.expires <= now) {
      entry = { count: 0, expires: now + windowMs };
      attempts.set(key, entry);
    }

    if (++entry.count > limit) {
      res.set('Retry-After', String(Math.ceil((entry.expires - now) / 1000)));
      return res.status(429).send('Too many inbox requests. Wait a moment and try again.');
    }
    next();
  };
};
