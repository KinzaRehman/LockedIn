const express = require('express');
const mongoose = require('mongoose');
const messages = require('../controllers/messages');
const { ensureAuth } = require('../middleware/auth');
const { addToken, checkToken } = require('../middleware/csrf');
const messageRateLimit = require('../middleware/messageRateLimit');

const router = express.Router();
const limitSearches = messageRateLimit('search', 10);
const limitSends = messageRateLimit('send', 15);
const limitReports = messageRateLimit('report', 10);

router.use(ensureAuth);
router.param('id', (req, res, next, id) => {
  if (!mongoose.isObjectIdOrHexString(id)) return res.status(404).send('Inbox item not found.');
  next();
});

router.get('/', addToken, messages.getInbox);
router.post('/start', checkToken, limitSearches, addToken, messages.startPrivate);
router.get('/private/:id', addToken, messages.getPrivate);
router.post('/private/:id', checkToken, limitSends, messages.sendPrivate);
router.post('/private/:id/block', checkToken, messages.blockUser);
router.post('/private/:id/unblock', checkToken, messages.unblockUser);
router.get('/challenges/:id', addToken, messages.getDiscussion);
router.post('/challenges/:id', checkToken, limitSends, messages.sendDiscussion);
router.post('/messages/:id/report', checkToken, limitReports, messages.reportMessage);
router.post('/messages/:id/delete', checkToken, messages.deleteMessage);

module.exports = router;
