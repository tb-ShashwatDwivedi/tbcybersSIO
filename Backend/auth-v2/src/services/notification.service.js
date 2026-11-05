import {
  notificationEngineGet,
  notificationEnginePostForm,
  notificationEnginePostJson,
  notificationEnginePostMultipart,
} from '../lib/notification-engine-client.js';

export async function getEmailSetup() {
  return notificationEngineGet('/notifications/emailSetup');
}

export async function saveEmailSetup(fields) {
  return notificationEnginePostForm('/notifications/emailSetup', fields);
}

export async function sendEmail(fields) {
  return notificationEnginePostMultipart('/notifications/emails', fields);
}

export async function getSmsSetup() {
  return notificationEngineGet('/notifications/smsSetup');
}

export async function saveSmsSetup(payload) {
  return notificationEnginePostJson('/notifications/smsSetup', payload);
}

export async function sendSms(payload) {
  return notificationEnginePostJson('/notifications/sms', payload);
}
