import { env } from '../../../config/env.js';

export function parseTbpamServiceBaseUrl(raw, fallback = '') {
  let s = String(raw || '').trim();
  if (!s) return fallback;
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    s = s.slice(1, -1).trim();
  }
  if (s.startsWith('[')) {
    try {
      const parsed = JSON.parse(s);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const first = String(parsed[0] || '').trim().replace(/\/+$/, '');
        if (first) return first;
      }
    } catch {
      try {
        const parsed = JSON.parse(s.replace(/'/g, '"'));
        if (Array.isArray(parsed) && parsed.length > 0) {
          const first = String(parsed[0] || '').trim().replace(/\/+$/, '');
          if (first) return first;
        }
      } catch { /* fall through */ }
    }
  }
  if (s.includes(',')) {
    const first = s.split(',')[0].trim().replace(/^["']|["']$/g, '');
    if (first) return first.replace(/\/+$/, '');
  }
  return s.replace(/\/+$/, '');
}

export function resolveTbpamBaseUrl() {
  const explicit = (env.tbpamGatewayBaseUrl || '').trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  return parseTbpamServiceBaseUrl(env.tbpamServiceUrl, '');
}

export function isTbpamPeerConfigured() {
  return Boolean(resolveTbpamBaseUrl());
}

export function envFlag(name, defaultTrue = true) {
  const raw = process.env[name];
  if (raw == null || String(raw).trim() === '') return defaultTrue;
  return String(raw).toLowerCase() !== 'false';
}
