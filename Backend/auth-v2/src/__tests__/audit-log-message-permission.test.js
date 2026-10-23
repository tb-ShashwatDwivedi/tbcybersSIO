import { formatAuditLogMessage } from '../lib/audit-log-message.js';

describe('formatAuditLogMessage permission events', () => {
  test('PERMISSION_CREATED uses reason', () => {
    const msg = formatAuditLogMessage({
      event_type: 'PERMISSION_CREATED',
      actor_display_name: 'Ada',
      reason: 'Permission cybersio.foo.read created',
    });
    expect(msg).toBe('Permission cybersio.foo.read created');
  });
});
