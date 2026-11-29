const mongoose = require('mongoose');

const screeningAnswerSchema = new mongoose.Schema({
  questionId: { type: mongoose.Schema.Types.ObjectId, required: true },
  answer: { type: String, required: true, maxlength: 1000 }
}, { _id: false });

const participationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  challenge: { type: mongoose.Schema.Types.ObjectId, ref: 'Challenge', required: true },
  joinedAt: { type: Date, required: true },
  leftAt: { type: Date, default: null },
  screeningAnswers: [screeningAnswerSchema]
});

// Keep one membership record even after the member leaves.
participationSchema.index({ user: 1, challenge: 1 }, { unique: true });

module.exports = mongoose.model('Participation', participationSchema);
