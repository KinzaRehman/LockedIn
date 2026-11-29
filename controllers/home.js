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
