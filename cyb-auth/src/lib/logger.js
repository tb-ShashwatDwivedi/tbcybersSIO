const fs = require('fs');
const path = require('path');
const winston = require('winston');

const logLevel = process.env.LOG_LEVEL || 'info';
const logFile = process.env.LOG_FILE || 'logs/cyb-auth.log';
const logDir = path.dirname(logFile);

if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

const logger = winston.createLogger({
  level: logLevel,
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'cyb-auth' },
  transports: [
    new winston.transports.File({ filename: logFile }),
    new winston.transports.File({
      filename: path.join(logDir, 'error.log'),
      level: 'error',
    }),
  ],
});

if ((process.env.LOG_TO_CONSOLE || 'true').toLowerCase() === 'true') {
  logger.add(
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(
          ({ level, message, timestamp, ...meta }) =>
            `${timestamp} ${level}: ${message}${
              Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : ''
            }`
        )
      ),
    })
  );
}

module.exports = logger;
