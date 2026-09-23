/**
 * Parse DB_HOST / PGHOST for single or multi-node Postgres.
 * Supports: "10.0.0.1", ["10.0.0.1"], ["10.0.0.1","10.0.0.2"]
 */
function parsePgHosts(raw) {
  const value = raw ?? process.env.DB_HOST ?? process.env.PGHOST ?? 'localhost';
  const trimmed = String(value).trim();
  if (!trimmed) return ['localhost'];

  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const hosts = parsed.map((h) => String(h).trim()).filter(Boolean);
        if (hosts.length > 0) return hosts;
      }
    } catch (_) {
      const inner = trimmed.slice(1, -1);
      const hosts = inner
        .split(',')
        .map((h) => h.replace(/['"]/g, '').trim())
        .filter(Boolean);
      if (hosts.length > 0) return hosts;
    }
  }

  return [trimmed];
}

module.exports = { parsePgHosts };
