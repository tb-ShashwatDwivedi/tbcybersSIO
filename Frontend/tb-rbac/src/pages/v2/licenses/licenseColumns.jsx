import { Edit, Eye, Loader2, Power, PowerOff } from "lucide-react";
import {
  formatLicenseStatus,
  canActivateLicense,
  canDeactivateLicense,
} from "./licenseProductFields";

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return new Intl.DateTimeFormat(undefined, {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date);
  } catch {
    return value;
  }
};

const formatLicenseKey = (value = "") => {
  const raw = String(value || "").replace(/[^a-zA-Z0-9]/g, "");
  return raw.match(/.{1,4}/g)?.join("-") || raw || "—";
};

export function licenseColumns({
  onView,
  onEdit,
  onActivate,
  onDeactivate,
  licenseActionLoading,
  readOnly = false,
}) {
  return [
    {
      header: "Product",
      key: "product_name",
      width: 160,
      renderCell: ({ row }) => row?.product_name || "—",
    },
    {
      header: "License key",
      key: "license_key",
      width: 200,
      renderCell: ({ row }) => formatLicenseKey(row?.license_key),
    },
    {
      header: "Status",
      key: "status",
      width: 120,
      renderCell: ({ row }) => formatLicenseStatus(row?.status),
    },
    {
      header: "Valid until",
      key: "end_date",
      width: 160,
      renderCell: ({ row }) => formatDate(row?.end_date),
    },
    {
      header: "Actions",
      key: "actions",
      width: 168,
      renderCell: ({ row }) => {
        const id = row.license_id ?? row.id;
        const busyId = licenseActionLoading?.id;
        const busyAction = licenseActionLoading?.action;
        const rowBusy = busyId != null && String(busyId) === String(id);
        const activateBusy = rowBusy && busyAction === "activate";
        const deactivateBusy = rowBusy && busyAction === "deactivate";
        const anyRowBusy = rowBusy;

        return (
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={anyRowBusy}
              className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
              title="View"
              onClick={() => onView(row)}
            >
              <Eye className="h-4 w-4" />
            </button>
            {!readOnly && onEdit ? (
              <button
                type="button"
                disabled={anyRowBusy}
                className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                title="Edit"
                onClick={() => onEdit(row)}
              >
                <Edit className="h-4 w-4" />
              </button>
            ) : null}
            {!readOnly && onActivate && canActivateLicense(row) && (
              <button
                type="button"
                disabled={activateBusy || anyRowBusy}
                className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-emerald-600 disabled:opacity-50"
                title="Activate"
                onClick={() => onActivate(row)}
              >
                {activateBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Power className="h-4 w-4" />
                )}
              </button>
            )}
            {!readOnly && onDeactivate && canDeactivateLicense(row?.status) && (
              <button
                type="button"
                disabled={deactivateBusy || anyRowBusy}
                className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-amber-600 disabled:opacity-50"
                title="Deactivate"
                onClick={() => onDeactivate(row)}
              >
                {deactivateBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <PowerOff className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
        );
      },
    },
  ];
}
