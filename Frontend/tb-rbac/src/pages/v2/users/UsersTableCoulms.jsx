import { Badge, StatusBadge } from "./UserDetails";

export const usersTableColumns = [

    {
        key: "name",
        header: "User",

        renderCell: ({ row: user }) => {

            const initials = user.name
                ?.split(" ")
                .map((name) => name[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();

            return (
            <div className="flex items-center gap-2.5">

                    <div
                        className="
            flex h-10 w-10 shrink-0
            items-center justify-center
            rounded-full
            bg-blue-600
            text-sm font-semibold
            text-white
          "
                    >
                        {initials}
                    </div>

                    <div className="min-w-0">

                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {user.name}
                        </p>

                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                            {user.email}
                        </p>

                    </div>

                </div>
            );
        },
    },

    {
        key: "source",
        header: "Identity Source",

        renderCell: ({ value }) => (
            <Badge muted>
                {value}
            </Badge>
        ),
    },

    {
        key: "groups",
        header: "Groups",

        renderCell: ({ value }) => (
            <span className="text-sm text-slate-700 dark:text-slate-300">
                {value}
            </span>
        ),
    },

    {
        key: "role",
        header: "Roles",

        renderCell: ({ value }) => (
            <Badge>
                {value}
            </Badge>
        ),
    },

    {
        key: "tenant",
        header: "Tenant",

        renderCell: ({ value }) => (
            <span className="text-sm text-slate-700 dark:text-slate-300">
                {value}
            </span>
        ),
    },

    {
        key: "status",
        header: "Status",

        renderCell: ({ value }) => (
            <StatusBadge status={value} />
        ),
    },

    {
        key: "lastActivity",
        header: "Last Activity",

        renderCell: ({ value }) => (
            <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                {value}
            </span>
        ),
    },
];
