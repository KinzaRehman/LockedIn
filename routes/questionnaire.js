const express = require('express');
const questionnaire = require('../controllers/questionnaire');
const { ensureAuth } = require('../middleware/auth');
const { addToken, checkToken } = require('../middleware/csrf');

const router = express.Router();
router.get('/', ensureAuth, addToken, questionnaire.getQuestionnaire);
router.post('/', ensureAuth, checkToken, addToken, questionnaire.saveQuestionnaire);

module.exports = router;
