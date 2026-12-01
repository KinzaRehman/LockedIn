// handle the public landing page and the server health check
exports.getIndex = (req, res) => {
  res.render('index', { title: 'Locked In', currentPath: '/' });
};

// give the hosting service a quick way to check that Express can respond
exports.getHealth = (req, res) => {
  res.json({ ok: true });
};
