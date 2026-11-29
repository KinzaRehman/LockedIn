const mongoose = require('mongoose');

const dailyKpiSchema = new mongoose.Schema({
  label: { type: String, required: true, maxlength: 80 },
  unit: { type: String, required: true, maxlength: 30 },
  target: { type: Number, required: true, validate: function (target) {
    return Number.isFinite(target) && (this.targetType !== 'minimum' || target > 0);
  } },
  targetType: { type: String, required: true, enum: ['minimum', 'maximum'] }
});

const screeningQuestionSchema = new mongoose.Schema({
  prompt: { type: String, required: true, maxlength: 300 }
});

const challengeSchema = new mongoose.Schema({
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true, maxlength: 100 },
  category: { type: String, required: true, maxlength: 60 },
  description: { type: String, required: true, maxlength: 2000 },
  startDate: { type: String, required: true },
  endDate: { type: String, required: true, index: true },
  firstJoinedAt: Date,
  daysPerWeek: { type: Number, required: true, min: 1, max: 7, validate: Number.isInteger },
  // Mongoose gives each KPI and question its own ID.
  dailyKpis: { type: [dailyKpiSchema], validate: rows => rows.length >= 1 && rows.length <= 10 },
  screeningQuestions: { type: [screeningQuestionSchema], validate: rows => rows.length <= 10 }
}, { timestamps: true, optimisticConcurrency: true });

module.exports = mongoose.model('Challenge', challengeSchema);
