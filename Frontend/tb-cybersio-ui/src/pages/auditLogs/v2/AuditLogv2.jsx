import React, { useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import Header from '../../../components/header/Header';
import { Table, SearchInput, useSharedUser } from '@tb/cybersio-platform-shared';
import { canExportAuditLogs } from '../../../rbac/cybersioActionAccess';
import { API } from '../../../components/api/main';
import { auditLogsV2HeaderCells } from '../../../components/headerCells/AuditLogsV2HeaderCells';
import { handleAuditLogsV2Export } from '../../../components/helpers/handleAuditLogsV2Export';

export default function AuditLogv2() {
  const [searchQuery, setSearchQuery] = useState('');
  const [inputValue, setInputValue] = useState('');
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const { user, user_info } = useSharedUser();
  const sessionUser = user || user_info;
  const showExport = canExportAuditLogs(sessionUser);

  const tenantId =
    sessionUser?.tenant_id ??
    sessionUser?.tenantId ??
    user_info?.tenant_id ??
    user_info?.tenantId;

  const extraParams = useMemo(
    () => (tenantId ? { tenantId: String(tenantId) } : {}),
    [tenantId],
  );

  const handleSearch = (term) => {
    setSearchQuery(term || '');
    setInputValue(term || '');
  };

  const handleRefresh = () => {
    setRefreshTrigger((prev) => prev + 1);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <Header
          heading="CyberSIO Audit Logs"
          description="View and analyze audit logs to monitor user activities, track changes, and ensure compliance with security policies."
        />
        <button
          type="button"
          onClick={handleRefresh}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors shrink-0"
          aria-label="Refresh audit logs"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      </div>
      <div className="max-w-md">
        <SearchInput
          value={inputValue}
          onChange={setInputValue}
          onSearch={handleSearch}
          placeholder="Search audit logs..."
          dynamicButton={false}
          searchHistory="auditLogsV2RecentSearches"
        />
      </div>
      <Table
        apiEndpoint={API.AUDIT_LOGS_V2}
        columns={auditLogsV2HeaderCells()}
        searchQuery={searchQuery}
        refreshTrigger={refreshTrigger}
        extraParams={extraParams}
        pagination
        externalPagination
        max={20}
        showColumnSelector={false}
        showTotal
        totalLabel="Total audit events"
        showExportButton={showExport}
        onExport={(columnKeys, meta) =>
          handleAuditLogsV2Export(searchQuery, columnKeys, {
            tenantId,
            limit: meta?.limit,
          })
        }
        emptyMessage="No audit logs found."
      />
    </div>
  );
}