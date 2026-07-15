const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const dotenv = require('dotenv');
const fs = require('fs');
const http = require('http');
const https = require('https');

dotenv.config();

const aisocRouter = require('./Routes/aisoc');
const swaggerRouter = require('./Routes/swagger');

const port = process.env.PORT || 9008;
const sslKeyPath = process.env.SSL_KEY_PATH;
const sslCertPath = process.env.SSL_CERT_PATH;
const isHttpsEnabled =
    process.env.HTTPS_ENABLED === 'true' ||
    (Boolean(sslKeyPath && sslCertPath) &&
        fs.existsSync(sslKeyPath) &&
        fs.existsSync(sslCertPath));

const app = express();

app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '50mb' }));

app.use((req, res, next) => {
    req.setTimeout(300000);
    res.setTimeout(300000);
    next();
});

app.use('/ai-soc', aisocRouter);
app.use('/api/docs', swaggerRouter);

app.use((err, req, res, next) => {
    console.error('Global Error Handler:', err);
    res.status(500).json({
        success: false,
        message: 'Internal server error',
        error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
});

if (isHttpsEnabled) {
    const sslOptions = {
        key: fs.readFileSync(sslKeyPath),
        cert: fs.readFileSync(sslCertPath),
        minVersion: 'TLSv1.3',
        maxVersion: 'TLSv1.3'
    };

    https.createServer(sslOptions, app).listen(port, () => {
        console.log(`HTTPS Server running at https://localhost:${port}`);
    });
} else {
    if (sslKeyPath || sslCertPath) {
        console.warn('SSL certs not found; starting HTTP server');
    }
    http.createServer(app).listen(port, () => {
        console.log(`HTTP Server running at http://localhost:${port}`);
    });
}

module.exports = app;
