/**
 * Run a Zod schema and return field-keyed errors for FormInput / FormSelect / pickers.
 */
export function validateForm(schema, values) {
  const result = schema.safeParse(values);
  if (result.success) {
    return { success: true, data: result.data, errors: {} };
  }

  const errors = {};
  for (const issue of result.error.issues) {
    const key = issue.path[0];
    if (key != null && errors[key] === undefined) {
      errors[key] = issue.message;
    }
  }
  return { success: false, errors };
}

export function clearFieldError(setErrors, field) {
  setErrors((current) => ({ ...current, [field]: "" }));
}
