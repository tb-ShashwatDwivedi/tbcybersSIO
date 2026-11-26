import { getClientIpFromReq, resolveClientIp } from '../lib/client-ip.js';

describe('getClientIpFromReq', () => {
  test('uses first hop from X-Forwarded-For chain', () => {
    const req = {
      headers: { 'x-forwarded-for': '192.168.1.210, 10.0.0.5' },
      ip: '172.18.0.2',
    };
    expect(getClientIpFromReq(req)).toBe('192.168.1.210');
  });

  test('falls back to X-Real-IP when X-Forwarded-For absent', () => {
    const req = {
      headers: { 'x-real-ip': '203.0.113.44' },
      ip: '172.18.0.2',
    };
    expect(getClientIpFromReq(req)).toBe('203.0.113.44');
  });

  test('falls back to req.ip', () => {
    const req = { headers: {}, ip: '::ffff:192.168.1.99' };
    expect(getClientIpFromReq(req)).toBe('192.168.1.99');
  });

  test('strips ::ffff: from forwarded value', () => {
    const req = {
      headers: { 'x-forwarded-for': '::ffff:10.1.2.3' },
      ip: '172.18.0.2',
    };
    expect(getClientIpFromReq(req)).toBe('10.1.2.3');
  });

  test('resolveClientIp prefers middleware req.clientIp', () => {
    const req = {
      clientIp: '192.168.1.210',
      ip: '172.18.0.2',
      headers: {},
    };
    expect(resolveClientIp(req)).toBe('192.168.1.210');
  });
});