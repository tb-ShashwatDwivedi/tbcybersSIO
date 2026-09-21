export function filterUsers(users, { query = "", tenant = "all", status = "all", source = "all" } = {}) {
  const search = query.trim().toLowerCase();
  return users.filter((user) => {
    const groups = Array.isArray(user.groups) ? user.groups.join(" ") : (user.groups || "");
    const roles = Array.isArray(user.roles) ? user.roles.join(" ") : (user.roles || user.role || "");
    const hay = `${user.name} ${user.email} ${user.id} ${groups} ${roles}`.toLowerCase();
    const matchesSearch = !search || hay.includes(search);
    const matchesTenant = tenant === "all" || user.tenant === tenant;
    const matchesStatus = status === "all" || user.status === status;
    const matchesSource = source === "all" || user.source === source;
    return matchesSearch && matchesTenant && matchesStatus && matchesSource;
  });
}

export function filterBySearch(items, query, fields = ["name"]) {
  const search = (query || "").trim().toLowerCase();
  if (!search) return items;
  return items.filter((item) =>
    fields.some((field) => String(item[field] ?? "").toLowerCase().includes(search))
  );
}
