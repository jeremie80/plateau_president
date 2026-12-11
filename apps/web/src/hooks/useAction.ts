import type { Ack } from '@president/protocol';
import { useCallback, useEffect, useState } from 'react';

const ERROR_DISPLAY_MS = 5000;

/** Exécute une intention envoyée au serveur et garde son éventuel refus pour l'afficher. */
export function useAction() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!error) return;
    const id = setTimeout(() => setError(null), ERROR_DISPLAY_MS);
    return () => clearTimeout(id);
  }, [error]);

  const run = useCallback(async <T>(action: () => Promise<Ack<T>>): Promise<boolean> => {
    setPending(true);
    const response = await action();
    setPending(false);
    setError(response.ok ? null : response.error.message);
    return response.ok;
  }, []);

  return { error, setError, pending, run };
}
