const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema({
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reason: { type: String, required: true, maxlength: 500 },
  createdAt: { type: Date, default: Date.now }
}, { _id: false });

const messageSchema = new mongoose.Schema({
  kind: { type: String, enum: ['private', 'challenge'], required: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  challenge: { type: mongoose.Schema.Types.ObjectId, ref: 'Challenge' },
  body: {
    type: String,
    maxlength: 2000,
    required: function () { return !this.deletedAt; }
  },
  createdAt: { type: Date, default: Date.now },
  deletedAt: Date,
  // Ordinary message queries never select moderation data.
  deletedBody: { type: String, select: false },
  reports: { type: [reportSchema], select: false }
});

messageSchema.pre('validate', function () {
  if (this.kind === 'private' && (!this.recipient || this.challenge || this.recipient.equals(this.sender))) {
    this.invalidate('recipient', 'Choose one other user for a private message.');
  }
  if (this.kind === 'challenge' && (!this.challenge || this.recipient)) {
    this.invalidate('challenge', 'Choose one challenge for a discussion message.');
  }
});

messageSchema.index({ kind: 1, sender: 1, recipient: 1, createdAt: -1, _id: -1 });
messageSchema.index({ kind: 1, recipient: 1, createdAt: -1, _id: -1 });
messageSchema.index({ kind: 1, challenge: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model('Message', messageSchema);
