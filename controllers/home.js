const Participation = require('../models/Participation');
const appDate = require('../utils/appDate');

const steps = ['Choose a challenge', 'Log your daily check-ins', 'Compare progress with your group'];

exports.getIndex = (req, res) => {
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
