import { jest } from '@jest/globals';

const insertAuditLog = jest.fn();

jest.unstable_mockModule('../repositories/audit.repository.js', () => ({
  insertAuditLog,
  listAuditLogs: jest.fn(),
}));

const { recordAudit } = await import('../services/audit.service.js');

describe('recordAudit actor context', () => {
  beforeEach(() => {
    insertAuditLog.mockReset();
    insertAuditLog.mockResolvedValue(undefined);
  });

  test('merges actor username into context_snapshot from req.user', async () => {
    const req = {
      user: { id: 'u1', username: 'jdoe', displayName: 'Jane', email: 'j@example.com' },
      ip: '127.0.0.1',
      headers: {},
    };
    await recordAudit(
      {
        tenantId: 't1',
        eventType: 'AUTHORIZATION_ALLOWED',
        actorUserId: 'u1',
        actionCode: 'export',
      },
      req
    );
    expect(insertAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        contextSnapshot: {
          actorUsername: 'jdoe',
          actorDisplayName: 'Jane',
          actorEmail: 'j@example.com',
        },
      })
    );
  });

  test('actor_ip uses X-Forwarded-For client, not gateway req.ip', async () => {
    const req = {
      ip: '172.18.0.5',
      headers: { 'x-forwarded-for': '192.168.1.210, 172.18.0.1' },
    };
    await recordAudit(
      { tenantId: 't1', eventType: 'AUTHENTICATION_SUCCESS', actionCode: 'login' },
      req
    );
    expect(insertAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({ actorIp: '192.168.1.210' })
    );
  });
});
