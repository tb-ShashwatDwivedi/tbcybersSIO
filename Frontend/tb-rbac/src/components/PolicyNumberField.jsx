import React from "react";
import {
  policyNumberInputProps,
  isValidPolicyNumber,
  POLICY_NUMBER_INVALID_HINT,
} from "../utils/parseNumericInput";

export default function PolicyNumberField({
  value,
  onChange,
  fieldClass,
  placeholder,
}) {
  const invalid = !isValidPolicyNumber(value);
  return (
    <div>
      <input
        placeholder={placeholder}
        {...policyNumberInputProps({ value, onChange, fieldClass })}
      />
      {invalid ? (
        <p className="text-xs text-red-500 dark:text-red-400 mt-1" role="alert">
          {POLICY_NUMBER_INVALID_HINT}
        </p>
      ) : null}
    </div>
  );
}
