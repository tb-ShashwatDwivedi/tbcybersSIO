const express = require('express');
const router = express.Router();
const { Transform } = require('stream');
const auditLogsService = require('../services/auditlogs');
const { asyncHandler } = require('../middleware/errorHandler');

router.use(express.json({ limit: '10mb' }));

router.post('/', asyncHandler(
    async (req, res) => {
        const allowedFields = [
            'username',
            'product_id',
            'service_name',
            'response_time_ms',
            'metadata',
            'summary'
        ];
        const unexpectedFields = Object.keys(req.body || {}).filter((key) => !allowedFields.includes(key));
        if (unexpectedFields.length > 0) {
            return res.status(400).json({
                error: `only these fields are allowed: ${allowedFields.join(', ')}`
            });
        }

        const {
            username,
            product_id,
            service_name,
            response_time_ms,
            metadata,
            summary
        } = req.body || {};

        const hasResponseTime = response_time_ms !== undefined && response_time_ms !== null && response_time_ms !== '';
        const parsedResponseTime = hasResponseTime ? Number(response_time_ms) : null;

        if (!service_name) {
            return res.status(400).json({
                error: 'service_name is required'
            });
        }

        if (hasResponseTime && (!Number.isFinite(parsedResponseTime) || !Number.isInteger(parsedResponseTime))) {
            return res.status(400).json({
                error: 'response_time_ms must be an integer when provided'
            });
        }

        const insertedLog = await auditLogsService.insertLog({
            userId: null,
            username: username || req.user?.username || null,
            productId: product_id || null,
            serviceName: service_name,
            method: req.method,
            endpoint: req.originalUrl,
            statusCode: 201,
            ipAddress: req.ip || null,
            userAgent: req.headers['user-agent'] || null,
            responseTimeMs: parsedResponseTime,
            metadata: metadata && typeof metadata === 'object' ? metadata : {},
            summary: summary || auditLogsService.buildSummary(req.method, req.originalUrl, 201)
        });

        return res.status(201).json(insertedLog);
    })
);

router.get('/', asyncHandler(
    async (req, res) => {
        const page = parseInt(req.query.page) || 0;
        const limit = parseInt(req.query.limit) || 20;
        const search = req.query.search || '';
        const result = await auditLogsService.getLogs(page, limit, search);
        res.json(result);
    })
);


const IST_DATE_FORMAT = {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
};

function formatCreatedAtIst(createdAt) {
    if (createdAt == null) return '-';
    return new Date(createdAt).toLocaleString('en-IN', IST_DATE_FORMAT) ?? '-';
}

function formatIp(ip) {
    if (ip == null) return '-';
    return ip.replace('::ffff:', '');
}

// CSV header row (display names)
const CSV_HEADERS = ['Timestamp', 'Username', 'Service', 'Device IP', 'Summary'];
// Row keys in same order: created_at -> Timestamp, username -> Username, etc.
const CSV_KEYS = ['created_at', 'username', 'service_name', 'ip_address', 'summary'];

function escapeCsvCell(value) {
    const s = value == null ? '' : String(value);
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
}

function rowToCsvLine(valuesByKey) {
    return CSV_KEYS.map((key) => escapeCsvCell(valuesByKey[key])).join(',') + '\n';
}

router.get('/download', asyncHandler(
    async (req, res) => {
        const search = (req.query.search || '').trim();
        const { stream } = await auditLogsService.downloadLogsStream(search);
        const datePart = new Date().toISOString().slice(0, 10);
        const filename = `audit-logs-${datePart}.csv`;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader("Access-Control-Expose-Headers", "Content-Disposition");
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        let headerSent = false;
        const toCsv = new Transform({
            objectMode: true,
            transform(row, _enc, cb) {
                const out = {
                    created_at: formatCreatedAtIst(row.created_at),
                    username: row.username,
                    service_name: row.service_name,
                    ip_address: formatIp(row.ip_address),
                    summary: row.summary
                };
                if (!headerSent) {
                    headerSent = true;
                    cb(null, CSV_HEADERS.join(',') + '\n' + rowToCsvLine(out));
                } else {
                    cb(null, rowToCsvLine(out));
                }
            },
            flush(cb) {
                if (!headerSent) cb(null, CSV_HEADERS.join(',') + '\n');
                else cb();
            }
        });
        stream.on('error', (err) => {
            if (!res.headersSent) res.status(500).json({ error: err.message });
        });
        stream.pipe(toCsv).pipe(res);
    })
);

module.exports = router;