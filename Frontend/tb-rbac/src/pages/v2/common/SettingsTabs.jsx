import React from "react";
import { NavLink } from "react-router-dom";

export default function SettingsTabs({ items }) {
  return (
    <div className="mb-5 flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-700">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end === true}
          className={({ isActive }) =>
            [
              "px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors",
              isActive
                ? "border-primary text-primary"
                : "border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200",
            ].join(" ")
          }
        >
          {item.label}
        </NavLink>
      ))}
    </div>
  );
}
