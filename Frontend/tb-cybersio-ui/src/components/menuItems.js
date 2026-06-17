import { Brain, HardDrive, LayoutDashboard, Logs, Settings } from "lucide-react";

export const menuItems = [
    {
        id: 1,
        name: 'Dashboard',
        href: '/cybersio',
        icon: LayoutDashboard,
        roles: ['admin', 'user'],

    },
    {
        id: 5,
        name: 'AI SOC Dashboard',
        href: '/cybersio/ai-soc',
        icon: Brain,
        roles: ['admin', 'user'],
    },
    {
        id: 2,
        name: 'Audit Logs',
        href: '/cybersio/auditlogs',
        icon: Logs,
        roles: ['admin', 'user'],

    },
    {
        id: 3,
        name: 'Assets',
        href: '/cybersio/assets',
        icon: HardDrive,
        roles: ['admin', 'user'],
    },
    {
        id: 4,
        name: 'Platform Administration',
        href: '/cybersio/platformAdministration',
        icon: Settings,
        roles: ['super_admin'],
    },
];