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
    const w = windowFromQuery(query);
    return { date_from: w.from, date_to: w.to };
}

module.exports = { windowFromQuery, datesFromQuery };
