const fs = require('fs');
const path = require('path');

const ASSETS_DIR = path.resolve(__dirname, '../Assets');

const LOGO_FILES = {
  secondary: 'cyber_new_logo.png',
  primary: 'tb-logo-white.png'
};

const brandingService = {};

brandingService.getLogoPath = (type) => {
  const fileName = LOGO_FILES[type];
  if (!fileName) {
    const err = new Error(`Invalid logo type: ${type}`);
    err.status = 400;
    throw err;
  }

  const filePath = path.join(ASSETS_DIR, fileName);
  if (!fs.existsSync(filePath)) {
    const err = new Error(`${type} logo not found`);
    err.status = 404;
    throw err;
  }

  return filePath;
};

brandingService.getLogosMetadata = () => ({
  primary: {
    type: 'primary',
    fileName: LOGO_FILES.primary,
    path: '/api/branding/primary-logo'
  },
  secondary: {
    type: 'secondary',
    fileName: LOGO_FILES.secondary,
    path: '/api/branding/secondary-logo'
  }
});

module.exports = brandingService;
