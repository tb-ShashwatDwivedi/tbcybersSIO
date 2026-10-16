const axios = require('axios');
const dotenv = require('dotenv');
const https = require('https');
const crypto = require('crypto');
const logger = require('./logger');
const notificationEngine = require('./notificationEngineClient');

dotenv.config();

const priorityForSource = (source) => {
  switch (source) {
    case 'SIEM':
    case 'UEBA':
      return process.env.NOTIFICATION_ENGINE_EMAIL_PRIORITY || 'high';
    default:
      return 'normal';
  }
};

const dispatchEmail = async ({ to, subject, html, source = 'SYSTEM', priority }) =>
  notificationEngine.sendEmail({
    to,
    subject,
    html,
    priority: priority ?? priorityForSource(source),
  });

const verifyEmailConnection = async () => {
  if (!notificationEngine.isConfigured()) {
    logger.error(
      'Notification engine not configured (NOTIFICATION_ENGINE_BASE_URL and NOTIFICATION_ENGINE_API_KEY required)'
    );
    return false;
  }
  logger.info('Notification engine configured for email and SMS delivery');
  return true;
};

const dispatchSms = async ({ to, message }) =>
  notificationEngine.sendSms({ to, message });

/**
 * Send SMS via Notification Engine.
 * Set SMS_ENABLED=true and provide `to` or ALERT_SMS_RECIPIENT in .env.
 * @param {{ to?: string|string[], message: string }} smsContent
 */
const sendSmsNotification = async (smsContent) => {
  try {
    if (process.env.SMS_ENABLED !== 'true') {
      logger.info('SMS disabled via SMS_ENABLED environment configuration');
      return { success: false, reason: 'disabled' };
    }

    const to = smsContent?.to ?? process.env.ALERT_SMS_RECIPIENT;
    const message = smsContent?.message;

    if (!to || !message) {
      throw new Error('SMS requires recipient (to or ALERT_SMS_RECIPIENT) and message');
    }

    const result = await dispatchSms({ to, message });

    logger.info('SMS notification sent', { transport: 'engine' });
    return result;
  } catch (error) {
    logger.error('Error sending SMS notification', { error: error.message });
    return { success: false, error: error.message };
  }
};

/**
 * Send email notification via Notification Engine.
 * @param {Object} emailContent - { to, subject, html }
 * @param {string} source - 'UEBA' | 'SIEM' | 'SYSTEM'
 */
const sendEmailNotification = async (emailContent, source = 'SYSTEM') => {
  try {
    let emailEnabled = false;

    switch (source) {
      case 'UEBA':
        emailEnabled = process.env.EMAIL_UEBA_ENABLED === 'true';
        break;
      case 'SIEM':
        emailEnabled = process.env.EMAIL_SIEM_ENABLED === 'true';
        break;
      default:
        emailEnabled = false;
    }

    if (!emailEnabled) {
      logger.info(`Email disabled for ${source} via environment configuration`);
      return { success: false, reason: 'disabled' };
    }

    if (!emailContent?.to || !emailContent?.subject || !emailContent?.html) {
      throw new Error('Invalid email content provided');
    }

    const result = await dispatchEmail({
      to: emailContent.to,
      subject: emailContent.subject,
      html: emailContent.html,
      source,
    });

    logger.info('Email notification sent', { source, transport: 'engine' });
    return result;
  } catch (error) {
    logger.error('Error sending email notification', { source, error: error.message });
    return { success: false, error: error.message };
  }
};

const createITSMTicket = async (data, source = 'SYSTEM') => {
  let integrationEnabled = false;

  switch (source) {
    case 'UEBA':
      integrationEnabled = process.env.TBITSM_UEBA_INTEGRATION === 'true';
      break;
    case 'SIEM':
      integrationEnabled = process.env.TBITSM_SIEM_INTEGRATION === 'true';
      break;
    default:
      integrationEnabled = false;
  }

  if (!integrationEnabled) {
    logger.info(`ITSM ticket creation disabled for ${source}`);
    return { success: false, reason: 'disabled' };
  }

  if (!data) {
    throw new Error('Invalid data provided for ITSM ticket creation');
  }

  try {
    let description = '';
    let title = '';
    let priority = 'Medium';

    switch (source) {
      case 'UEBA':
        title = 'UEBA High Risk Activity Alert';
        description = `UEBA Activity detected:
  Event Type: ${data.exceededAttributes}
  Risk Score: ${data.values[0]}%
  Agent ID: ${data.source_id[0]}
  Agent Name: ${data.source_id[1]}
  Timestamp: ${data.time}`;
        priority = 'High';
        break;

      case 'SIEM': {
        const ruleLevel = parseInt(data.rule_level, 10) || 0;
        if (ruleLevel >= 14) {
          priority = 'Critical';
        } else if (ruleLevel >= 10) {
          priority = 'High';
        } else if (ruleLevel >= 6) {
          priority = 'Medium';
        } else {
          priority = 'Low';
        }

        title = `Critical Alert: Rules with Level ${process.env.SIEM_RULE_LEVEL} or Above Detected`;
        description = `Critical Alerts with level ${process.env.SIEM_RULE_LEVEL} or above:
  Agent IP: ${data.agent_ip || 'N/A'}
  Agent Name: ${data.agent_name || 'N/A'}
  Agent ID: ${data.agent_id || 'N/A'}
  Description: ${data.rule_description || 'N/A'}
  Rule Id: ${data.rule_id || 'N/A'}
  Rule Level: ${data.rule_level || 'N/A'}
  Timestamp: ${data.timestamp || 'N/A'}
  Priority: ${priority}`;
        break;
      }

      default:
        title = 'System Generated Alert';
        description = `System Alert: ${JSON.stringify(data, null, 2)}`;
        priority = 'Medium';
    }

    const requiredEnvVars = [
      'TBITSM_USERNAME',
      'TBITSM_PASSWORD',
      'ITSM_BASE_URL',
      'ITSM_VERSION',
    ];

    const missingVars = requiredEnvVars.filter((varName) => !process.env[varName]);
    if (missingVars.length > 0) {
      throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
    }

    const timestamp = Date.now();
    const randomString = crypto.randomBytes(4).toString('hex');
    const alarmId = `${source}_${timestamp}_${randomString}`;

    const functionalciId = process.env.TBITSM_FUNCTIONALCI_ID || '';
    let functionalcisList = [];

    if (functionalciId) {
      if (functionalciId.toUpperCase().includes('SELECT')) {
        functionalcisList = [{ functionalci_id: functionalciId }];
      } else {
        functionalcisList = [{
          functionalci_id: `SELECT FunctionalCI WHERE name='${functionalciId}'`,
        }];
      }
    }

    const ticketData = {
      operation: 'core/create',
      comment: 'Automatically Created Incident',
      class: 'Incident',
      output_fields: '*',
      fields: {
        origin: 'system_generated',
        org_id: process.env.TBITSM_ORG_ID,
        caller_id: process.env.TBITSM_CALLER_ID || '0',
        title,
        description,
        Alarm_ID: alarmId,
        functionalcis_list: functionalcisList,
      },
    };

    const auth = Buffer.from(
      `${process.env.TBITSM_USERNAME}:${process.env.TBITSM_PASSWORD}`
    ).toString('base64');

    const httpsAgent = new https.Agent({ rejectUnauthorized: false });

    const response = await axios({
      method: 'post',
      url: `${process.env.ITSM_BASE_URL}/tbitsm/webservices/rest.php`,
      params: {
        version: `${process.env.ITSM_VERSION || '1.0'}`,
        json_data: JSON.stringify(ticketData),
      },
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      httpsAgent,
    });

    if (!response.data) {
      throw new Error('Empty response from ITSM service');
    }

    logger.info(`ITSM ticket created for ${source}`);
    return { success: true, response: response.data };
  } catch (error) {
    logger.error(`Error creating ITSM ticket for ${source}`, { error: error.message });
    return { success: false, error: error.message };
  }
};

const sendLicenseAlertEmail = async ({
  customerName = 'Customer',
  productName,
  daysLeft = 0,
  type,
}) => {
  const product = productName || 'CyberSIO';
  logger.info('License email triggered', { customerName, productName: product, daysLeft, type });

  try {
    const toEmail = process.env.LICENSE_EMAIL;

    if (!toEmail) {
      throw new Error('LICENSE_EMAIL is not configured in .env');
    }

    let subject = '';
    let html = '';

    if (type === 'warning') {
      subject = `Reminder: ${product} License Expiring in ${daysLeft} Day(s)`;
      html = `
          <p>Dear ${customerName},</p>
          <p>Your <strong>${product}</strong> license will expire in
          <strong>${daysLeft} day(s)</strong>.</p>
          <p>Please renew your license before expiry to avoid service disruption.</p>
          <br/>
          <p>Regards,<br/>CyberSIO Team</p>
        `;
    } else if (type === 'grace') {
      subject = `Action Required: ${product} License in Grace Period (${daysLeft} Day(s) Remaining)`;
      html = `
          <p>Dear ${customerName},</p>
          <p>Your <strong>${product}</strong> license has expired.</p>
          <p>
            The platform is currently in <strong>restricted mode</strong>.
            Backend services are running, but <strong>UI access is disabled</strong>.
          </p>
          <p>
            Please upgrade your license within
            <strong>${daysLeft} day(s)</strong> to restore full platform access.
          </p>
          <p style="color:red;">
            Failure to upgrade within the grace period will result in complete service shutdown.
          </p>
          <br/>
          <p>Regards,<br/>CyberSIO Team</p>
        `;
    } else if (type === 'final') {
      subject = `${product} Services Stopped – License Upgrade Required`;
      html = `
          <p>Dear ${customerName},</p>
          <p>
            As your <strong>${product}</strong> license was not upgraded within the
            <strong>7-day grace period</strong>,
            backend and platform services have been stopped.
          </p>
          <p>To resume services, please upgrade your license immediately.</p>
          <p>For assistance, contact CyberSIO support or sales team.</p>
          <br/>
          <p>Regards,<br/>CyberSIO Team</p>
        `;
    } else {
      throw new Error(`Invalid license email type: ${type}`);
    }

    const result = await dispatchEmail({
      to: toEmail,
      subject,
      html,
      source: 'LICENSE',
      priority: 'high',
    });

    logger.info(`License email sent to ${toEmail}`, { type, productName: product });
    return result;
  } catch (error) {
    logger.error('License email failed', { error: error.message });
    return { success: false, error: error.message };
  }
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const sendAuthEmail = async ({ to, subject, html }) => {
  if (!notificationEngine.isConfigured()) {
    const err = new Error('Notification engine is not configured');
    err.status = 503;
    throw err;
  }
  return dispatchEmail({
    to,
    subject,
    html,
    source: 'AUTH',
    priority: 'high',
  });
};

const buildPasswordResetOtpHtml = ({ username, otp, expiresMinutes }) => {
  const safeName = escapeHtml(username);
  const safeOtp = escapeHtml(otp);
  // shortcut: table + bgcolor + no gradient — Outlook/Gmail render parity; upgrade if brand needs VML gradient
  return `
<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <meta name="color-scheme" content="light"/>
  <meta name="supported-color-schemes" content="light"/>
  <!--[if mso]>
  <noscript>
    <xml>
      <o:OfficeDocumentSettings>
        <o:PixelsPerInch>96</o:PixelsPerInch>
      </o:OfficeDocumentSettings>
    </xml>
  </noscript>
  <![endif]-->
</head>
<body style="margin:0;padding:0;background-color:#eef2f7;font-family:Segoe UI,Arial,Helvetica,sans-serif;color:#334155;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#eef2f7" style="background-color:#eef2f7;">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" width="520" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:520px;background-color:#ffffff;border:1px solid #e2e8f0;">
          <tr>
            <td bgcolor="#1e40af" style="background-color:#1e40af;padding:28px 32px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="font-size:22px;font-weight:bold;color:#ffffff;font-family:Segoe UI,Arial,Helvetica,sans-serif;line-height:28px;mso-line-height-rule:exactly;">
                    CyberSIO
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:6px;font-size:13px;color:#bfdbfe;font-family:Segoe UI,Arial,Helvetica,sans-serif;line-height:18px;mso-line-height-rule:exactly;">
                    Secure password reset
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td bgcolor="#ffffff" style="background-color:#ffffff;padding:32px 32px 24px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="font-size:15px;line-height:24px;color:#334155;font-family:Segoe UI,Arial,Helvetica,sans-serif;padding-bottom:12px;mso-line-height-rule:exactly;">
                    Hello <strong style="color:#0f172a;font-weight:bold;">${safeName}</strong>,
                  </td>
                </tr>
                <tr>
                  <td style="font-size:14px;line-height:22px;color:#64748b;font-family:Segoe UI,Arial,Helvetica,sans-serif;padding-bottom:28px;mso-line-height-rule:exactly;">
                    Enter this one-time verification code on the login page to set a new password:
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding-bottom:24px;">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" align="center">
                      <tr>
                        <td align="center" bgcolor="#f8fafc" style="background-color:#f8fafc;border:2px dashed #94a3b8;padding:18px 36px;font-size:34px;font-weight:bold;letter-spacing:10px;color:#0f172a;font-family:Consolas,Monaco,Courier New,monospace;line-height:40px;mso-line-height-rule:exactly;">
                          ${safeOtp}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="font-size:13px;line-height:20px;color:#64748b;font-family:Segoe UI,Arial,Helvetica,sans-serif;padding-bottom:20px;mso-line-height-rule:exactly;">
                    Code expires in <strong style="color:#dc2626;font-weight:bold;">${expiresMinutes} minutes</strong>
                  </td>
                </tr>
                <tr>
                  <td>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td width="4" bgcolor="#f59e0b" style="width:4px;background-color:#f59e0b;font-size:0;line-height:0;">&nbsp;</td>
                        <td bgcolor="#fff7ed" style="background-color:#fff7ed;padding:12px 16px;font-size:12px;line-height:18px;color:#92400e;font-family:Segoe UI,Arial,Helvetica,sans-serif;mso-line-height-rule:exactly;">
                          Never share this code. If you did not request a reset, you can safely ignore this email.
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td bgcolor="#f8fafc" style="background-color:#f8fafc;padding:20px 32px 28px;border-top:1px solid #e2e8f0;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td align="center" style="font-size:12px;line-height:18px;color:#94a3b8;font-family:Segoe UI,Arial,Helvetica,sans-serif;mso-line-height-rule:exactly;">
                    &copy; CyberSIO &middot; Automated message, please do not reply
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};

const sendPasswordResetOtpEmail = async ({ to, username, otp, expiresMinutes = 15 }) =>
  sendAuthEmail({
    to,
    subject: 'Your CyberSIO password reset code',
    html: buildPasswordResetOtpHtml({ username, otp, expiresMinutes }),
  });

const buildAccountLockedEmailHtml = ({ username, lockType }) => {
  const safeName = escapeHtml(username);
  const permanent = lockType === 'permanent';
  const headline = permanent
    ? 'Your CyberSIO account has been permanently locked'
    : 'Your CyberSIO account has been temporarily locked';
  const detail = permanent
    ? 'An administrator must unlock your account before you can sign in again. You cannot reset your password using Forgot password while permanently locked.'
    : 'Too many failed sign-in attempts were detected. You can try again after the lock period ends, or contact your administrator.';
  return `
<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:0;background-color:#eef2f7;font-family:Segoe UI,Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#eef2f7">
    <tr><td align="center" style="padding:32px 16px;">
      <table role="presentation" width="520" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="max-width:520px;border:1px solid #e2e8f0;">
        <tr><td bgcolor="#b91c1c" style="background-color:#b91c1c;padding:24px 28px;color:#ffffff;font-size:20px;font-weight:bold;">CyberSIO account locked</td></tr>
        <tr><td style="padding:28px;color:#334155;font-size:14px;line-height:22px;">
          <p style="margin:0 0 12px;">Hello <strong>${safeName}</strong>,</p>
          <p style="margin:0 0 16px;"><strong>${headline}</strong></p>
          <p style="margin:0;">${detail}</p>
        </td></tr>
        <tr><td bgcolor="#f8fafc" style="padding:16px 28px;font-size:12px;color:#94a3b8;text-align:center;">Automated security notification — do not reply</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
};

const sendAccountLockedEmail = async ({ to, username, lockType }) =>
  sendAuthEmail({
    to,
    subject:
      lockType === 'permanent'
        ? 'CyberSIO account permanently locked'
        : 'CyberSIO account temporarily locked',
    html: buildAccountLockedEmailHtml({ username, lockType }),
  });

const sendPasswordExpiryReminderEmail = async ({
  to,
  username,
  daysUntilExpiry,
  expiresAt,
}) => {
  const expiryLabel = expiresAt ? new Date(expiresAt).toLocaleDateString() : '';
  return sendAuthEmail({
    to,
    subject: `CyberSIO password expires in ${daysUntilExpiry} day(s)`,
    html: `
      <p>Hello ${username},</p>
      <p>Your CyberSIO password will expire in <strong>${daysUntilExpiry} day(s)</strong>${
        expiryLabel ? ` (on ${expiryLabel})` : ''
      }.</p>
      <p>Please sign in and change your password, or use <strong>Forgot password</strong> on the login page to reset it with a one-time code sent to this email.</p>
      <p>Regards,<br/>CyberSIO Team</p>
    `,
  });
};

module.exports = {
  sendEmailNotification,
  sendSmsNotification,
  createITSMTicket,
  verifyEmailConnection,
  sendLicenseAlertEmail,
  sendPasswordResetOtpEmail,
  sendAccountLockedEmail,
  sendPasswordExpiryReminderEmail,
  notificationEngine,
};
