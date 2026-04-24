const { query } = require('../database/db');
const { buildSummary } = require('../services/auditlogs');

const auditMiddleware = ({
    productId = null,
    serviceName = null,
} = {}) => {
    console.log("auditMiddleware:::::::tt",productId, serviceName);
    return (req, res, next) => {
       

        const start = Date.now();

        res.on("finish", async () => {
            try {
                // if (req.method === "GET" || req.originalUrl === 'api/auth/refresh-token') return;

                // Skip refresh-token endpoint from audit logs

                // console.log("req.path:::::::",req.path);
                
                if (req.path === "/api/auth/refresh-token") {
                    return;
                }
                if (req.path === "/tbsiem/download/csv/history") {
                    return;
                }

                const isGet = req.method === "GET";
                const pathStr = (req.originalUrl || req.path || "").toLowerCase();
                const isDownloadGet = isGet && pathStr.includes("download");

                // For GET, only log download-style endpoints
                if (isGet && !isDownloadGet) {
                    return;
                }

                const responseTime = Date.now() - start;
                const username =
                    req.user?.username ||
                    req.body?.username ||
                    req.body?.email ||
                    null;

                const userId =
                    req.user?.userId || null;

                const summary = buildSummary(req.method, req.originalUrl, res.statusCode);
                await query(
                    `
                    INSERT INTO cybersio_audit_logs
                    (user_id, username, product_id, service_name,
                     method, endpoint, status_code,
                     ip_address, user_agent, response_time_ms, metadata, summary)
                    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
                    `,
                    [
                        userId,
                        username,
                        productId,
                        serviceName,
                        req.method,
                        req.originalUrl,
                        res.statusCode,
                        req.ip,
                        req.headers["user-agent"],
                        responseTime,
                        {
                            query: req.query,
                            params: req.params
                        },
                        summary
                    ],
                    { isWrite: true }
                );

            } catch (err) {
                console.error("Audit log error:", err);
            }
        });

        next();
    };
};

module.exports = { auditMiddleware };