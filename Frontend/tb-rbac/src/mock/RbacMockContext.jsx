import React, { createContext, useContext, useMemo, useState } from "react";
import {
  activity as seedActivity,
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
      tenants,
      products,
      addUser: (form) =>
        setUsers((cur) => [
          ...cur,
          {
            ...form,
            id: `USR-${String(cur.length + 1).padStart(3, "0")}`,
            groups: form.groups || [],
            roles: form.roles || [],
            role: (form.roles || []).join(", ") || "Unassigned",
            status: "Active",
            lastActivity: "Never",
          },
        ]),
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
        setGroups((cur) => [
          ...cur,
          {
            id: `g${cur.length + 1}`,
            members: [],
            roles: [],
            status: "Active",
            attributes: [],
            ...form,
          },
        ]),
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
    }),
    [users, groups, profiles, roles, permissions, scopes, policies, activity]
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
