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
});
