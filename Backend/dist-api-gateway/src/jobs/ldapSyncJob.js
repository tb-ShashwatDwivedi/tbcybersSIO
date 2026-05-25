const cron = require('node-cron');
const { isLdapServiceConfigured } = require('../ldap/config');
const { syncUsers, syncGroups } = require('../services/ldap/ldapSyncService');
const logger = require('../utils/logger');

let scheduledTask = null;

/**
 * Optional scheduled LDAP sync when LDAP_SYNC_CRON is set (standard cron expression).
 * Example: LDAP_SYNC_CRON every 30 minutes: 0 0/30 star-star-star-star
 */
const startLdapSyncJob = () => {
  const cronExpr = process.env.LDAP_SYNC_CRON;
  if (!cronExpr || !String(cronExpr).trim()) {
    return null;
  }

  if (!isLdapServiceConfigured()) {
    logger.warn(
      'LDAP_SYNC_CRON is set but LDAP service account is not configured; sync job not started'
    );
    return null;
  }

  if (scheduledTask) {
    return scheduledTask;
  }

  scheduledTask = cron.schedule(cronExpr, async () => {
    try {
      logger.info('Scheduled LDAP sync started');
      await syncGroups('cron');
      await syncUsers('cron');
      logger.info('Scheduled LDAP sync completed');
    } catch (error) {
      logger.error('Scheduled LDAP sync failed', { error: error.message });
    }
  });

  logger.info('LDAP sync cron job registered', { cron: cronExpr });
  return scheduledTask;
};

const stopLdapSyncJob = () => {
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
  }
};

module.exports = {
  startLdapSyncJob,
  stopLdapSyncJob
};
