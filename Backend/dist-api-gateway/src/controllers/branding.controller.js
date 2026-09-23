const brandingService = require('../services/brandingService');
const logger = require('../utils/logger');

const brandingController = {};

const sendLogoImage = (req, res, type) => {
  try {
    const filePath = brandingService.getLogoPath(type);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.sendFile(filePath);
  } catch (error) {
    const status = error.status || 500;
    logger.error('Failed to serve branding logo', {
      type,
      error: error.message
    });
    return res.status(status).json({
      success: false,
      message: error.message
    });
  }
};

brandingController.getPrimaryLogo = (req, res) => sendLogoImage(req, res, 'primary');

brandingController.getSecondaryLogo = (req, res) => sendLogoImage(req, res, 'secondary');

brandingController.getLogos = (req, res) => {
  try {
    const logos = brandingService.getLogosMetadata();
    return res.status(200).json({
      success: true,
      data: logos
    });
  } catch (error) {
    const status = error.status || 500;
    logger.error('Failed to get branding logos metadata', {
      error: error.message
    });
    return res.status(status).json({
      success: false,
      message: error.message
    });
  }
};

module.exports = brandingController;
