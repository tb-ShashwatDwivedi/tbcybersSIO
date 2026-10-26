const cron = require('node-cron');
const logger = require('../utils/logger');
const passwordExpiration = require('../services/passwordExpiration.service');
const { sendPasswordExpiryReminderEmail } = require('../utils/notification');

let scheduledTask = null;

const runPasswordExpiryReminders = async () => {
  const due = await passwordExpiration.listUsersForExpiryReminders();
  for (const row of due) {
    try {
      await sendPasswordExpiryReminderEmail({
        to: row.email,
        username: row.username,
        daysUntilExpiry: row.daysUntilExpiry,
        expiresAt: row.expiresAt,
      });
      await passwordExpiration.markReminderSentToday(row.userId);
      logger.info('Password expiry reminder sent', {
        userId: row.userId,
        daysUntilExpiry: row.daysUntilExpiry,
      });
    } catch (error) {
      logger.error('Password expiry reminder failed', {
        userId: row.userId,
        error: error.message,
      });
    }
  }
};

const startPasswordExpirationReminderJob = () => {
  const timeFromEnv = process.env.PASSWORD_EXPIRY_REMINDER_TIME || process.env.SCHEDULE_TIME;
  const timezone = process.env.TIMEZONE || 'UTC';

  if (!timeFromEnv) {
    logger.warn('Password expiry reminder cron not started: PASSWORD_EXPIRY_REMINDER_TIME unset');
    return null;
  }

  const [hour, minute] = String(timeFromEnv).split(':');
  const cronExpression = `${minute} ${hour} * * *`;

  if (scheduledTask) {
    return scheduledTask;
  }

  scheduledTask = cron.schedule(
    cronExpression,
    async () => {
      try {
        await runPasswordExpiryReminders();
      } catch (error) {
        logger.error('Password expiry reminder cron error', { error: error.message });
      }
    },
    { timezone }
  );

  logger.info('Password expiry reminder cron registered', { cron: cronExpression, timezone });
  return scheduledTask;
};

module.exports = {
  startPasswordExpirationReminderJob,
  runPasswordExpiryReminders,
};
