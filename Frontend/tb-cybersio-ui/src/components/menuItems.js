import {
    Bell,
    Brain,
    CalendarClock,
    FileBarChart,
    FileClock,
    HardDrive,
    LayoutDashboard,
    Logs,
    Settings,
} from "lucide-react";

export const menuItems = [
    {
        id: 1,
        name: 'Dashboard',
        href: '/cybersio',
        icon: LayoutDashboard,
        permissions: ['cybersio.dashboard.read'],
    },
    {
        id: 7,
        name: 'AI SOC Dashboard ',
        href: '/cybersio/ai-soc',
        icon: Brain,
        permissions: ['cybersio.ai_soc.read'],
    },
    {
        id: 2,
        name: 'Audit Logs',
        href: '/cybersio/auditlogs',
        icon: Logs,
        permissions: ['cybersio.audit_log.read'],
    },
    {
        id: 6,
        name: 'Generate Report',
        href: '/cybersio/reports',
        icon: FileBarChart,
        permissions: ['cybersio.report.read', 'cybersio.report.create'],
    },
    {
        id: 7,
        name: 'Scheduled Reports',
        href: '/cybersio/reports/scheduled',
        icon: CalendarClock,
        permissions: ['cybersio.schedule_report.read'],
    },
    {
        id: 8,
        name: 'Report History',
        href: '/cybersio/reports/history',
        icon: FileClock,
        permissions: ['cybersio.report_history.read'],
    },
    {
        id: 3,
        name: 'Assets',
        href: '/cybersio/assets',
        icon: HardDrive,
    },
    {
        id: 4,
        name: 'Platform Administration',
        href: '/cybersio/platformAdministration',
        icon: Settings,
        roles: ['super_admin'],
    },
];
