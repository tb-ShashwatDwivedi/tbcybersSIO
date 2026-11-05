const auditRepository = require('../repositories/audit.repository');

async function log(entry) {
  return auditRepository.insert(entry);
}

module.exports = { log };
