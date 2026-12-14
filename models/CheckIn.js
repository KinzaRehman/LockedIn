const mongoose = require('mongoose');

const resultSchema = new mongoose.Schema({
  kpiId: { type: mongoose.Schema.Types.ObjectId, required: true },
  actual: { type: Number, required: true, validate: Number.isFinite }
}, { _id: false });

const checkInSchema = new mongoose.Schema({
  participation: { type: mongoose.Schema.Types.ObjectId, ref: 'Participation', required: true },
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  results: { type: [resultSchema], validate: rows => rows.length >= 1 && rows.length <= 10 }
}, { timestamps: true });

checkInSchema.index({ participation: 1, date: 1 }, { unique: true });

checkInSchema.statics.calculateDailyPercentage = function (dailyKpis, results) {
  const values = new Map(results.map(result => [String(result.kpiId), result.actual]));
  const total = dailyKpis.reduce((sum, kpi) => {
    const actual = values.get(String(kpi._id));
    if (kpi.targetType === 'maximum') return sum + (actual <= kpi.target ? 100 : 0);
    return sum + Math.min(actual / kpi.target, 1) * 100;
  }, 0);
  return total / dailyKpis.length;
};

module.exports = mongoose.model('CheckIn', checkInSchema);
