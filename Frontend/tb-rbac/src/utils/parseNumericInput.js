/** Digits only, no leading zeros (fixes 01/011 while typing). No max clamp. */
export function parseNumericInput(raw) {
  const digits = String(raw ?? "").replace(/\D/g, "").slice(0, 10);
  if (digits === "") return 0;
  const normalized = digits.replace(/^0+/, "") || "0";
  const n = parseInt(normalized, 10);
  return Number.isNaN(n) ? 0 : n;
}

export const POLICY_NUMBER_MIN = 1;
export const POLICY_NUMBER_INVALID_HINT = "Value must be greater than 0";

/** Parsed value; allows 0 (invalid until user fixes). */
export function parsePolicyNumber(raw) {
  return parseNumericInput(raw);
}

export function isValidPolicyNumber(value, min = POLICY_NUMBER_MIN, max = Number.POSITIVE_INFINITY) {
  const n = Number(value);
  return Number.isFinite(n) && n >= min && n <= max;
}

export function policyNumberOutOfRangeHint(min, max) {
  if (Number.isFinite(max)) {
    return `Enter a whole number from ${min} to ${max}.`;
  }
  return POLICY_NUMBER_INVALID_HINT;
}

export function policyNumberInputProps({ value, onChange, fieldClass }) {
  return {
    type: "text",
    inputMode: "numeric",
    autoComplete: "off",
    className: fieldClass,
    value: value == null || value === "" ? "" : String(value),
    onFocus: (e) => e.target.select(),
    onChange: (e) => onChange(parsePolicyNumber(e.target.value)),
  };
}
