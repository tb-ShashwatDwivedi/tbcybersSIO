const { applyTransportPasswordDecrypt } = require('../utils/passwordTransport');

const decryptTransportPasswordFields = (fields = ['password']) => (req, _res, next) => {
  applyTransportPasswordDecrypt(req.body, fields);
  next();
};

module.exports = { decryptTransportPasswordFields };
