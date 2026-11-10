/** Comma-separated allowlist. A lone * is dropped so credentials are never paired with every origin. */
export function parseCorsOrigins(raw, fallback = 'http://localhost:5173') {
  const parse = (value) =>
    String(value || '')
      .split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin && origin !== '*');
  const parsed = parse(raw);
  if (parsed.length) return parsed;
  return parse(fallback);
}
