const mongoose = require('mongoose');

const categories = [
  'Health & Fitness',
  'Mental Wellbeing',
  'Career & Professional Growth',
  'Education & Learning',
  'Financial Growth',
  'Personal Growth',
  'Faith & Spirituality',
  'Relationships & Community',
  'Business & Entrepreneurship',
  'Creativity & Passion Projects',
  'Other'
];

const questionnaireResponseSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  goal: { type: String, default: '', maxlength: 2000 },
  category: [{ type: String, enum: categories }],
  deadline: { type: String, default: '' },
  motivation: { type: String, default: '', maxlength: 2000 },
  commitmentDays: { type: Number, min: 1, max: 7, validate: value => value === null || Number.isInteger(value) },
  obstacle: { type: String, default: '', maxlength: 2000 },
  action: { type: String, default: '', maxlength: 2000 },
  accountability: { type: String, default: '', maxlength: 2000 }
}, { timestamps: true });

questionnaireResponseSchema.statics.categories = categories;

module.exports = mongoose.model('QuestionnaireResponse', questionnaireResponseSchema);
