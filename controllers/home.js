const Challenge = require('../models/Challenge');
const Message = require('../models/Message');
const Participation = require('../models/Participation');

// render the landing page and serve other simple pages
exports.getIndex = (req, res) => {
  res.render('index', { title: 'Locked In', currentPath: '/' });
};

// give the hosting service a quick way to check that Express can respond
exports.getHealth = (req, res) => {
  res.json({ ok: true });
};

exports.getInbox = async (req, res) => {
  const joinedIds = await Participation.distinct('challenge', { user: req.user.id, leftAt: null });
  const visibleChallenges = { _id: { $in: joinedIds } };
  if (!req.app.locals.showDemoData) visibleChallenges.demoSeed = { $in: [null, ''] };
  const challengeIds = joinedIds.length ? await Challenge.distinct('_id', visibleChallenges) : [];
  const comments = challengeIds.length ? await Message.find({
    kind: 'challenge', challenge: { $in: challengeIds }, deletedAt: null
  }).select('challenge sender body createdAt')
    .sort({ createdAt: -1, _id: -1 }).limit(50)
    .populate('challenge', 'name demoSeed').populate('sender', 'username').lean() : [];

  res.render('inbox', {
    title: 'Inbox | Locked In',
    comments: comments.filter(comment => comment.challenge)
  });
};
