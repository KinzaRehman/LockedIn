const express = require('express');
const mongoose = require('mongoose');
const challenges = require('../controllers/challenges');
const participation = require('../controllers/participation');
const checkIns = require('../controllers/checkIns');
const leaderboard = require('../controllers/leaderboard');
const { ensureAuth } = require('../middleware/auth');
const { addToken, checkToken } = require('../middleware/csrf');

const router = express.Router();
router.use(ensureAuth);
router.param('id', (req, res, next, id) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(404).send('Challenge not found.');
  }
  next();
});

router.get('/', addToken, challenges.getChallenges);
router.get('/community', addToken, challenges.getCommunityChallenges);
router.get('/templates/:key', addToken, challenges.getTemplate);
router.post('/templates/:key/join', checkToken, addToken, challenges.joinTemplate);
router.get('/mine', addToken, challenges.getMyChallenges);
router.get('/joined', addToken, participation.getJoinedChallenges);
router.get('/new', addToken, challenges.getNewChallenge);
router.post('/', checkToken, addToken, challenges.createChallenge);
router.get('/:id', addToken, challenges.getChallenge);
router.get('/:id/leaderboard', addToken, leaderboard.getChallengeLeaderboard);
router.get('/:id/edit', challenges.ensureOwner, addToken, challenges.getEditChallenge);
router.post('/:id/edit', checkToken, challenges.ensureOwner, addToken, challenges.updateChallenge);
router.post('/:id/delete', checkToken, challenges.ensureOwner, challenges.deleteChallenge);

router.get('/:id/join', addToken, participation.getJoin);
router.post('/:id/join', checkToken, addToken, participation.join);
router.post('/:id/leave', checkToken, participation.leave);
router.get('/:id/check-in', addToken, checkIns.getCheckIn);
router.post('/:id/check-in', checkToken, addToken, checkIns.saveCheckIn);

module.exports = router;
