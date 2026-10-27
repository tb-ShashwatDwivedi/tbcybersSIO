import { useState, useEffect, useCallback } from 'react';

export function useRouter() {
  const [path, setPath] = useState(() => window.location.hash.slice(1) || '/dashboard');

  useEffect(() => {
    const handler = () => {
      const newHash = window.location.hash.slice(1) || '/dashboard';
      setPath(newHash);
    };
    window.addEventListener('hashchange', handler);
    return () => window.removeEventListener('hashchange', handler);
  }, []);

  const navigate = useCallback((to: string) => {
    window.location.hash = to;
    setPath(to);
  }, []);

  return { path, navigate };
}
