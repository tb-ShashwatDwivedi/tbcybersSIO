// Simple mock for config/Config
module.exports = {
  PASSWORD_VALIDATION: {
    pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*])\S{12,64}$/,
    message: 'Password must meet requirements'
  },
  TBXMS_BACKEND_IP: 'http://localhost:3000',
  HTTP_HEADER_CONFIG: { 'Content-Type': 'application/json' }
};
