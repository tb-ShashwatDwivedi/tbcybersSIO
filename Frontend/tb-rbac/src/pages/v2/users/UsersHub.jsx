import React from "react";
import { Outlet } from "react-router-dom";
import SettingsTabs from "../common/SettingsTabs";
import { USERS_TABS } from "../../../mock/paths.mjs";

export default function UsersHub() {
  return (
    <div className="min-h-full text-slate-700 dark:text-slate-300">
      <SettingsTabs items={USERS_TABS} />
      <Outlet />
    </div>
  );
}
