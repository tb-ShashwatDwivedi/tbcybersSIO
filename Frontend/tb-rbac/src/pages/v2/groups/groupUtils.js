export function formatGroupSource(source) {
  const labels = {
    local: "Local",
    ldap: "LDAP",
    "ad/ldap": "LDAP",
    saml: "SAML",
    oidc: "OIDC",
  };
  const key = String(source || "local").toLowerCase();
  return labels[key] || source || "Local";
}

export function isDirectoryManagedGroup(group) {
  const source = String(group?.source || "local").toLowerCase();
  return source !== "local" && source !== "";
}

export function unwrapEntity(body) {
  if (!body) return null;
  if (body.data && typeof body.data === "object") return body.data;
  return body;
}

export function getApiErrorMessage(err, fallback = "Request failed.") {
  const data = err?.response?.data;
  if (typeof data === "string" && data.trim()) return data;
  if (data?.message) return data.message;
  if (data?.error) return data.error;
  if (Array.isArray(data?.errors) && data.errors.length) {
    return data.errors.map((e) => e.message || e).join(", ");
  }
  return err?.message || fallback;
}
