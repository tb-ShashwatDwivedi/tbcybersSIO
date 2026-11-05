import React from "react";
import { FormSelect } from "@tb/cybersio-platform-shared";

const OPTIONS = [
  { value: "all", label: "All permissions" },
  { value: "active", label: "Enabled only" },
  { value: "inactive", label: "Disabled only" },
];

const selectClass =
  "h-10 w-full min-w-[160px] rounded-lg border-slate-300 bg-white text-sm shadow-sm dark:border-slate-700 dark:bg-slate-800/80";

export default function PermissionStatusFilter({ value, onChange, className = selectClass }) {
  return (
    <FormSelect
      value={value}
      onChange={(event) => onChange(event.target.value)}
      options={OPTIONS}
      size="sm"
      className={className}
      aria-label="Filter by enabled status"
    />
  );
}
