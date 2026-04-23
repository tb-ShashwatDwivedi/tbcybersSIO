import React from 'react';
import { LinearAccordion } from '@tb/cybersio-platform-shared';
import UserManagement from './UserManagement';
import RolesManagement from './RolesManagement';

export default function Settings() {
  const allOptions = [
    {
      id: 1,
      key: 'user-management',
      label: 'Users',
      component: () => <UserManagement />
    },
    {
      id: 2,
      key: 'roles-management',
      label: 'Roles',
      component: () => <RolesManagement />
    }
  ];

  return (
    <div className="space-y-6">
      {/* <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Settings</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            Manage users and roles
          </p>
        </div>
      </div> */}

      <LinearAccordion allOptions={allOptions} />
    </div>
  );
} 