// limit repeated login, sign-up, and recovery attempts from the same IP address
const windowMs = 15 * 60 * 1000;
const requests = new Map();

// use separate counters for login and sign-up and a shared counter for both recovery forms
const rules = {
  '/login': { bucket: 'login', limit: 10, view: 'login', action: 'login' },
  '/signup': { bucket: 'signup', limit: 5, view: 'signup', action: 'signup' },
  '/forgot-password': { bucket: 'recovery', limit: 10, view: 'forgot-password', action: 'recovery' },
  '/reset-password': { bucket: 'recovery', limit: 10, view: 'reset-password', action: 'recovery' }
};

// clear old counters so we do not keep a history of IP addresses
const cleanup = setInterval(() => {
  for (const [key, entry] of requests) {
    if (entry.expires <= Date.now()) requests.delete(key);
  }
}, windowMs);
cleanup.unref();

// let the request continue until its counter reaches the limit for the current window
module.exports = function authRateLimit(req, res, next) {
  const { bucket, limit, view, action } = rules[req.route.path];
  const key = bucket + ':' + req.ip;
  const now = Date.now();
  let entry = requests.get(key);
  if (!entry || entry.expires <= now) {
    entry = { count: 0, expires: now + windowMs };
    requests.set(key, entry);
  }

  entry.count++;
  if (entry.count <= limit) {
    return next();
  }

  const seconds = Math.ceil((entry.expires - now) / 1000);
  const minutes = Math.ceil(seconds / 60);
  const minuteLabel = minutes === 1 ? 'minute' : 'minutes';
  res.set('Retry-After', String(seconds));
  return res.status(429).render(view, {
    title: 'Locked In', identifier: '', email: '', username: '', token: '',
    error: `Too many ${action} attempts. Try again in ${minutes} ${minuteLabel}.`
  });
};
