import { useMemo } from 'react';
import {
  useSharedUser,
  userHasAiSocAccess,
  userProfileHasOnlyAiSoc,
} from '@tb/cybersio-platform-shared';

export function useAiSocAccess() {
  const { userProfile, user, user_info, loading } = useSharedUser();
  const hasAiSoc = useMemo(
    () => userHasAiSocAccess(user || user_info, userProfile),
    [user, user_info, userProfile],
  );
  const aiSocOnlyMode = useMemo(
    () => userProfileHasOnlyAiSoc(userProfile),
    [userProfile],
  );

  return { aiSocOnlyMode, hasAiSoc, loading };
}
