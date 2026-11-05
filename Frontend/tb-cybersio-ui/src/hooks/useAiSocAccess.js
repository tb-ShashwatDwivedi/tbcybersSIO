import { useMemo } from 'react';
import {
  useSharedUser,
  userHasAiSocAccess,
  userProfileHasOnlyAiSoc,
} from '@tb/cybersio-platform-shared';

export function useAiSocAccess() {
  const { user, user_info, userProfile, loading } = useSharedUser();
  const sessionUser = user || user_info;
  const hasAiSoc = useMemo(
    () => userHasAiSocAccess(sessionUser, userProfile),
    [sessionUser, userProfile],
  );
  const aiSocOnlyMode = useMemo(
    () => userProfileHasOnlyAiSoc(userProfile),
    [userProfile],
  );

  return { aiSocOnlyMode, hasAiSoc, loading };
}
