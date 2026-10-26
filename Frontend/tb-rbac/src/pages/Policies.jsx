import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LinearAccordion } from '@tb/cybersio-platform-shared';
import PasswordExpirationSettings from './PasswordExpirationSettings';
import AccountLockoutSettings from './AccountLockoutSettings';

export default function Policies({ isSuperAdmin, isAdmin }) {
  const [searchParams] = useSearchParams();
  const tabFromUrl = searchParams.get('tab');
  const initialTab =
    tabFromUrl === 'account-lockout' && isSuperAdmin
      ? 'account-lockout'
      : 'password-expiration';
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    if (tabFromUrl === 'account-lockout' && isSuperAdmin) {
      setActiveTab('account-lockout');
    }
  }, [tabFromUrl, isSuperAdmin]);

  const allOptions = useMemo(() => {
    const options = [];
    if (isAdmin) {
      options.push({
        id: 1,
        key: 'password-expiration',
        label: 'Password expiration',
        component: () => <PasswordExpirationSettings />,
      });
    }
    if (isSuperAdmin) {
      options.push({
        id: 2,
        key: 'account-lockout',
        label: 'Account lockout',
        component: () => <AccountLockoutSettings />,
      });
    }
    return options;
  }, [isSuperAdmin, isAdmin]);

  if (!allOptions.length) {
    return null;
  }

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
