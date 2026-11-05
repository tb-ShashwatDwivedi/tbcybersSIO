import { Badge, StatusBadge } from "./UserDetails";

const formatIdentitySource = (source) => {
    const labels = {
        local: "Local DB",
        "ad/ldap": "AD/LDAP",
        saml: "SAML",
        oidc: "OIDC",
    };
    const key = String(source || "").toLowerCase();
    return labels[key] || source || "—";
};

const formatDateTime = (value) => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleString();
};

export const usersTableColumns = [
    {
        key: "display_name",
        header: "User",
        renderCell: ({ row: user }) => {
            const name = user.display_name || user.username || "—";
            const initials = name
                .split(" ")
                .map((part) => part[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();

            return (
                <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-semibold text-white">
                        {initials}
                    </div>
                    <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{name}</p>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{user.email}</p>
                    </div>
                </div>
            );
        },
    },
    {
        key: "username",
        header: "Username",
        renderCell: ({ value }) => (
            <span className="font-mono text-xs text-slate-700 dark:text-slate-300">{value || "—"}</span>
        ),
    },
    {
        key: "identity_source",
        header: "Identity Source",
        renderCell: ({ value }) => <Badge muted>{formatIdentitySource(value)}</Badge>,
    },
    {
        key: "status",
        header: "Status",
        renderCell: ({ value }) => <StatusBadge status={value} />,
    },
    {
        key: "last_login_at",
        header: "Last Login",
        renderCell: ({ value }) => (
            <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                {formatDateTime(value)}
            </span>
        ),
    },
    {
        key: "created_at",
        header: "Created",
        renderCell: ({ value }) => (
            <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                {formatDateTime(value)}
            </span>
        ),
    },
];
