import { z } from "zod";

const configKeyField = z
  .string()
  .trim()
  .min(1, "Config key is required.")
  .regex(
    /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/,
    "1–100 chars: letters, numbers, underscore, hyphen."
  );

const urlField = z
  .string()
  .trim()
  .min(1, "URL is required.")
  .refine((v) => {
    try {
      const u = new URL(v);
      return u.protocol === "ldap:" || u.protocol === "ldaps:";
    } catch {
      return false;
    }
  }, "Must be ldap:// or ldaps:// URL.");

const userFilterField = z
  .string()
  .trim()
  .min(1, "User filter is required.")
  .refine((v) => v.includes("{{username}}"), "Must include {{username}}.");

const loginDomainsField = z
  .string()
  .trim()
  .min(1, "At least one login domain is required.")
  .refine((v) => {
    const parts = v
      .split(",")
      .map((d) => d.trim())
      .filter(Boolean);
    return parts.length > 0 && new Set(parts.map((d) => d.toLowerCase())).size === parts.length;
  }, "Comma-separated domains, no duplicates.");

const baseFields = {
  name: z.string().trim().min(1, "Name is required."),
  url: urlField,
  bindDN: z.string().trim().min(1, "Bind DN is required."),
  searchBase: z.string().trim().min(1, "Search base is required."),
  userFilter: userFilterField,
  authMode: z.literal("direct"),
  loginDomains: loginDomainsField,
  userDomain: z.string().trim().optional().or(z.literal("")),
  emailDomain: z.string().trim().optional().or(z.literal("")),
  tls: z.enum(["none", "ldaps", "starttls"]),
  caFile: z.string().trim().optional().or(z.literal("")),
  connectTimeoutMs: z
    .string()
    .trim()
    .min(1, "Timeout is required.")
    .refine((v) => {
      const n = parseInt(v, 10);
      return Number.isFinite(n) && n >= 1000;
    }, "Must be >= 1000 ms."),
  defaultRoleName: z.string().trim().optional().or(z.literal("")),
  syncFilter: z.string().trim().optional().or(z.literal("")),
  isEnabled: z.enum(["true", "false"]),
};

export const createLdapProviderSchema = z.object({
  configKey: configKeyField,
  bindPassword: z.string().min(1, "Bind password is required."),
  ...baseFields,
});

export const editLdapProviderSchema = z.object({
  configKey: configKeyField,
  bindPassword: z.string().optional().or(z.literal("")),
  ...baseFields,
});

/** Form string domains → API string[]. */
export function parseLoginDomains(raw) {
  return String(raw || "")
    .split(",")
    .map((d) => d.trim())
    .filter(Boolean);
}

export function toLdapProviderPayload(form, { includePassword }) {
  const payload = {
    configKey: form.configKey.trim(),
    name: form.name.trim(),
    url: form.url.trim(),
    bindDN: form.bindDN.trim(),
    searchBase: form.searchBase.trim(),
    userFilter: form.userFilter.trim(),
    authMode: "direct",
    loginDomains: parseLoginDomains(form.loginDomains),
    tls: form.tls,
    connectTimeoutMs: parseInt(form.connectTimeoutMs, 10),
    isEnabled: form.isEnabled !== "false",
  };

  if (form.userDomain?.trim()) payload.userDomain = form.userDomain.trim().toLowerCase();
  if (form.emailDomain?.trim()) payload.emailDomain = form.emailDomain.trim().toLowerCase();
  if (form.caFile?.trim()) payload.caFile = form.caFile.trim();
  if (form.defaultRoleName?.trim()) payload.defaultRoleName = form.defaultRoleName.trim();
  if (form.syncFilter?.trim()) payload.syncFilter = form.syncFilter.trim();

  if (includePassword && form.bindPassword) {
    payload.bindPassword = form.bindPassword;
  }

  return payload;
}
