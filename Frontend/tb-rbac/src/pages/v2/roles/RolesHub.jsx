import React from "react";
import { Outlet } from "react-router-dom";
import SettingsTabs from "../common/SettingsTabs";
import { ROLES_TABS } from "../../../mock/paths.mjs";

export default function RolesHub() {
  return (
    <div className="min-h-full text-slate-700 dark:text-slate-300">
      <SettingsTabs items={ROLES_TABS} />
      <Outlet />
    </div>
  );
}
