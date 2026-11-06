import React, { useMemo, useState } from 'react';
import { LinearAccordion } from '@tb/cybersio-platform-shared';
import UserManagement from './UserManagement';
import RolesManagement from './RolesManagement';

export default function Settings() {
  const [activeTab, setActiveTab] = useState('user-management');

  const allOptions = useMemo(
    () => [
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
    ],
    [],
  );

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
