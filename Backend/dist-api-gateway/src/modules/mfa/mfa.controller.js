const mfaService = require('./mfa.service');
const { sendAuthJson } = require('../../utils/authCookies');

let finalizeUserLoginRef = null;

const bindFinalizeUserLogin = (fn) => {
  finalizeUserLoginRef = fn;
};

const auditMetaFromReq = (req) => ({
  actorUserId: req.user?.userId || null,
  actorUsername: req.user?.username || null,
  ipAddress:
    (typeof req.headers['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : null) || req.ip || null,
  userAgent: req.get('user-agent') || null,
});

const postEnrollment = async (req, res) => {
  const payload = await mfaService.getEnrollmentPayload(req.mfaChallenge);
  res.json({
    success: true,
    ...payload,
  });
};

const postQr = async (req, res) => {
  const payload = await mfaService.getQrCodePayload(req.mfaChallenge);
  res.json({
    success: true,
    ...payload,
  });
};

const postEnrollmentVerify = async (req, res) => {
  const otp = String(req.body.otp || req.body.code || '').trim();
  if (!/^\d{6}$/.test(otp)) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_OTP_FORMAT',
      message: 'OTP must be a 6-digit code',
    });
  }

  if (!finalizeUserLoginRef) {
    return res.status(503).json({
      success: false,
      message: 'Login finalization is not available',
    });
  }

  const result = await mfaService.verifyEnrollmentOtp({
    decodedChallenge: req.mfaChallenge,
    otp,
    finalizeLogin: finalizeUserLoginRef,
    auditMeta: auditMetaFromReq(req),
  });

  return sendAuthJson(res, req, result);
};

const postVerifyLogin = async (req, res) => {
  const otp = String(req.body.otp || req.body.code || '').trim();
  if (!/^\d{6}$/.test(otp)) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_OTP_FORMAT',
      message: 'OTP must be a 6-digit code',
    });
  }

  if (!finalizeUserLoginRef) {
    return res.status(503).json({
      success: false,
      message: 'Login finalization is not available',
    });
  }

  const result = await mfaService.verifyLoginOtp({
    decodedChallenge: req.mfaChallenge,
    otp,
    finalizeLogin: finalizeUserLoginRef,
    auditMeta: auditMetaFromReq(req),
  });

  return sendAuthJson(res, req, result);
};

const getStatus = async (req, res) => {
  const targetUserId = req.query.userId || req.user?.userId;
  const status = await mfaService.getMfaStatusForUser(targetUserId);
  res.json({ success: true, ...status });
};

const putAdminEnable = async (req, res) => {
  const status = await mfaService.enableMfaForUser({
    adminUserId: req.user.userId,
    targetUserId: req.params.userId,
    auditMeta: auditMetaFromReq(req),
  });
  res.json({ success: true, ...status });
};

const putAdminDisable = async (req, res) => {
  const status = await mfaService.disableMfaForUser({
    adminUserId: req.user.userId,
    targetUserId: req.params.userId,
    auditMeta: auditMetaFromReq(req),
  });
  res.json({ success: true, ...status });
};

const deleteAdminReset = async (req, res) => {
  const status = await mfaService.resetMfaForUser({
    adminUserId: req.user.userId,
    targetUserId: req.params.userId,
    auditMeta: auditMetaFromReq(req),
  });
  res.json({ success: true, ...status });
};

const getPolicy = async (req, res) => {
  const policy = await mfaService.getConsoleMfaPolicy();
  res.json({ success: true, ...policy });
};

const putPolicy = async (req, res) => {
  const enforceConsoleMfa = Boolean(req.body?.enforceConsoleMfa);
  const policy = await mfaService.setConsoleMfaPolicy({
    enforceConsoleMfa,
    adminUserId: req.user.userId,
    auditMeta: auditMetaFromReq(req),
  });
  res.json({ success: true, ...policy });
};

const postAdminStepUp = async (req, res) => {
  const otp = String(req.body.otp || req.body.code || '').trim();
  if (!/^\d{6}$/.test(otp)) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_OTP_FORMAT',
      message: 'OTP must be a 6-digit code',
    });
  }

  const result = await mfaService.verifyAdminStepUpOtp({
    adminUserId: req.user.userId,
    otp,
    auditMeta: auditMetaFromReq(req),
  });

  return res.json({ success: true, ...result });
};

module.exports = {
  bindFinalizeUserLogin,
  postEnrollment,
  postQr,
  postEnrollmentVerify,
  postVerifyLogin,
  getStatus,
  putAdminEnable,
  putAdminDisable,
  deleteAdminReset,
  postAdminStepUp,
};
