const crypto = require('crypto');
const NodeCache = require('node-cache');

const store = new NodeCache({ stdTTL: 300, checkperiod: 60, useClones: false });

const COOKIE_NAME = 'captcha_id';
const ID_HEADER = 'X-Captcha-Id';
const TTL_SEC = 300;

function issueCaptcha(text) {
  const id = crypto.randomBytes(16).toString('hex');
  store.set(id, String(text));
  return id;
}

function consumeCaptcha(id, answer) {
  if (!id || answer == null || String(answer).trim() === '') {
    return false;
  }
  const expected = store.get(id);
  if (expected == null) {
    return false;
  }
  store.del(id);
  return (
    String(answer).trim().toLowerCase() === String(expected).trim().toLowerCase()
  );
}

module.exports = {
  COOKIE_NAME,
  ID_HEADER,
  TTL_SEC,
  issueCaptcha,
  consumeCaptcha
};
