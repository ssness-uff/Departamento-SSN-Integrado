import { useEffect, useState } from 'react';

/**
 * Sincroniza uma sub-aba de módulo com o parâmetro de URL `?tab=<valor>`,
 * preservando deep-links e recarregamentos sem poluir o histórico do navegador.
 */
export function useUrlTab<T extends string>(
  validTabs: readonly T[],
  defaultTab: T
): [T, (next: T) => void] {
  const [tab, setTab] = useState<T>(() => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get('tab') as T | null;
      if (fromUrl && validTabs.includes(fromUrl)) {
        return fromUrl;
      }
    } catch {
      // Fallback seguro
    }
    return defaultTab;
  });

  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (tab === defaultTab) {
        url.searchParams.delete('tab');
      } else {
        url.searchParams.set('tab', tab);
      }
      window.history.replaceState(window.history.state, '', url.toString());
    } catch {
      // Fallback seguro
    }
  }, [tab, defaultTab]);

  useEffect(() => {
    const onPopState = () => {
      try {
        const fromUrl = new URLSearchParams(window.location.search).get('tab') as T | null;
        if (fromUrl && validTabs.includes(fromUrl)) {
          setTab(fromUrl);
        } else {
          setTab(defaultTab);
        }
      } catch {
        // Fallback seguro
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [validTabs, defaultTab]);

  return [tab, setTab];
}
