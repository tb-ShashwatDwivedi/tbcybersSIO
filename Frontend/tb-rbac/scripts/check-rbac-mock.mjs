import assert from "node:assert/strict";
import { filterUsers } from "../src/mock/filters.mjs";
import {
  resolveUsersTab,
  resolveRolesTab,
  resolveSettingsSection,
  SETTINGS_PATHS,
} from "../src/mock/paths.mjs";

const users = [
  { id: "1", name: "Ada", email: "a@x.com", tenant: "Acme Corp", status: "Active", source: "SAML" },
  { id: "2", name: "Bob", email: "b@x.com", tenant: "Globex Inc", status: "Inactive", source: "OIDC" },
];

assert.equal(filterUsers(users, { query: "ada", tenant: "all", status: "all", source: "all" }).length, 1);
assert.equal(filterUsers(users, { query: "", tenant: "Globex Inc", status: "all", source: "all" })[0].id, "2");
assert.equal(resolveSettingsSection("/settings/dashboard"), "dashboard");
assert.equal(resolveSettingsSection("/settings/users"), "users");
assert.equal(resolveSettingsSection("/settings/groups"), "groups");
assert.equal(resolveSettingsSection("/settings/scopes"), "scopes");
assert.equal(resolveSettingsSection("/settings/evaluation"), "evaluation");
assert.equal(SETTINGS_PATHS.audit, "/settings/audit");
assert.equal(resolveUsersTab("/settings/users/dashboard"), "dashboard");
assert.equal(resolveUsersTab("/settings/users"), "list");
assert.equal(resolveRolesTab("/settings/roles"), "roles");
assert.equal(resolveRolesTab("/settings/scopes"), "scopes");
console.log("check-rbac-mock: ok");
