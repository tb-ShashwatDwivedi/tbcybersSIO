import React, { useMemo, useState } from 'react';
import { LinearAccordion, useSharedUser } from '@tb/cybersio-platform-shared';
import { useSearchParams } from 'react-router-dom';
import UserManagement from './UserManagement';
import RolesManagement from './RolesManagement';
import AccountLockoutSettings from './AccountLockoutSettings';

function isSuperAdminUser(user_info, userProfile) {
  if (user_info?.roles?.includes('super_admin')) return true;
  return Boolean(
    userProfile?.catalog_permissions?.some(
      (p) => p.permission_name === 'super_admin',
    ),
  );
}

export default function Settings() {
  const { user_info, userProfile } = useSharedUser();
  const [searchParams] = useSearchParams();
  const isSuperAdmin = isSuperAdminUser(user_info, userProfile);

  const initialTab =
    searchParams.get('tab') === 'account-lockout' && isSuperAdmin
      ? 'account-lockout'
      : 'user-management';

  const [activeTab, setActiveTab] = useState(initialTab);

  const allOptions = useMemo(() => {
    const options = [
      {
        id: 1,
        key: 'user-management',
        label: 'Users',
        component: () => <UserManagement />,
      },
      {
        id: 2,
        key: 'roles-management',
        label: 'Roles',
        component: () => <RolesManagement />,
      },
    ];
    if (isSuperAdmin) {
      options.push({
        id: 3,
        key: 'account-lockout',
        label: 'Account lockout',
        component: () => <AccountLockoutSettings />,
      });
    }
    return options;
  }, [isSuperAdmin]);

  return (
    <div className="w-full min-w-0 max-w-full space-y-4 sm:space-y-6 overflow-x-hidden">
      <LinearAccordion
        allOptions={allOptions}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
      />
    </div>
  );
}
