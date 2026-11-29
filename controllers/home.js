const Participation = require('../models/Participation');
const appDate = require('../utils/appDate');

const steps = [
  { title: 'Find your reason', description: 'Decide what you want to work on and why you want to do it.' },
  { title: 'Pick a challenge', description: 'Choose a challenge that fits your goal and follow your progress.' },
  { title: 'Check in', description: 'Log your effort and see how others are doing with their challenges.' }
];

exports.getIndex = (req, res) => {
  // Pass the landing content and active navigation path into the view.
  res.render('index', { title: 'Locked In', currentPath: '/', steps });
};

exports.getHealth = (req, res) => {
  res.json({ ok: true });
};

exports.getDashboard = async (req, res) => {
  const today = appDate();
  const memberships = await Participation.find({ user: req.user.id, leftAt: null })
    .populate({
      path: 'challenge',
      match: { startDate: { $lte: today }, endDate: { $gte: today } },
      select: 'name'
    }).lean();
  const challenges = memberships.map(row => row.challenge).filter(Boolean);
  res.render('dashboard', { title: 'Locked In', challenges });
};
