const express = require('express');
const homeController = require('../controllers/home');
const checkIns = require('../controllers/checkIns');
const challenges = require('../controllers/challenges');
const authController = require('../controllers/auth');
const profileController = require('../controllers/profile');
const leaderboardController = require('../controllers/leaderboard');
const { ensureAuth, ensureGuest } = require('../middleware/auth');
const { addToken, checkToken } = require('../middleware/csrf');
const challengeRoutes = require('./challenges');
const questionnaireRoutes = require('./questionnaire');
const authRateLimit = require('../middleware/authRateLimit');

const router = express.Router();

router.get('/', (req, res, next) => {
  if (req.isAuthenticated()) return addToken(req, res, next);
  next();
}, homeController.getIndex);
router.get('/api/health', homeController.getHealth);

router.get('/login', ensureGuest, addToken, authController.getLogin);
router.post('/login', ensureGuest, checkToken, addToken, authRateLimit, authController.postLogin);
router.get('/signup', ensureGuest, addToken, authController.getSignup);
router.post('/signup', ensureGuest, checkToken, addToken, authRateLimit, authController.postSignup);
router.post('/logout', ensureAuth, checkToken, authController.logout);

// recovery links also work when the browser already has a session
router.get('/reset', (req, res) => res.redirect('/forgot-password'));
router.get('/forgot-password', addToken, authController.getForgotPassword);
router.post('/forgot-password', checkToken, addToken, authRateLimit, authController.postForgotPassword);
router.get('/reset-password', addToken, authController.getResetPassword);
router.post('/reset-password', checkToken, addToken, authRateLimit, authController.postResetPassword);

router.get('/profile', ensureAuth, addToken, profileController.getProfile);
router.post('/profile', ensureAuth, checkToken, addToken, profileController.postProfile);

// mount the member routes under their own URL prefixes
router.use('/questionnaire', questionnaireRoutes);
router.get('/dashboard', ensureAuth, addToken, checkIns.getDashboard);
router.post('/dashboard/start-challenge', ensureAuth, checkToken, addToken, challenges.joinTemplate);
router.use('/challenges', challengeRoutes);
router.get('/leaderboard', ensureAuth, addToken, leaderboardController.getLeaderboardIndex);
router.get('/leaderboard/sample/:key', ensureAuth, addToken, leaderboardController.getSampleChallengeLeaderboard);
router.get('/inbox', ensureAuth, addToken, homeController.getInbox);

module.exports = router;
