import {
  getEffectivePermissions,
  hasAnyPermission,
  isSuperAdminUser,
} from "@tb/cybersio-platform-shared";
import { IAM_PRODUCT_CODE } from "../constants/iam";

/** Platform-wide or CyberSIO product — mutable from tb-rbac IAM console. */
export function isIamCatalogProduct(row) {
  const code = String(row?.product_code ?? "").trim().toLowerCase();
  return !code || code === IAM_PRODUCT_CODE;
}

/** Create/update/delete CyberSIO catalog entries in tb-rbac (not other tools). */
export function canMutateIamCatalog(user, resource, action) {
  if (isSuperAdminUser(user)) return true;
  return hasAnyPermission(getEffectivePermissions(user), [`cybersio.${resource}.${action}`]);
}

export function canAdminProductCatalog(user, productCode, resource, action) {
  if (isSuperAdminUser(user)) return true;
  const code = String(productCode || "cybersio").trim().toLowerCase();
  const perms = getEffectivePermissions(user);
  const iamKey = `cybersio.${resource}.${action}`;
  if (code === "cybersio") {
    return hasAnyPermission(perms, [iamKey]);
  }
  return hasAnyPermission(perms, [`${code}.${resource}.${action}`]);
}
