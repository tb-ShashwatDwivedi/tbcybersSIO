import React, { createContext, useContext, useMemo, useState } from "react";
import {
  activity as seedActivity,
  accessRequests as seedAccessRequests,
  authLogs as seedAuthLogs,
  auditEntries as seedAuditEntries,
  groups as seedGroups,
  permissions as seedPermissions,
  policies as seedPolicies,
  products,
  profiles as seedProfiles,
  roles as seedRoles,
  scopes as seedScopes,
  tenants,
  users as seedUsers,
} from "./seed.mjs";

const RbacMockContext = createContext(null);

export function RbacMockProvider({ children }) {
  const [users, setUsers] = useState(seedUsers);
  const [groups, setGroups] = useState(seedGroups);
  const [profiles, setProfiles] = useState(seedProfiles);
  const [roles, setRoles] = useState(seedRoles);
  const [permissions, setPermissions] = useState(seedPermissions);
  const [scopes, setScopes] = useState(seedScopes);
  const [policies, setPolicies] = useState(seedPolicies);
  const [activity] = useState(seedActivity);
  const [authLogs, setAuthLogs] = useState(seedAuthLogs);
  const [accessRequests, setAccessRequests] = useState(seedAccessRequests);
  const [auditEntries] = useState(seedAuditEntries);

  const value = useMemo(
    () => ({
      users,
      groups,
      profiles,
      roles,
      permissions,
      scopes,
      policies,
      activity,
      authLogs,
      accessRequests,
      auditEntries,
      tenants,
      products,
      addUser: (form) =>
        setUsers((cur) => {
          const roleIds = Array.isArray(form.roleIds) ? form.roleIds : [];
          const roleNames = roleIds
            .map((id) => roles.find((r) => r.id === id)?.name)
            .filter(Boolean);
          const displayName = form.displayName || form.username || form.email;
          const statusLabel =
            form.status === "active" || form.status === "Active" ? "Active" : "Inactive";

          return [
            ...cur,
            {
              id: `USR-${String(cur.length + 1).padStart(3, "0")}`,
              name: displayName,
              username: form.username,
              email: form.email,
              displayName,
              password: form.password,
              source: form.identitySource || form.source || "Local DB",
              identitySource: form.identitySource || form.source || "Local DB",
              roleIds,
              roles: roleNames,
              role: roleNames.join(", ") || "Unassigned",
              groups: form.groups || [],
              tenant: form.tenant || tenants[0] || "Acme Corp",
              status: statusLabel,
              lastActivity: "Never",
              profile: form.profile || "",
            },
          ];
        }),
      updateUser: (id, patch) =>
        setUsers((cur) => cur.map((u) => (u.id === id ? { ...u, ...patch } : u))),
      setUserRoles: (id, rolesList) =>
        setUsers((cur) =>
          cur.map((u) =>
            u.id === id
              ? { ...u, roles: rolesList, role: rolesList.join(", ") || "Unassigned" }
              : u
          )
        ),
      addGroup: (form) =>
        setGroups((cur) => {
          const memberIds = Array.isArray(form.memberIds) ? form.memberIds : [];
          const roleIds = Array.isArray(form.roleIds) ? form.roleIds : [];
          const memberNames = memberIds
            .map((id) => users.find((u) => u.id === id)?.name || users.find((u) => u.id === id)?.displayName)
            .filter(Boolean);
          const roleNames = roleIds
            .map((id) => roles.find((r) => r.id === id)?.name)
            .filter(Boolean);

          return [
            ...cur,
            {
              id: `g${cur.length + 1}`,
              name: form.name,
              description: form.description || "",
              memberIds,
              roleIds,
              members: memberNames,
              roles: roleNames,
              source: form.source || "Local DB",
              status: "Active",
              attributes: form.attributes || [],
            },
          ];
        }),
      updateGroup: (id, patch) =>
        setGroups((cur) => cur.map((g) => (g.id === id ? { ...g, ...patch } : g))),
      addProfile: (form) =>
        setProfiles((cur) => [
          ...cur,
          {
            id: `pr${cur.length + 1}`,
            users: 0,
            groups: [],
            attributes: [],
            roles: [],
            status: "Active",
            ...form,
          },
        ]),
      addRole: (form) =>
        setRoles((cur) => [
          ...cur,
          {
            id: `role-${cur.length + 1}`,
            permissions: 0,
            users: 0,
            groups: 0,
            scopes: 0,
            policies: 0,
            status: "Active",
            ...form,
          },
        ]),
      addPermission: (form) =>
        setPermissions((cur) => [
          ...cur,
          {
            status: "Active",
            ...form,
            id: form.id || form.canonicalId,
            canonicalId: form.canonicalId || form.id,
          },
        ]),
      addScope: (form) =>
        setScopes((cur) => [
          ...cur,
          {
            id: `s${cur.length + 1}`,
            objects: [],
            assignedRoles: [],
            status: "Active",
            ...form,
          },
        ]),
      addPolicy: (form) =>
        setPolicies((cur) => [
          ...cur,
          {
            id: `pol${cur.length + 1}`,
            conditions: [],
            status: "on",
            priority: cur.length + 1,
            ...form,
          },
        ]),
      togglePolicyStatus: (id) =>
        setPolicies((cur) =>
          cur.map((p) =>
            p.id === id ? { ...p, status: p.status === "on" ? "off" : "on" } : p
          )
        ),
      resolveAccessRequest: (id, status) =>
        setAccessRequests((cur) =>
          cur.map((r) => (r.id === id ? { ...r, status } : r))
        ),
      addAuthLog: (entry) =>
        setAuthLogs((cur) => [
          {
            id: `al${cur.length + 1}`,
            requestId: `REQ-${Date.now()}`,
            timestamp: new Date().toISOString().replace("T", " ").slice(0, 19),
            ...entry,
          },
          ...cur,
        ]),
    }),
    [
      users,
      groups,
      profiles,
      roles,
      permissions,
      scopes,
      policies,
      activity,
      authLogs,
      accessRequests,
      auditEntries,
    ]
  );

  return (
    <RbacMockContext.Provider value={value}>{children}</RbacMockContext.Provider>
  );
}

export function useRbacMock() {
  const ctx = useContext(RbacMockContext);
  if (!ctx) throw new Error("useRbacMock must be used within RbacMockProvider");
  return ctx;
}
