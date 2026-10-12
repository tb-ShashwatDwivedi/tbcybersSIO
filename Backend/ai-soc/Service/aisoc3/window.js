const { resolveTimeWindow } = require('../aisoc2/modules');

function windowFromQuery(query = {}) {
    return resolveTimeWindow({
        timeRange: query.timeRange || query.range,
        date_from: query.date_from || query.from,
        date_to: query.date_to || query.to
    });
}

/** Default window: last 24h when dates omitted; override with `timeRange` (24h|7d|30d). */
function datesFromQuery(query = {}) {
    const recentM = Number(query.recentMinutes);
    if (Number.isFinite(recentM) && recentM > 0) {
        const clamped = Math.min(Math.max(1, Math.floor(recentM)), 1440);
        const to = new Date();
        const from = new Date(to.getTime() - clamped * 60 * 1000);
        return { date_from: from.toISOString(), date_to: to.toISOString() };
    }
    const w = windowFromQuery(query);
    return { date_from: w.from, date_to: w.to };
}

module.exports = { windowFromQuery, datesFromQuery };
