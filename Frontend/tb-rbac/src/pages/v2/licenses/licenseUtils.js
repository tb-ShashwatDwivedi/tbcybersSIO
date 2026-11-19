import { getDefaultProductFieldValues } from "./licenseProductFields";

export const toDateTimeLocalValue = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** datetime-local wall time in the browser TZ -> UTC ISO for the API */
export const localDateTimeInputToUtcIso = (value) => {
  if (value == null || value === "") return value;
  const s = String(value).trim();
  if (/[zZ]$/.test(s) || /[+-]\d{2}:\d{2}$/.test(s)) {
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? value : d.toISOString();
  }
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return value;
  const local = new Date(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(m[4]),
    Number(m[5]),
    Number(m[6] || 0),
    0
  );
  if (Number.isNaN(local.getTime())) return value;
  return local.toISOString();
};

export function unwrapLicenseApi(payload) {
  if (!payload || typeof payload !== "object") return payload;
  if (payload.success === true && payload.data !== undefined) return payload.data;
  return payload;
}

export const extractPlatformLicense = (payload) => {
  const body = unwrapLicenseApi(payload);
  if (!body || typeof body !== "object") return null;
  if (body.license && typeof body.license === "object") return body.license;
  if (body.license_key != null || body.end_date != null) return body;
  return null;
};

export const mapLicenseToPlatformForm = (lic) => ({
  license_key: lic.license_key != null ? String(lic.license_key) : "",
  end_date: toDateTimeLocalValue(lic.end_date),
  start_date: toDateTimeLocalValue(lic.start_date),
  max_admins: lic.max_admins != null ? String(lic.max_admins) : "",
  max_users: lic.max_users != null ? String(lic.max_users) : "",
  max_assets: lic.max_assets != null ? String(lic.max_assets) : "",
  status: lic.status || "active",
  mfa_capability:
    lic?.metadata?.mfa_capability === true || lic?.metadata?.mfa_capability === "true",
});

const toPositiveIntOrUndefined = (value) => {
  if (value === "" || value === null || value === undefined) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined;
  return Math.floor(parsed);
};

export const toNonNegativeIntOrUndefined = (value) => {
  if (value === "" || value === null || value === undefined) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  return Math.floor(parsed);
};

const PRODUCT_PAYLOAD_KEYS = [
  "eps_value",
  "storage_value",
  "max_soc_analyst_users",
  "max_enterprise_users",
  "max_enterprise_entities",
  "max_enterprise_applications",
  "max_devices",
  "itdr_capability",
  "password_vault_capability",
  "mfa_capability",
  "aaa_capability",
  "captive_portal_capability",
  "va_capability",
];

export const buildProductLicensePayload = (form) => {
  const payload = {
    product_id: Number(form.product_id),
    license_key: String(form.license_key || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase(),
    end_date: localDateTimeInputToUtcIso(form.end_date),
    start_date: localDateTimeInputToUtcIso(form.start_date),
  };

  if (form.support_start_date) payload.support_start_date = localDateTimeInputToUtcIso(form.support_start_date);
  else if (form.support_start_date === "") payload.support_start_date = null;

  if (form.support_end_date) payload.support_end_date = localDateTimeInputToUtcIso(form.support_end_date);
  else if (form.support_end_date === "") payload.support_end_date = null;

  PRODUCT_PAYLOAD_KEYS.forEach((key) => {
    if (form[key] === "" || form[key] == null) return;
    if (key.endsWith("_capability")) payload[key] = form[key];
    else {
      const parsed = toPositiveIntOrUndefined(form[key]);
      if (parsed != null) payload[key] = parsed;
    }
  });

  return payload;
};

export const defaultPlatformForm = {
  end_date: "",
  start_date: "",
  max_users: "",
  max_admins: "",
  max_assets: "",
  status: "active",
  license_key: "",
  mfa_capability: false,
};

export const defaultProductForm = {
  product_id: "",
  end_date: "",
  start_date: "",
  license_key: "",
  support_start_date: "",
  support_end_date: "",
  ...getDefaultProductFieldValues(""),
};
