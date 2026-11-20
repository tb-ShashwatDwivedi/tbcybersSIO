import React from 'react';
import { useSharedUser } from '@tb/cybersio-platform-shared';
import { usesV2CybersioRbac } from '../../rbac/cybersioActionAccess';
import AuditLogsLegacy from './AuditLogsLegacy';
import AuditLogv2 from './v2/AuditLogv2';

export default function AuditLogs() {
  const { user, user_info } = useSharedUser();
  const sessionUser = user || user_info;

  if (usesV2CybersioRbac(sessionUser)) {
    return <AuditLogv2 />;
  }

  return <AuditLogsLegacy />;
}