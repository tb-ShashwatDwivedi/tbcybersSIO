const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const dotenv = require('dotenv');
dotenv.config();

const fs = require('fs');
const http = require('http');
const https = require('https');
const aisoc3Router = require('./Routes/aisoc3');
const { buildHttpsOptions } = require('./Utils/tlsOptions');

const aisocRouter = require('./Routes/aisoc');
const aisoc2Router = require('./Routes/aisoc2');
const swaggerRouter = require('./Routes/swagger');

const { bootEpsPeak } = require('./Service/aisoc2/epsPeak');

const port = process.env.PORT || 9010;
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

// Clickjacking protection
app.use((req, res, next) => {
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
    next();
});

app.use((req, res, next) => {
    req.setTimeout(300000);
    res.setTimeout(300000);
    next();
});

app.use('/ai-soc', aisocRouter);
app.use('/ai-soc/v2', aisoc2Router);
app.use('/ai-soc/v3', aisoc3Router);

app.use('/api/docs', swaggerRouter);

app.use((err, req, res, next) => {
    console.error('Global Error Handler:', err);
    res.status(500).json({
        success: false,
        message: 'Internal server error',
        error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
});

function listen(server, protocol) {
    server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
            console.error(
                `Port ${port} already in use. Stop the other ai-soc instance, or run: npm run dev:clean`
            );
            process.exit(1);
        }
        throw err;
    });
    server.listen(port, () => {
        console.log(`${protocol} Server running at ${protocol.toLowerCase()}://localhost:${port}`);
    });
}

async function start() {
    try {
        await bootEpsPeak();
    } catch (err) {
        console.error('[eps-peak] startup:', err.message);
    }
    if (isHttpsEnabled) {
        listen(https.createServer(buildHttpsOptions(sslKeyPath, sslCertPath), app), 'HTTPS');
    } else {
        if (sslKeyPath || sslCertPath) {
            console.warn('SSL certs not found; starting HTTP server');
        }
        listen(http.createServer(app), 'HTTP');
    }
}

start();

module.exports = app;
