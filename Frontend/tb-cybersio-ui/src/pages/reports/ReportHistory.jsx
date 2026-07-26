import React, { useState } from 'react';
import { Table, ConfirmDialog, useSharedUser } from '@tb/cybersio-platform-shared';
import toast from 'react-hot-toast';
import Header from '../../components/header/Header';
import { reportHistoryHeaderCells } from '../../components/headerCells/ReportsHeaderCells';
import { ADMIN_ROLES } from './helper/reportsConfig';
import { handleHistoryDownload } from './helper/reportDownload';
import { deleteData } from '../../components/api/fetchApi';
import { API } from '../../components/api/main';

export default function ReportHistory() {
  const [refreshTrigger, setRefreshTrigger] = useState(false);
  const [loadingById, setLoadingById] = useState({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingReportId, setPendingReportId] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Same RBAC gate as SIEM: only admin roles see delete.
  const { user_info, userProfile } = useSharedUser();
  const roles = userProfile?.catalog_permissions?.map(
    (itm) => itm?.permission_name?.replace('cyb.', ''),
  );
  const userRoles = isNaN(Number(user_info?.roles?.[0])) ? user_info?.roles : roles;
  const hasPermissions = userRoles?.some((role) => ADMIN_ROLES.includes(role));

  const setRowLoading = (reportId, isLoading) => {
    setLoadingById((prev) => ({ ...prev, [reportId]: isLoading }));
  };

  const handleDownload = async (reportId) => {
    if (!reportId) return;
    setRowLoading(reportId, true);
    try {
      await handleHistoryDownload(API.SIEM_REPORT_HISTORY_ITEM(reportId));
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || 'Download failed');
    } finally {
      setRowLoading(reportId, false);
    }
  };

  const onDeleteClick = (reportId) => {
    setPendingReportId(reportId);
    setConfirmOpen(true);
  };

  const handleDelete = async () => {
    const reportId = pendingReportId;
    if (!reportId) return;

    setDeleteLoading(true);
    setRowLoading(reportId, true);
    try {
      const response = await deleteData(API.SIEM_REPORT_HISTORY_ITEM(reportId));
      toast.success(response?.message || 'Report deleted successfully');
      setRefreshTrigger((prev) => !prev);
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || 'Delete failed');
    } finally {
      setRowLoading(reportId, false);
      setDeleteLoading(false);
      setPendingReportId(null);
      setConfirmOpen(false);
    }
  };

  return (
    <div className="space-y-5">
      <Header
        heading="Report History"
        description="Past tbSIEM downloads and generated report packages."
      />

      <Table
        columns={reportHistoryHeaderCells(
          handleDownload,
          onDeleteClick,
          hasPermissions,
          loadingById,
        )}
        apiEndpoint={API.SIEM_REPORT_HISTORY}
        pagination
        max={10}
        showTotal
        totalLabel="Total Reports"
        refreshTrigger={refreshTrigger}
        showColumnSelector={false}
        emptyMessage="No reports generated yet"
      />

      <ConfirmDialog
        open={confirmOpen}
        title="Delete Report"
        message="Are you sure you want to delete this report?"
        onCancel={() => {
          setPendingReportId(null);
          setConfirmOpen(false);
        }}
        onConfirm={handleDelete}
        buttonText="Delete"
        loading={deleteLoading}
        loadingText="Deleting..."
      />
    </div>
  );
}
