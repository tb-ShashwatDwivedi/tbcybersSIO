const crypto = require("crypto");
const { API_TOKEN, REVIEWER } = require("./config");

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function bearerFrom(req) {
  const hdr = String(req.headers.authorization || "");
  if (hdr.startsWith("Bearer ")) return hdr.slice(7).trim();
  return "";
}

function requireAuth(req, res, next) {
  const got = bearerFrom(req);
  if (!got || !safeEqual(got, API_TOKEN)) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized",
      data: null,
      errors: ["missing or invalid bearer token"],
    });
  }
  req.auth = { reviewer: REVIEWER };
  return next();
}

module.exports = { requireAuth };
