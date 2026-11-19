import { hasAnyCybersioPermission } from "@tb/cybersio-platform-shared";

/** Password policy UI + API accept catalog keys under either resource name. */
export const PASSWORD_POLICY_READ_PERMS = [
  "cybersio.password_policy.read",
  "cybersio.policy.read",
];

export const PASSWORD_POLICY_UPDATE_PERMS = [
  "cybersio.password_policy.update",
  "cybersio.policy.update",
];

export function canReadPasswordPolicy(user) {
  return hasAnyCybersioPermission(user, PASSWORD_POLICY_READ_PERMS);
}

export function canUpdatePasswordPolicy(user) {
  return hasAnyCybersioPermission(user, PASSWORD_POLICY_UPDATE_PERMS);
}