const express = require('express');
const homeController = require('../controllers/home');
const authController = require('../controllers/auth');
const profileController = require('../controllers/profile');
const leaderboardController = require('../controllers/leaderboard');
const { ensureAuth, ensureGuest } = require('../middleware/auth');
const { addToken, checkToken } = require('../middleware/csrf');
const challengeRoutes = require('./challenges');
const messageRoutes = require('./messages');
const questionnaireRoutes = require('./questionnaire');
const recoveryRateLimit = require('../middleware/recoveryRateLimit');

const router = express.Router();

router.get('/', homeController.getIndex);
router.get('/api/health', homeController.getHealth);

router.get('/login', ensureGuest, addToken, authController.getLogin);
router.post('/login', ensureGuest, checkToken, addToken, authController.postLogin);
router.get('/signup', ensureGuest, addToken, authController.getSignup);
router.post('/signup', ensureGuest, checkToken, addToken, authController.postSignup);
router.post('/logout', ensureAuth, checkToken, authController.logout);

// Recovery links also work when the browser already has a session.
router.get('/reset', (req, res) => res.redirect('/forgot-password'));
router.get('/forgot-password', addToken, authController.getForgotPassword);
router.post('/forgot-password', checkToken, addToken, recoveryRateLimit, authController.postForgotPassword);
router.get('/reset-password', addToken, authController.getResetPassword);
router.post('/reset-password', checkToken, addToken, recoveryRateLimit, authController.postResetPassword);

router.get('/profile', ensureAuth, addToken, profileController.getProfile);
router.post('/profile', ensureAuth, checkToken, addToken, profileController.postProfile);

// These pages match the existing member screens while their features are planned.
router.use('/questionnaire', questionnaireRoutes);
router.get('/dashboard', ensureAuth, addToken, homeController.getDashboard);
router.use('/challenges', challengeRoutes);
router.get('/leaderboard', ensureAuth, addToken, leaderboardController.getLeaderboardIndex);
router.use('/inbox', messageRoutes);

module.exports = router;
