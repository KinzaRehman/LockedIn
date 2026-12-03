// render the landing page and serve other simple pages
exports.getIndex = (req, res) => {
  res.render('index', { title: 'Locked In', currentPath: '/' });
};

// give the hosting service a quick way to check that Express can respond
exports.getHealth = (req, res) => {
  res.json({ ok: true });
};

// keep Messages accessible from member navigation while the feature is on hold
exports.getInbox = (req, res) => {
  res.render('inbox', { title: 'Locked In' });
};
