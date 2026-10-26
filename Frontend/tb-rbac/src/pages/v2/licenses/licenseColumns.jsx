import { Edit, Eye, Power, PowerOff } from "lucide-react";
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

export function licenseColumns({ onView, onEdit, onActivate, onDeactivate }) {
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
      width: 140,
      renderCell: ({ row }) => {
        const id = row.license_id ?? row.id;
        return (
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              title="View"
              onClick={() => onView(row)}
            >
              <Eye className="h-4 w-4" />
            </button>
            <button
              type="button"
              className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Edit"
              onClick={() => onEdit(row)}
            >
              <Edit className="h-4 w-4" />
            </button>
            {canActivateLicense(row?.status) && (
              <button
                type="button"
                className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-emerald-600"
                title="Activate"
                onClick={() => onActivate(row)}
              >
                <Power className="h-4 w-4" />
              </button>
            )}
            {canDeactivateLicense(row?.status) && (
              <button
                type="button"
                className="p-1.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-amber-600"
                title="Deactivate"
                onClick={() => onDeactivate(row)}
              >
                <PowerOff className="h-4 w-4" />
              </button>
            )}
          </div>
        );
      },
    },
  ];
}
