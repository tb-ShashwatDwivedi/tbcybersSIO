import React from "react";
import {
  policyNumberInputProps,
  isValidPolicyNumber,
  policyNumberOutOfRangeHint,
  POLICY_NUMBER_MIN,
} from "../utils/parseNumericInput";

export default function PolicyNumberField({
  value,
  onChange,
  fieldClass,
  placeholder,
  min,
  max,
  rangeHint,
}) {
  const minVal = min ?? POLICY_NUMBER_MIN;
  const invalid = !isValidPolicyNumber(value, minVal, max);
  const errorHint = policyNumberOutOfRangeHint(minVal, max);
  return (
    <div>
      {rangeHint ? (
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">{rangeHint}</p>
      ) : null}
      <input
        placeholder={placeholder}
        {...policyNumberInputProps({ value, onChange, fieldClass })}
      />
      {invalid ? (
        <p className="text-xs text-red-500 dark:text-red-400 mt-1" role="alert">
          {errorHint}
        </p>
      ) : null}
    </div>
  );
}
