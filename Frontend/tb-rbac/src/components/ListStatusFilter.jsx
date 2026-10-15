import React from "react";
import { FormSelect } from "@tb/cybersio-platform-shared";

const OPTIONS = [
  { value: "all", label: "All status" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

const selectClass =
  "h-10 w-full min-w-[140px] rounded-lg border-slate-300 bg-white text-sm shadow-sm dark:border-slate-700 dark:bg-slate-800/80";

/** Status dropdown for GET list APIs (`?status=active|inactive`). */
export default function ListStatusFilter({ value, onChange, className = selectClass }) {
  return (
    <FormSelect
      value={value}
      onChange={(event) => onChange(event.target.value)}
      options={OPTIONS}
      size="sm"
      className={className}
      aria-label="Filter by status"
    />
  );
}
