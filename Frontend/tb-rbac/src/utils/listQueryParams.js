/** Shared GET list filters — omit when "all". */
export function statusQueryParam(status) {
  if (!status || status === "all") return {};
  return { status };
}

export function sourcesQueryParam(source) {
  if (!source || source === "all") return {};
  return { source };
}
