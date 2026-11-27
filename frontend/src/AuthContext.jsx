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
  useEffect(() => {
    let cancelled = false;
    api
      .me()
      .then((u) => !cancelled && setUser(u))
      .catch(() => !cancelled && setUser(null))
      .finally(() => !cancelled && setLoading(false));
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

  const login = useCallback(async (username, password) => {
    await api.login({ username, password });
    return refreshUser();
  }, [refreshUser]);

  const register = useCallback((payload) => api.register(payload), []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      /* эндпоинта может не быть — состояние на клиенте всё равно сбрасываем */
    }
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, refreshUser }),
    [user, loading, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
