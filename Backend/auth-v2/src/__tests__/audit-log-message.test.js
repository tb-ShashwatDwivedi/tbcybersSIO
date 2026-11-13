import { formatAuditLogMessage } from '../lib/audit-log-message.js';

describe('formatAuditLogMessage', () => {
  test('formats role permission update', () => {
    const msg = formatAuditLogMessage({
      event_type: 'ROLE_PERMISSION_ASSIGNED',
      actor_display_name: 'Lisa Wang',
      target_role_name: 'AUDITOR',
    });
    expect(msg).toContain('Lisa Wang');
    expect(msg).toContain('AUDITOR');
  });

  test('formats auth failure with reason', () => {
    const msg = formatAuditLogMessage({
      event_type: 'AUTHENTICATION_FAILURE',
      reason: 'Invalid password',
    });
    expect(msg).toContain('Invalid password');
  });

  test('uses actor from context_snapshot when join username missing', () => {
    const msg = formatAuditLogMessage({
      event_type: 'AUTHORIZATION_ALLOWED',
      resource_code: 'audit_log',
      action_code: 'export',
      context_snapshot: { actorUsername: 'exporter1' },
    });
    expect(msg).toContain('exporter1');
    expect(msg).toContain('export');
  });
});
