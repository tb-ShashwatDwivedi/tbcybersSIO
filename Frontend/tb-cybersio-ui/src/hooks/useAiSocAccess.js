import { useMemo } from 'react';
import { useSharedUser, userProfileHasAiSoc } from '@tb/cybersio-platform-shared';

export function useAiSocAccess() {
  const { userProfile, loading } = useSharedUser();
  const aiSocOnlyMode = useMemo(
    () => userProfileHasAiSoc(userProfile),
    [userProfile],
  );

  return { aiSocOnlyMode, loading };
}
