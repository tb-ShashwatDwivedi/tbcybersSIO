import { IAM_PRODUCT_CODE } from "../constants/iam";

export function buildProfileProductOptions(items, { productCode } = {}) {
  const list = Array.isArray(items) ? items : [];
  const locked = productCode ? String(productCode).trim().toLowerCase() : null;

  if (locked && locked !== IAM_PRODUCT_CODE) {
    const match = list.find((p) => String(p.code).toLowerCase() === locked);
    if (!match) return [];
    return [
      {
        value: match.id,
        label: match.name ? `${match.name} (${match.code})` : match.code,
      },
    ];
  }

  const iamProduct = list.find((p) => String(p.code).toLowerCase() === IAM_PRODUCT_CODE);
  const options = [{ value: "", label: "Platform-wide (CyberSIO IAM)" }];
  if (iamProduct) {
    options.push({
      value: iamProduct.id,
      label: iamProduct.name
        ? `${iamProduct.name} (${iamProduct.code})`
        : iamProduct.code,
    });
  }
  return options;
}

export function filterIamProfileProducts(items) {
  const list = Array.isArray(items) ? items : [];
  return list.filter((p) => String(p.code).toLowerCase() === IAM_PRODUCT_CODE);
}
