// Handle the public landing page and the server health check.
const steps = ['Choose a challenge', 'Log your daily check-ins', 'Compare progress with your group'];

// Send the three getting-started steps to the landing page.
exports.getIndex = (req, res) => {
  res.render('index', { title: 'Locked In', currentPath: '/', steps });
};

// Give the hosting service a quick way to check that Express can respond.
exports.getHealth = (req, res) => {
  res.json({ ok: true });
};
