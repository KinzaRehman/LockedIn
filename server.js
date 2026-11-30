// Load the root environment file before reading any server settings.
require('dotenv').config({ quiet: true });

const express = require('express');
const path = require('node:path');
const passport = require('passport');
const session = require('express-session');
const { MongoStore } = require('connect-mongo');
const connectDB = require('./config/database');
const configurePassport = require('./config/passport');
const User = require('./models/User');
const Challenge = require('./models/Challenge');
const QuestionnaireResponse = require('./models/QuestionnaireResponse');
const Participation = require('./models/Participation');
const CheckIn = require('./models/CheckIn');
const Message = require('./models/Message');
const mainRoutes = require('./routes/main');

async function startServer() {
  const port = process.env.PORT || 5000;
  const production = process.env.NODE_ENV === 'production';
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
    throw new Error('Set SESSION_SECRET to a random value of at least 32 characters.');
  }
  if (!process.env.MONGO_URI) throw new Error('Set MONGO_URI in the root .env file.');

  const connection = await connectDB();
  await Promise.all([
    User.init(), Challenge.init(), QuestionnaireResponse.init(), Participation.init(), CheckIn.init(), Message.init()
  ]);

  const app = express();
  app.disable('x-powered-by');
  if (production) app.set('trust proxy', 1);
  app.set('view engine', 'ejs');
  app.locals.showDemoData = connection.connection.name === 'locked-in-ejs-dev';
  app.set('views', path.join(__dirname, 'views'));
  app.use(express.static(path.join(__dirname, 'public')));
  app.use(express.urlencoded({ extended: false }));

  // The cookie holds a session ID. MongoDB holds the session itself.
  app.use(session({
    name: 'locked-in.sid',
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      client: connection.connection.getClient(),
      dbName: connection.connection.name
    }),
    cookie: { httpOnly: true, secure: production, sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 }
  }));

  configurePassport(passport);
  app.use(passport.initialize());
  app.use(passport.session());

  app.use((req, res, next) => {
    res.locals.currentPath = req.path;
    res.locals.signedIn = req.isAuthenticated();
    res.locals.showSampleActivity = false;
    res.locals.error = '';
    res.locals.message = '';
    // Account pages can contain personal details or recovery tokens.
    res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
    next();
  });

  app.use('/', mainRoutes);
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    console.error('Request failed:', error.name);
    res.status(500).send('Something went wrong. Please try again.');
  });

  const server = app.listen(port, error => {
    if (error) {
      console.error('Server could not listen:', error.code);
      process.exit(1);
    }
    console.log(`Locked In is running on port ${server.address().port}.`);
  });
}

startServer().catch(error => {
  // Driver errors can include connection details. Log only the error type.
  const message = !process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32 ||
    !process.env.MONGO_URI ? error.message : error.name;
  console.error('Server startup failed:', message);
  process.exit(1);
});
