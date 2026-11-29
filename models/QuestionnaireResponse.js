const mongoose = require('mongoose');

const questionnaireResponseSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  goal: { type: String, default: '', maxlength: 2000 },
  motivation: { type: String, default: '', maxlength: 2000 },
  commitmentDays: { type: Number, min: 1, max: 7, validate: value => value === null || Number.isInteger(value) },
  obstacle: { type: String, default: '', maxlength: 2000 },
  action: { type: String, default: '', maxlength: 2000 }
}, { timestamps: true });

module.exports = mongoose.model('QuestionnaireResponse', questionnaireResponseSchema);
