import React, { useState } from 'react';
import { Table, Modal, ConfirmDialog, useSharedUser } from '@tb/cybersio-platform-shared';
import toast from 'react-hot-toast';
import Header from '../../components/header/Header';
import ConfigureReportModal from './components/ConfigureReportModal';
import { scheduledReportsHeaderCells } from '../../components/headerCells/ReportsHeaderCells';
import { allColumns } from './helper/allAvailableColumns';
import {
  SIEM_REPORT_CONFIG,
  FREQUENCY_OPTIONS,
  MAX_SCHEDULE_RECIPIENT_EMAILS,
  ADMIN_ROLES,
  buildCronExpression,
  mapRelativeToTimeRangeType,
} from './helper/reportsConfig';
import {
  scheduleFormFromCronExpression,
  getAgentIdFromScheduleRow,
  getExecutionTimeFromCron,
} from './helper/scheduleHelpers';
import {
  createDefaultGroupBy,
  hydrateGroupByFromRow,
  groupByToPayload,
} from './helper/groupBy';
import { patchData, deleteData, putData } from '../../components/api/fetchApi';
import { API } from '../../components/api/main';

const sectionForRow = (row) => {
  const entry = Object.values(SIEM_REPORT_CONFIG).find((c) => c.service === row?.service);
  return {
    id: row?.service,
    name: entry?.name || row?.report_name || row?.service || 'Report',
    type: 'event',
  };
};

export default function ScheduledReports() {
  const [refreshTrigger, setRefreshTrigger] = useState(false);
  const [editRow, setEditRow] = useState(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [toggleLoadingId, setToggleLoadingId] = useState(null);
  const [editScheduleSubmitting, setEditScheduleSubmitting] = useState(false);

  const [editReportFilters, setEditReportFilters] = useState({
    startDate: '',
    endDate: '',
    format: 'csv',
    selectedColumns: [],
    searchQuery: '',
    agentId: '',
    filters: [],
    timeRangeType: 'last_24_hours',
    groupBy: createDefaultGroupBy(),
  });
  const [editAgentIdInput, setEditAgentIdInput] = useState('');
  const [editIsSchedule, setEditIsSchedule] = useState(false);
  const [editScheduleForm, setEditScheduleForm] = useState({
    frequency: 'daily',
    executionTime: '',
    customCron: '',
    timezone: 'Asia/Kolkata',
    recipients: [],
    username: '',
  });

  // Same RBAC gate as SIEM: only admin roles see pause/edit/delete actions.
  const { user_info, userProfile } = useSharedUser();
  const roles = userProfile?.catalog_permissions?.map(
    (itm) => itm?.permission_name?.replace('cyb.', ''),
  );
  const userRoles = isNaN(Number(user_info?.roles?.[0])) ? user_info?.roles : roles;
  const hasPermissions = userRoles?.some((role) => ADMIN_ROLES.includes(role));

  const handleToggleStatus = async (row) => {
    const id = row?.id;
    if (!id) return;

    const status = String(row?.status || '').toLowerCase();
    const isActive = status === 'active';

    setToggleLoadingId(id);
    try {
      const url = isActive
        ? API.SIEM_PAUSE_SCHEDULE_REPORT(id)
        : API.SIEM_RESUME_SCHEDULE_REPORT(id);
      await patchData(url);
      toast.success(isActive ? 'Schedule paused' : 'Schedule resumed');
      setRefreshTrigger((prev) => !prev);
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || 'Failed to update schedule');
    } finally {
      setToggleLoadingId(null);
    }
  };

  const onDeleteClick = (row) => {
    setPendingDelete(row);
    setConfirmOpen(true);
  };

  const handleDelete = async () => {
    const id = pendingDelete?.id;
    if (!id) return;

    setDeleteLoading(true);
    try {
      await deleteData(API.SIEM_DELETE_SCHEDULE_REPORT(id));
      toast.success('Schedule deleted');
      setRefreshTrigger((prev) => !prev);
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || 'Failed to delete schedule');
    } finally {
      setDeleteLoading(false);
      setConfirmOpen(false);
      setPendingDelete(null);
    }
  };

  const handleEdit = (row) => {
    const agentStr = getAgentIdFromScheduleRow(row);
    const cronExpr = row?.cron_expression ?? row?.cronExpression;
    const cronDerived = scheduleFormFromCronExpression(cronExpr);

    setEditReportFilters({
      startDate: row?.start_date || '',
      endDate: row?.end_date || '',
      format: row?.format || 'csv',
      selectedColumns: row?.columns || [],
      searchQuery: row?.search || '',
      agentId: agentStr,
      filters: Array.isArray(row?.filters) ? row.filters : [],
      timeRangeType: row?.time_range_type || 'last_24_hours',
      groupBy: hydrateGroupByFromRow(row),
    });
    setEditAgentIdInput(agentStr);
    setEditIsSchedule(true);
    setEditScheduleForm({
      frequency: cronDerived.frequency,
      executionTime: cronDerived.executionTime,
      customCron: cronDerived.customCron,
      timezone: row?.timezone || 'Asia/Kolkata',
      recipients: Array.isArray(row?.recipients) ? row.recipients : [],
      username: row?.created_by || '',
    });

    setEditRow(row);
    setIsEditOpen(true);
  };

  const updateEditScheduleField = (field, value) => {
    setEditScheduleForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleEditStartDateChange = (value) => {
    setEditReportFilters((prev) => ({ ...prev, startDate: value }));
  };

  const handleEditEndDateChange = (value) => {
    setEditReportFilters((prev) => ({ ...prev, endDate: value }));
  };

  const handleEditRelativeTimeChange = (relativeValue) => {
    setEditReportFilters((prev) => ({
      ...prev,
      timeRangeType: mapRelativeToTimeRangeType(relativeValue),
    }));
  };

  const handleEditTimeModeChange = (mode) => {
    if (mode === 'absolute') {
      setEditReportFilters((prev) => ({ ...prev, timeRangeType: 'custom_range' }));
    }
  };

  const handleEditAgentIdChange = (value) => {
    setEditAgentIdInput(value);
    const agentIdColumn = 'agent.id';

    if (value != null && String(value).trim() !== '') {
      const trimmed = String(value).trim();
      const formattedQuery = `agent.id = "${trimmed}"`;
      setEditReportFilters((prev) => {
        const selectedColumns = prev.selectedColumns.includes(agentIdColumn)
          ? prev.selectedColumns
          : [...prev.selectedColumns, agentIdColumn];
        return {
          ...prev,
          agentId: trimmed,
          searchQuery: formattedQuery,
          selectedColumns,
        };
      });
    } else {
      setEditReportFilters((prev) => {
        const selectedColumns = prev.selectedColumns.filter((col) => col !== agentIdColumn);
        return {
          ...prev,
          agentId: '',
          searchQuery: '',
          selectedColumns,
        };
      });
    }
  };

  const handleEditColumnToggle = (columnKey) => {
    setEditReportFilters((prev) => {
      const selectedColumns = prev.selectedColumns.includes(columnKey)
        ? prev.selectedColumns.filter((col) => col !== columnKey)
        : [...prev.selectedColumns, columnKey];
      return {
        ...prev,
        selectedColumns,
      };
    });
  };

  const handleEditSelectAllColumns = (newSelected) => {
    setEditReportFilters((prev) => ({
      ...prev,
      selectedColumns: newSelected,
    }));
  };

  const handleEditFiltersChange = (newFilters) => {
    setEditReportFilters((prev) => ({ ...prev, filters: newFilters }));
  };

  const handleEditRecipientChange = (index, value) => {
    setEditScheduleForm((prev) => {
      const next = [...(prev.recipients || [])];
      next[index] = value;
      return { ...prev, recipients: next };
    });
  };

  const addEditRecipient = () => {
    setEditScheduleForm((prev) => {
      const current = prev.recipients || [];
      if (current.length >= MAX_SCHEDULE_RECIPIENT_EMAILS) {
        toast.error(`A maximum of ${MAX_SCHEDULE_RECIPIENT_EMAILS} recipient emails is allowed`);
        return prev;
      }
      return { ...prev, recipients: [...current, ''] };
    });
  };

  const removeEditRecipient = (index) => {
    setEditScheduleForm((prev) => ({
      ...prev,
      recipients: (prev.recipients || []).filter((_, i) => i !== index),
    }));
  };

  const handleEditScheduleSubmit = async () => {
    if (!editRow) return;
    const id = editRow.id;
    if (!id) return;

    if (!editReportFilters.startDate || !editReportFilters.endDate) {
      toast.error('Please select start and end dates before saving');
      return;
    }

    if (!editReportFilters.selectedColumns || editReportFilters.selectedColumns.length === 0) {
      toast.error('Please select at least one column before saving');
      return;
    }

    const emails = (editScheduleForm.recipients || []).map((e) => e.trim()).filter(Boolean);
    if (emails.length === 0) {
      toast.error('Please add at least one recipient email');
      return;
    }

    if (emails.length > MAX_SCHEDULE_RECIPIENT_EMAILS) {
      toast.error(`A maximum of ${MAX_SCHEDULE_RECIPIENT_EMAILS} recipient emails is allowed`);
      return;
    }

    const normalizedEmails = emails.map((e) => e.toLowerCase());
    if (new Set(normalizedEmails).size !== normalizedEmails.length) {
      toast.error('Duplicate recipient email is not allowed.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const invalid = emails.find((e) => !emailRegex.test(e));
    if (invalid) {
      toast.error('Please enter valid email address(es)');
      return;
    }

    if (editScheduleForm.frequency === 'custom' && !editScheduleForm.customCron.trim()) {
      toast.error('Please enter a cron expression');
      return;
    }

    const executionTimeForSubmit =
      (editScheduleForm.executionTime || '').trim()
      || getExecutionTimeFromCron(editRow?.cron_expression ?? editRow?.cronExpression)
      || '00:00';
    const cronExpression = buildCronExpression(
      editScheduleForm.frequency,
      executionTimeForSubmit,
      editScheduleForm.customCron,
    );

    const groupByValue = groupByToPayload(editReportFilters.groupBy).groupBy;

    const payload = {
      service: editRow.service,
      columns: editReportFilters.selectedColumns,
      filters: (editReportFilters.filters || []).map(({ locked, ...rest }) => rest),
      search: editReportFilters.searchQuery || '',
      agentId: editReportFilters.agentId || null,
      format: editReportFilters.format || editRow.format || 'csv',
      cronExpression,
      timezone: editScheduleForm.timezone,
      timeRangeType: editReportFilters.timeRangeType || editRow.time_range_type,
      recipients: emails,
      groupBy: groupByValue,
      username: editRow.created_by || '',
    };

    setEditScheduleSubmitting(true);
    try {
      await putData(API.SIEM_PUT_SCHEDULE_REPORT(id), payload, {
        'Content-Type': 'application/json',
      });
      toast.success('Schedule updated successfully');
      setIsEditOpen(false);
      setRefreshTrigger((prev) => !prev);
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || 'Failed to update schedule');
    } finally {
      setEditScheduleSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <Header
        heading="Scheduled Reports"
        description="Manage recurring tbSIEM report jobs for your organization."
      />

      <Table
        columns={scheduledReportsHeaderCells(
          handleToggleStatus,
          onDeleteClick,
          handleEdit,
          hasPermissions,
          toggleLoadingId,
        )}
        apiEndpoint={API.SIEM_GET_SCHEDULE_REPORTS}
        pagination
        max={20}
        showTotal
        totalLabel="Total Scheduled Reports"
        refreshTrigger={refreshTrigger}
        showColumnSelector={false}
        emptyMessage="No scheduled reports."
      />

      {isEditOpen && (
        <Modal
          isOpen={isEditOpen}
          onClose={() => setIsEditOpen(false)}
          title="Edit Scheduled Report"
          size="lg"
        >
          <ConfigureReportModal
            filters={{
              reportFilters: editReportFilters,
              setReportFilters: setEditReportFilters,
              agentIdInput: editAgentIdInput,
              allColumns,
            }}
            schedule={{
              isSchedule: editIsSchedule,
              setIsSchedule: setEditIsSchedule,
              scheduleForm: editScheduleForm,
              updateScheduleField: updateEditScheduleField,
              FREQUENCY_OPTIONS,
              isScheduling: editScheduleSubmitting,
            }}
            handlers={{
              handleStartDateChange: handleEditStartDateChange,
              handleEndDateChange: handleEditEndDateChange,
              handleRelativeTimeChange: handleEditRelativeTimeChange,
              handleTimeModeChange: handleEditTimeModeChange,
              handleAgentIdChange: handleEditAgentIdChange,
              handleColumnToggle: handleEditColumnToggle,
              handleSelectAllColumns: handleEditSelectAllColumns,
              handleFiltersChange: handleEditFiltersChange,
              removeRecipient: removeEditRecipient,
              handleRecipientChange: handleEditRecipientChange,
              addRecipient: addEditRecipient,
              handleSubmitReport: () => {},
              handleScheduleSubmit: handleEditScheduleSubmit,
              setIsPopupOpen: setIsEditOpen,
            }}
            generatingStates={{}}
            selectedSection={sectionForRow(editRow)}
            isEdit
          />
        </Modal>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Delete Scheduled Report"
        message="Are you sure you want to delete this scheduled report?"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleDelete}
        buttonText="Delete"
        loading={deleteLoading}
        loadingText="Deleting..."
      />
    </div>
  );
}
