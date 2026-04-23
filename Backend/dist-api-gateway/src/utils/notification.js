const axios = require('axios');
const nodemailer = require('nodemailer');
const dotenv = require('dotenv');
const https = require('https');
const crypto = require('crypto');
dotenv.config();


// // Email transporter configuration
// const transporter = nodemailer.createTransport({
//     host: 'smtp.office365.com',
//     port: process.env.SERVICE_PORT,
//     secure: false,
//     auth: {
//         user: process.env.EMAIL_USER,
//         pass: process.env.PASS
//     }
// });

/**
 * Nodemailer transporter using SMTP URL
 */
const transporter_with_credentials = nodemailer.createTransport({
    host: process.env.SMTP_SERVICE,
    port: process.env.SMTP_SERVICE_PORT,
    secure: false,
    auth: {
        user: process.env.SMTP_ALERT_SENDER_EMAIL,
        pass: process.env.SMTP_PASSWORD
    }
}, {
    tls: { rejectUnauthorized: false },
    logger: true,
});

const transporter_without_credentials = nodemailer.createTransport({
    host: process.env.SMTP_SERVICE,
    port: process.env.SMTP_SERVICE_PORT,
    secure: false,
    tls: {
        rejectUnauthorized: false
    }
});

let transporter;
if(process.env.SMTP_LOCAL_SERVER === 'true'){
    transporter = transporter_without_credentials;
}else{
    transporter = transporter_with_credentials;
}

// Verify email connection
const verifyEmailConnection = async () => {
    try {
        const success = await new Promise((resolve, reject) => {
            transporter.verify((error, success) => {
                if (error) {
                    reject(new Error(`Email verification failed: ${error.message}`));
                }
                resolve(success);
            });
        });

        console.log("Email server verification successful");
        return success;
    } catch (error) {
        console.error("Email verification error:", error);
        return false;
    }
};

/**
 * Send email notification
 * @param {Object} emailContent - Email content with to, subject, and html properties
 * * @param {string} source - Source of the notification (e.g., 'UEBA', 'SIEM')
 * @returns {Promise<Object>} - Email sending result
 */
const sendEmailNotification = async (emailContent, source = 'SYSTEM') => {
    console.log("-----------------INSIDE SEND EMAIL NOTIFICATION-----------------")
    try {
        // Check if email notifications are enabled for this source
        let emailEnabled = false; // Default to enabled for backward compatibility

        switch (source) {
            case 'UEBA':
                emailEnabled = process.env.EMAIL_UEBA_ENABLED === 'true';
                break;
            case 'SIEM':
                emailEnabled = process.env.EMAIL_SIEM_ENABLED === 'true';
                break;
            default:
                // For any other source, don't send any email unless explicitly enabled
                emailEnabled = false;
        }

        // Early return if ticket integration is disabled for this source
        if (!emailEnabled) {
            console.log(`email is disabled for ${source} via environment configuration`);
            return { success: false, reason: 'disabled' };
        }

        // Verify email connection first
        if(process.env.SMTP_LOCAL_SERVER === 'false'){
            console.log("-----------------VERIFYING EMAIL CONNECTION-----------------")
            await verifyEmailConnection();
        }

        if (!emailContent || !emailContent.to || !emailContent.subject || !emailContent.html) {
            throw new Error('Invalid email content provided');
        }

        // send email to multiple recipients
        console.log("-----------------TRY TO SEND EMAIL NOTIFICATION-----------------")
        const emailResult = await transporter.sendMail({
            from: `${process.env.SMTP_SENDER_NAME} <${process.env.SMTP_ALERT_SENDER_EMAIL}>`,
            to: emailContent.to,
            subject: emailContent.subject,
            html: emailContent.html,
        });
        console.log("-----------------EMAIL NOTIFICATION SENT SUCCESSFULLY-----------------")
        console.log("Email notification sent successfully");
        return { success: true, messageId: emailResult.messageId };
    } catch (error) {
        console.log("-----------------ERROR SENDING EMAIL NOTIFICATION-----------------")
        console.error("Error sending email notification:", error);
        return { success: false, error: error.message };
    }
};

/**
 * Create ITSM ticket
 * @param {Object} data - Data for ticket creation
 * @param {string} source - Source of the ticket (e.g., 'UEBA', 'SIEM')
 * @returns {Promise<Object>} - Ticket creation result
 */


const createITSMTicket = async (data, source = 'SYSTEM') => {
 
    // Check the appropriate integration flag based on source
      let integrationEnabled = false;
  
      switch (source) {
          case 'UEBA':
              integrationEnabled = process.env.TBITSM_UEBA_INTEGRATION === 'true';
              break;
          case 'SIEM':
              integrationEnabled = process.env.TBITSM_SIEM_INTEGRATION === 'true';
              break;
          default:
              // For any other source, don't create tickets unless explicitly enabled
              integrationEnabled = false;
      }
  
      // Early return if ticket integration is disabled for this source
      if (!integrationEnabled) {
          console.log(`ITSM ticket creation is disabled for ${source} via environment configuration`);
          return { success: false, reason: 'disabled' };
      }
  
      if (!data) {
          throw new Error('Invalid data provided for ITSM ticket creation');
      }
  
      try {
          // Prepare ticket data based on source
          let description = '';
          let title = '';
          let priority = 'Medium'; // Default priority
  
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
  
              case 'SIEM':
                  // Determine priority based on rule level
                  const ruleLevel = parseInt(data.rule_level) || 0;
                  if (ruleLevel >= 14) {
                      priority = 'Critical';
                      title = `Critical Security Alert - Rule Level ${ruleLevel}`;
                  } else if (ruleLevel >= 10) {
                      priority = 'High';
                      title = `High Priority Security Alert - Rule Level ${ruleLevel}`;
                  } else if (ruleLevel >= 6) {
                      priority = 'Medium';
                      title = `Security Alert - Rule Level ${ruleLevel}`;
                  } else {
                      priority = 'Low';
                      title = `Security Event - Rule Level ${ruleLevel}`;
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
  
              default:
                  title = 'System Generated Alert';
                  description = `System Alert: ${JSON.stringify(data, null, 2)}`;
                  priority = 'Medium';
          }
  
          // Validate required environment variables
          const requiredEnvVars = [
              'TBITSM_USERNAME',
              'TBITSM_PASSWORD',
              'ITSM_BASE_URL',
              'ITSM_VERSION'
          ];
  
          const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);
          if (missingVars.length > 0) {
              throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
          }
  
          // Generate unique Alarm_ID using timestamp, source, and random string
          const timestamp = Date.now();
          const randomString = crypto.randomBytes(4).toString('hex');
          const alarmId = `${source}_${timestamp}_${randomString}`;
  
          // Build functionalcis_list from environment variable
          // Format: "SELECT FunctionalCI WHERE name='<CI_NAME>'"
          const functionalciId = process.env.TBITSM_FUNCTIONALCI_ID || '';
          let functionalcisList = [];
          
          if (functionalciId) {
              // If it already contains SELECT, use as-is, otherwise format it
              if (functionalciId.toUpperCase().includes('SELECT')) {
                  functionalcisList = [{ functionalci_id: functionalciId }];
              } else {
                  functionalcisList = [{ 
                      functionalci_id: `SELECT FunctionalCI WHERE name='${functionalciId}'` 
                  }];
              }
          }
  
          // Prepare ticket data in new format
          const ticketData = {
              operation: "core/create",
              comment: "Automatically Created Incident",
              class: "Incident",
              output_fields: "*",
              fields: {
                  origin: "system_generated",
                  org_id: process.env.TBITSM_ORG_ID,
                  caller_id: process.env.TBITSM_CALLER_ID || '0',
                  title: title,
                  description: description,
                  Alarm_ID: alarmId,
                  functionalcis_list: functionalcisList
              }
          };
  
          const auth = Buffer.from(`${process.env.TBITSM_USERNAME}:${process.env.TBITSM_PASSWORD}`).toString('base64');
  
          // Create HTTPS agent to allow self-signed certificates
          const httpsAgent = new https.Agent({
              rejectUnauthorized: false
          });
  
          // Send JSON data directly (not form-urlencoded)
          const response = await axios({
              method: 'post',
              url: `${process.env.ITSM_BASE_URL}/tbitsm/webservices/rest.php`,
              params: {
                  version: `${process.env.ITSM_VERSION || '1.0'}`,
                  json_data: JSON.stringify(ticketData)
              },
              headers: {
                  'Authorization': `Basic ${auth}`,
                  'Content-Type': 'application/json'
              },
              httpsAgent: httpsAgent
          });
  
          if (!response.data) {
              throw new Error('Empty response from ITSM service');
          }
  
          console.log(`ITSM Ticket created successfully for ${source}`);
          console.log(`Response from ITSM service: ${JSON.stringify(response?.data)}`);
  
          // Return ticket reference if available
        //   if (response.data) {
        //       console.log(`Response from ITSM service: ${JSON.stringify(response.data)}`);
        //       const ticketRef = Object.values(response.data.objects)[0]?.fields?.ref;
        //       return {
        //           success: true,
        //           ticketRef: ticketRef,
        //           response: response.data
        //       };
        //   }
  
          return { success: true, response: response.data };
      } catch (error) {
          console.log(`Error creating ITSM ticket for ${source}:`, error.message);
          return { success: false, error: error.message };
      }
  };

//   const sendLicenseAlertEmail = async ({ 
//     customerName = "Customer", 
//     daysLeft = 0, 
//     type 
// }) => {
//   console.log("sendLicenseAlertEmail:::::::::", customerName, daysLeft, type);
//     try {

//         const toEmail = process.env.LICENSE_EMAIL;
//         let subject = "";
//         let html = "";

//         // ==============================
//         // DAILY GRACE REMINDER
//         // ==============================
//         if (type == "grace") {

//             subject = `Action Required: CyberSIO License Expiring in ${daysLeft} Day(s)`;

//             html = `
//                 <p>Dear ${customerName},</p>

//                 <p>Your <strong>CyberSIO</strong> license has exceeded the permitted usage limit.</p>

//                 <p>
//                     The platform is currently in <strong>restricted mode</strong>.
//                     Backend services are running, but <strong>UI access is disabled</strong>.
//                 </p>

//                 <p>
//                     Please upgrade your license within 
//                     <strong>${daysLeft} day(s)</strong> to restore full platform access.
//                 </p>

//                 <p style="color:red;">
//                     Failure to upgrade within the grace period will result in complete service shutdown.
//                 </p>

//                 <br/>
//                 <p>Regards,<br/>CyberSIO Team</p>
//             `;
//         }

//         // ==============================
//         // FINAL SHUTDOWN EMAIL
//         // ==============================
//         else if (type == "final") {

//             subject = `CyberSIO Services Stopped – License Upgrade Required`;

//             html = `
//                 <p>Dear ${customerName},</p>

//                 <p>
//                     As the license was not upgraded within the 
//                     <strong>7-day grace period</strong>, 
//                     CyberSIO backend and platform services have been stopped.
//                 </p>

//                 <p>
//                     To resume services, please upgrade your license immediately.
//                 </p>

//                 <p>
//                     For assistance, contact CyberSIO support or sales team.
//                 </p>

//                 <br/>
//                 <p>Regards,<br/>CyberSIO Team</p>
//             `;
//         }

//         // else {
//         //     throw new Error(`Invalid license email type: ${type}`);
//         // }

//         if (process.env.SMTP_LOCAL_SERVER === 'false') {
//             await verifyEmailConnection();
//         }

//         const result = await transporter.sendMail({
//             from: `${process.env.SMTP_SENDER_NAME} <${process.env.SMTP_ALERT_SENDER_EMAIL}>`,
//             to: toEmail,
//             subject,
//             html
//         });

//         console.log(`✅ License email sent to ADMIN (${toEmail}) | Type: ${type}`);
//         return { success: true, messageId: result.messageId };

//     } catch (error) {
//         console.error("❌ License email failed:", error.message);
//         return { success: false, error: error.message };
//     }
// };

const sendLicenseAlertEmail = async ({
    customerName = "Customer",
    daysLeft = 0,
    type
  }) => {
  
    console.log("📧 License Email Triggered:", customerName, daysLeft, type);
  
    try {
  
      const toEmail = process.env.LICENSE_EMAIL;
  
      if (!toEmail) {
        throw new Error("LICENSE_EMAIL is not configured in .env");
      }
  
      let subject = "";
      let html = "";
  
      // =====================================================
      // 1️⃣ 7 DAYS BEFORE EXPIRY (WARNING)
      // =====================================================
      if (type === "warning") {
  
        subject = `Reminder: CyberSIO License Expiring in ${daysLeft} Day(s)`;
  
        html = `
          <p>Dear ${customerName},</p>
  
          <p>Your <strong>CyberSIO</strong> license will expire in 
          <strong>${daysLeft} day(s)</strong>.</p>
  
          <p>Please renew your license before expiry to avoid service disruption.</p>
  
          <br/>
          <p>Regards,<br/>CyberSIO Team</p>
        `;
      }
  
      // =====================================================
      // 2️⃣ GRACE PERIOD EMAIL (After Expiry)
      // =====================================================
      else if (type === "grace") {
  
        subject = `Action Required: CyberSIO License in Grace Period (${daysLeft} Day(s) Remaining)`;
  
        html = `
          <p>Dear ${customerName},</p>
  
          <p>Your <strong>CyberSIO</strong> license has expired.</p>
  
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
      }
  
      // =====================================================
      // 3️⃣ FINAL SHUTDOWN EMAIL
      // =====================================================
      else if (type === "final") {
  
        subject = `CyberSIO Services Stopped – License Upgrade Required`;
  
        html = `
          <p>Dear ${customerName},</p>
  
          <p>
            As the license was not upgraded within the 
            <strong>7-day grace period</strong>, 
            CyberSIO backend and platform services have been stopped.
          </p>
  
          <p>
            To resume services, please upgrade your license immediately.
          </p>
  
          <p>
            For assistance, contact CyberSIO support or sales team.
          </p>
  
          <br/>
          <p>Regards,<br/>CyberSIO Team</p>
        `;
      }
  
      // =====================================================
      // INVALID TYPE SAFETY
      // =====================================================
      else {
        throw new Error(`Invalid license email type: ${type}`);
      }
  
      // =====================================================
      // SMTP Verification (Optional)
      // =====================================================
      if (process.env.SMTP_LOCAL_SERVER === 'false') {
        await verifyEmailConnection();
      }
  
      const result = await transporter.sendMail({
        from: `${process.env.SMTP_SENDER_NAME} <${process.env.SMTP_ALERT_SENDER_EMAIL}>`,
        to: toEmail,
        subject,
        html
      });
  
      console.log(`✅ License email sent to ${toEmail} | Type: ${type}`);
  
      return { success: true, messageId: result.messageId };
  
    } catch (error) {
  
      console.error("❌ License email failed:", error.message);
  
      return { success: false, error: error.message };
    }
  };


module.exports = {
    sendEmailNotification,
    createITSMTicket,
    verifyEmailConnection,
    sendLicenseAlertEmail
};