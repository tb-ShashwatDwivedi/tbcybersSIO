const express = require('express');
const brandingController = require('../controllers/branding.controller');

const router = express.Router();

router.get('/logos', brandingController.getLogos);
router.get('/primary-logo', brandingController.getPrimaryLogo);
router.get('/secondary-logo', brandingController.getSecondaryLogo);

module.exports = router;
