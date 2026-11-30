// Handle private conversations, challenge discussions, and message moderation actions.
const mongoose = require('mongoose');
const Message = require('../models/Message');
const Participation = require('../models/Participation');
const User = require('../models/User');
const appDate = require('../utils/appDate');

const newYorkTimestamp = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short'
});
const blockedSend = new Error('Private send blocked');

// Read a single text value from a form and clean up extra whitespace.
function textField(value) {
  return typeof value === 'string' ? value.trim() : '';
}

// Find messages going in both directions between the same two users.
function privateThread(user, otherUser) {
  return {
    kind: 'private',
    $or: [
      { sender: user, recipient: otherUser },
      { sender: otherUser, recipient: user }
    ]
  };
}

// Check that the member still belongs to the challenge behind this discussion.
function activeMembership(user, challenge) {
  return Participation.findOne({ user, challenge, leftAt: null }).select('challenge')
    .populate('challenge', 'name endDate');
}

// Load a page of visible messages and keep the history in reading order.
async function renderConversation(req, res, filter, conversation) {
  const before = req.query.before;
  let query = filter;
  if (before !== undefined) {
    if (!mongoose.isObjectIdOrHexString(before)) return res.status(404).send('Message page not found.');
    // Keep old page links working when their cursor message is deleted.
    const cursor = await Message.findOne({ ...filter, _id: before }).select('createdAt').lean();
    if (!cursor) return res.status(404).send('Message page not found.');
    query = { $and: [filter, { $or: [
      { createdAt: { $lt: cursor.createdAt } },
      { createdAt: cursor.createdAt, _id: { $lt: cursor._id } }
    ] }] };
  }

  const records = await Message.find({ ...query, deletedAt: null }).select('sender body createdAt')
    .sort({ createdAt: -1, _id: -1 }).limit(51).populate('sender', 'username').lean();
  const older = records.length > 50 ? records[49]._id : null;
  const messages = records.slice(0, 50).reverse().map(record => ({
    id: record._id,
    sender: record.sender?.username || 'Unknown member',
    isSender: String(record.sender?._id) === req.user.id,
    body: record.body,
    timestamp: record.createdAt.toISOString(),
    displayTime: newYorkTimestamp.format(record.createdAt)
  }));

  res.render('conversation', { title: 'Locked In', ...conversation, messages, older, paged: before !== undefined });
}

// Show the latest visible activity in private threads and the discussions a member can open.
exports.getInbox = async (req, res) => {
  const [records, memberships] = await Promise.all([
    Message.find({ kind: 'private', deletedAt: null, $or: [{ sender: req.user.id }, { recipient: req.user.id }] })
      .select('sender recipient createdAt').sort({ createdAt: -1, _id: -1 })
      .populate('sender', 'username').populate('recipient', 'username').lean(),
    Participation.find({ user: req.user.id, leftAt: null }).select('challenge')
      .populate('challenge', 'name endDate').lean()
  ]);

  const privateConversations = new Map();
  for (const record of records) {
    const otherUser = String(record.sender?._id) === req.user.id ? record.recipient : record.sender;
    if (!otherUser) continue;

    const otherUserId = String(otherUser._id);
    // messages are newest first, so keep the first one we find for this member
    if (privateConversations.has(otherUserId)) continue;

    privateConversations.set(otherUserId, {
      user: otherUser,
      timestamp: record.createdAt.toISOString(),
      displayTime: newYorkTimestamp.format(record.createdAt)
    });
  }

  const today = appDate();
  const discussions = memberships.filter(row => row.challenge).map(row => ({
    id: row.challenge._id,
    name: row.challenge.name,
    readOnly: row.challenge.endDate < today
  })).sort((first, second) => first.name.localeCompare(second.name));

  res.render('inbox', { title: 'Locked In', privateConversations: [...privateConversations.values()], discussions });
};

// Find a real member by their exact username and open the conversation.
exports.startPrivate = async (req, res) => {
  const username = textField(req.body?.username);
  const otherUser = username && username.length <= 100
    ? await User.findOne({ username, demoSeed: { $exists: false } }).select('_id').lean()
    : null;
  if (!otherUser || String(otherUser._id) === req.user.id) {
    return res.status(404).send('Enter the exact username of another member.');
  }
  res.redirect(303, '/inbox/private/' + otherUser._id);
};

// Open the conversation and check whether either member has blocked new messages.
exports.getPrivate = async (req, res) => {
  if (req.params.id.toLowerCase() === req.user.id) return res.status(404).send('Conversation not found.');
  const [user, otherUser] = await Promise.all([
    User.findById(req.user.id).select('_id +blockedUsers').lean(),
    User.findOne({ _id: req.params.id, demoSeed: { $exists: false } }).select('username +blockedUsers').lean()
  ]);
  if (!user || !otherUser) return res.status(404).send('Conversation not found.');

  const blockedByMe = (user.blockedUsers || []).some(id => id.equals(otherUser._id));
  const blockedByOther = (otherUser.blockedUsers || []).some(id => String(id) === req.user.id);
  return renderConversation(req, res, privateThread(req.user.id, otherUser._id), {
    heading: otherUser.username,
    threadUrl: '/inbox/private/' + otherUser._id,
    canSend: !blockedByMe && !blockedByOther,
    blockedByMe,
    isPrivate: true,
    notice: blockedByMe || blockedByOther ? 'New messages are unavailable in this conversation.' : ''
  });
};

// Send as the signed-in user only if neither account has blocked the other.
exports.sendPrivate = async (req, res) => {
  const body = textField(req.body?.body);
  const recipient = req.params.id.toLowerCase();
  if (!body || body.length > 2000) return res.status(400).send('Enter a message of 1 to 2,000 characters.');
  if (recipient === req.user.id || !await User.exists({ _id: recipient, demoSeed: { $exists: false } })) {
    return res.status(404).send('Conversation not found.');
  }

  const sent = await mongoose.connection.transaction(async session => {
    // Write both account rows so a block and a send are ordered even if they arrive together.
    for (const id of [req.user.id, recipient].sort()) {
      const otherId = id === recipient ? req.user.id : recipient;
      const allowed = await User.updateOne({ _id: id, blockedUsers: { $ne: otherId } },
        { $inc: { __v: 1 } }, { session, timestamps: false });
      if (!allowed.matchedCount) throw blockedSend;
    }
    await Message.create([{ kind: 'private', sender: req.user.id, recipient, body }], { session });
    return true;
  }).catch(error => {
    if (error === blockedSend) return false;
    throw error;
  });

  if (!sent) return res.status(403).send('New messages are unavailable in this conversation.');
  res.redirect(303, '/inbox/private/' + recipient);
};

// Keep the conversation history while stopping new private messages.
exports.blockUser = async (req, res) => {
  const otherUser = await User.exists({ _id: req.params.id, demoSeed: { $exists: false } });
  if (!otherUser || String(otherUser._id) === req.user.id) return res.status(404).send('Conversation not found.');
  await User.updateOne({ _id: req.user.id }, { $addToSet: { blockedUsers: otherUser._id } });
  res.redirect(303, '/inbox/private/' + otherUser._id);
};

// Remove this user’s block so messaging can resume if the other person allows it.
exports.unblockUser = async (req, res) => {
  await User.updateOne({ _id: req.user.id }, { $pull: { blockedUsers: req.params.id } });
  res.redirect(303, '/inbox/private/' + req.params.id);
};

// Open a challenge discussion for a current member, with posting disabled after the end date.
exports.getDiscussion = async (req, res) => {
  const membership = await activeMembership(req.user.id, req.params.id).lean();
  if (!membership?.challenge) return res.status(403).send('This discussion is available to challenge members.');
  const canSend = membership.challenge.endDate >= appDate();
  return renderConversation(req, res, { kind: 'challenge', challenge: membership.challenge._id }, {
    heading: membership.challenge.name,
    threadUrl: '/inbox/challenges/' + membership.challenge._id,
    canSend,
    isPrivate: false,
    notice: canSend ? '' : 'This challenge has ended. The discussion is read-only.'
  });
};

// Check that the challenge still accepts posts and save the message under this account.
exports.sendDiscussion = async (req, res) => {
  const body = textField(req.body?.body);
  if (!body || body.length > 2000) return res.status(400).send('Enter a message of 1 to 2,000 characters.');

  const sent = await mongoose.connection.transaction(async session => {
    const membership = await activeMembership(req.user.id, req.params.id).session(session).lean();
    if (!membership?.challenge || membership.challenge.endDate < appDate()) return false;

    // A concurrent leave and post must agree on which happened first.
    await Participation.updateOne({ _id: membership._id }, { $inc: { __v: 1 } }, { session });
    await Message.create([{
      kind: 'challenge', sender: req.user.id, challenge: membership.challenge._id, body
    }], { session });
    return true;
  });

  if (!sent) return res.status(403).send('Only current members can post before the challenge ends.');
  res.redirect(303, '/inbox/challenges/' + req.params.id);
};

// Verify thread access before any report or deletion.
async function messageAccess(req) {
  const message = await Message.findById(req.params.id).select('kind sender recipient challenge deletedAt').lean();
  if (!message) return null;
  const isSender = String(message.sender) === req.user.id;
  if (message.kind === 'private') {
    if (!isSender && String(message.recipient) !== req.user.id) return null;
    return { message, isSender, threadUrl: '/inbox/private/' + (isSender ? message.recipient : message.sender) };
  }

  const membership = await activeMembership(req.user.id, message.challenge).lean();
  if (!membership?.challenge) return null;
  return {
    message, isSender,
    threadUrl: '/inbox/challenges/' + message.challenge,
    readOnly: membership.challenge.endDate < appDate()
  };
}

// Let the reader send one private report about a visible message.
exports.reportMessage = async (req, res) => {
  const access = await messageAccess(req);
  if (!access) return res.status(404).send('Message not found.');
  if (access.isSender || access.message.deletedAt) return res.status(403).send('This message cannot be reported.');

  const reason = textField(req.body?.reason);
  if (!reason || reason.length > 500) return res.status(400).send('Enter a reason of 1 to 500 characters.');

  // The filter prevents two simultaneous reports by the same account.
  const result = await Message.updateOne({
    _id: access.message._id, deletedAt: null, 'reports.reporter': { $ne: req.user.id }
  }, { $push: { reports: { reporter: req.user.id, reason } } }, { runValidators: true });

  if (!result.matchedCount) return res.status(409).send('This message cannot be reported again.');
  res.redirect(303, access.threadUrl);
};

// Let the sender hide the message while keeping its moderation record.
exports.deleteMessage = async (req, res) => {
  const access = await messageAccess(req);
  if (!access) return res.status(404).send('Message not found.');
  if (!access.isSender || access.readOnly) return res.status(403).send('This message cannot be deleted.');
  if (!access.message.deletedAt) {
    // Move the text out of the ordinary message fields in one database update.
    await Message.updateOne({ _id: access.message._id, sender: req.user.id, deletedAt: null }, [
      { $set: { deletedAt: new Date(), deletedBody: '$body' } },
      { $unset: 'body' }
    ], { updatePipeline: true });
  }
  res.redirect(303, access.threadUrl);
};
