import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, API_ERROR_EVENT, UNAUTHORIZED_EVENT } from './api';
import { useToast } from './components/ToastContext';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const userRef = useRef(null);
  userRef.current = user;
  const toast = useToast();

  // При загрузке страницы спрашиваем сервер, есть ли активная сессия (cookie).
  // Если access_token истёк, пробуем один раз тихо обновить его через refresh_token.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const u = await api.me({ silentAuth: true });
        if (!cancelled) setUser(u);
      } catch (err) {
        if (err?.status === 401) {
          try {
            await api.refresh({ silentAuth: true });
            const u = await api.me({ silentAuth: true });
            if (!cancelled) setUser(u);
          } catch {
            if (!cancelled) setUser(null);
          }
        } else if (!cancelled) {
          setUser(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Любой сервис ответил 401 (access_token истёк) — сбрасываем пользователя и уведомляем,
  // Protected-маршруты сами отправят на /login, а чат покажет «войдите снова».
  useEffect(() => {
    const onUnauthorized = () => {
      if (userRef.current) {
        toast.error('Сессия истекла. Войдите в аккаунт снова.');
      }
      setUser(null);
    };
    const onApiError = (e) => {
      const err = e?.detail;
      if (!err) return;
      if (err.status === 403) toast.error(err.message);
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    window.addEventListener(API_ERROR_EVENT, onApiError);
    return () => {
      window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
      window.removeEventListener(API_ERROR_EVENT, onApiError);
    };
  }, [toast]);

  // Перечитать профиль (например, после подтверждения почты обновился is_verified).
  const refreshUser = useCallback(async () => {
    const me = await api.me();
    setUser(me);
    return me;
  }, []);

  const updateProfile = useCallback(async (payload) => {
    const updated = await api.updateProfile(payload);
    setUser(updated);
    return updated;
  }, []);

  const login = useCallback(async (username, password) => {
    const res = await api.login({ username, password });
    if (res?.requires_2fa) {
      return { requires_2fa: true, challenge_token: res.challenge_token };
    }
    const me = await refreshUser();
    return { requires_2fa: false, user: me };
  }, [refreshUser]);

  const completeLogin2fa = useCallback(async (challenge_token, code) => {
    await api.login2fa({ challenge_token, code });
    return refreshUser();
  }, [refreshUser]);

  const register = useCallback((payload) => api.register(payload), []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      /* даже если сервер недоступен — состояние на клиенте всё равно сбрасываем */
    }
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, completeLogin2fa, register, logout, refreshUser, updateProfile }),
    [user, loading, login, completeLogin2fa, register, logout, refreshUser, updateProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
