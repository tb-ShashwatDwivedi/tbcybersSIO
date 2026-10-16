import * as notificationService from '../services/notification.service.js';

function sendUpstream(res, { status, body }) {
  return res.status(status).json(body);
}

export async function getEmailSetup(req, res) {
  const result = await notificationService.getEmailSetup();
  return sendUpstream(res, result);
}

export async function postEmailSetup(req, res) {
  const result = await notificationService.saveEmailSetup(req.body ?? {});
  return sendUpstream(res, result);
}

export async function postEmail(req, res) {
  const result = await notificationService.sendEmail(req.body ?? {});
  return sendUpstream(res, result);
}

export async function getSmsSetup(req, res) {
  const result = await notificationService.getSmsSetup();
  return sendUpstream(res, result);
}

export async function postSmsSetup(req, res) {
  const result = await notificationService.saveSmsSetup(req.body ?? {});
  return sendUpstream(res, result);
}

export async function postSms(req, res) {
  const result = await notificationService.sendSms(req.body ?? {});
  return sendUpstream(res, result);
}
