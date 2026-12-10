import { useEffect, useState } from 'react';
import { academy } from '../api';

/**
 * Резолвит временную S3-ссылку по fileId (с кэшем на время expires_in).
 * Если fileId не задан, возвращает fallbackUrl без сетевых запросов.
 */
export function useStorageUrl(fileId, fallbackUrl = '', { enabled = true } = {}) {
  const [state, setState] = useState({
    url: fileId ? '' : fallbackUrl || '',
    meta: null,
    loading: Boolean(fileId && enabled),
    error: null,
  });

  useEffect(() => {
    if (!fileId || !enabled) {
      setState({
        url: fallbackUrl || '',
        meta: null,
        loading: false,
        error: null,
      });
      return;
    }

    const ctrl = new AbortController();
    setState((prev) => ({
      ...prev,
      loading: true,
      error: null,
    }));

    academy.storage
      .getUrl(fileId, { signal: ctrl.signal, silentAuth: true })
      .then((data) => {
        setState({
          url: data?.url || fallbackUrl || '',
          meta: data || null,
          loading: false,
          error: null,
        });
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setState({
          url: fallbackUrl || '',
          meta: null,
          loading: false,
          error: err,
        });
      });

    return () => ctrl.abort();
  }, [fileId, fallbackUrl, enabled]);

  return state;
}
