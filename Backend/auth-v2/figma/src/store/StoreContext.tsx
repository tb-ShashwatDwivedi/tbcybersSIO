import { createContext, useContext, useState, type ReactNode } from 'react';
import type {
  User, Group, Profile, Permission, Role, Scope, Policy, AuthLog, AccessRequest, AuditEntry
} from '../types';
import * as seed from '../data/seed';

interface Store {
  users: User[];
  groups: Group[];
  profiles: Profile[];
  permissions: Permission[];
  roles: Role[];
  scopes: Scope[];
  policies: Policy[];
  authLogs: AuthLog[];
  accessRequests: AccessRequest[];
  auditEntries: AuditEntry[];
  addUser: (u: User) => void;
  addGroup: (g: Group) => void;
  addProfile: (p: Profile) => void;
  addPermission: (p: Permission) => void;
  addRole: (r: Role) => void;
  addScope: (s: Scope) => void;
  addPolicy: (p: Policy) => void;
  toggleUserStatus: (id: string) => void;
  togglePolicyStatus: (id: string) => void;
  updateUser: (u: User) => void;
  addAuthLog: (log: AuthLog) => void;
  resolveAccessRequest: (id: string, status: 'approved' | 'rejected') => void;
}

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [users, setUsers] = useState<User[]>(seed.users);
  const [groups, setGroups] = useState<Group[]>(seed.groups);
  const [profiles, setProfiles] = useState<Profile[]>(seed.profiles);
  const [permissions, setPermissions] = useState<Permission[]>(seed.permissions);
  const [roles, setRoles] = useState<Role[]>(seed.roles);
  const [scopes, setScopes] = useState<Scope[]>(seed.scopes);
  const [policies, setPolicies] = useState<Policy[]>(seed.policies);
  const [authLogs, setAuthLogs] = useState<AuthLog[]>(seed.authLogs);
  const [accessRequests, setAccessRequests] = useState<AccessRequest[]>(seed.accessRequests);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>(seed.auditEntries);

  const store: Store = {
    users, groups, profiles, permissions, roles, scopes, policies, authLogs, accessRequests, auditEntries,
    addUser: (u) => setUsers(prev => [u, ...prev]),
    addGroup: (g) => setGroups(prev => [g, ...prev]),
    addProfile: (p) => setProfiles(prev => [p, ...prev]),
    addPermission: (p) => setPermissions(prev => [p, ...prev]),
    addRole: (r) => setRoles(prev => [r, ...prev]),
    addScope: (s) => setScopes(prev => [s, ...prev]),
    addPolicy: (p) => setPolicies(prev => [p, ...prev]),
    toggleUserStatus: (id) => setUsers(prev => prev.map(u => u.id === id ? { ...u, status: u.status === 'active' ? 'disabled' : 'active' } : u)),
    togglePolicyStatus: (id) => setPolicies(prev => prev.map(p => p.id === id ? { ...p, status: p.status === 'on' ? 'off' : 'on' } : p)),
    updateUser: (u) => setUsers(prev => prev.map(x => x.id === u.id ? u : x)),
    addAuthLog: (log) => setAuthLogs(prev => [log, ...prev]),
    resolveAccessRequest: (id, status) => setAccessRequests(prev => prev.map(r => r.id === id ? { ...r, status } : r)),
  };

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
