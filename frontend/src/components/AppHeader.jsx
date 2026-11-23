import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { APP_NAME, HOME_AUTH } from '../config';
import { openAssistant } from './chat/assistantBus';
import Icon from './Icon';
import Logo from './Logo';
import { initials, ROLE_LABELS, workspaceItems } from './nav';

function UserMenu({ user, onLogout }) {
  const ref = useRef(null);
  const { pathname } = useLocation();
  const close = () => {
    if (ref.current) ref.current.open = false;
  };

  // <details> сам не закрывается: закрываем по клику снаружи, Esc и смене страницы.
  useEffect(() => {
    const onClick = (e) => {
      if (ref.current?.open && !ref.current.contains(e.target)) close();
    };
    const onKey = (e) => {
      if (e.key === 'Escape' && ref.current?.open) {
        close();
        ref.current.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);
  useEffect(() => {
    close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const name = user.first_name || user.username;
  return (
    <details className="usermenu" ref={ref}>
      <summary aria-label={`Меню профиля: ${name}`}>
        <span className="avatar avatar--sm">
          {user.avatar_url ? (
            <img src={user.avatar_url} alt="" onError={(e) => (e.currentTarget.style.display = 'none')} />
          ) : (
            initials(user)
          )}
        </span>
      </summary>
      <div className="usermenu__list">
        <p className="usermenu__name">
          {name}
          <small>{ROLE_LABELS[user.role] ?? user.role}</small>
        </p>
        <Link to="/profile"><Icon name="user" size={16} /> Профиль</Link>
        <Link to="/about"><Icon name="info" size={16} /> О проекте</Link>
        <button type="button" onClick={onLogout}><Icon name="logout" size={16} /> Выйти</button>
      </div>
    </details>
  );
}

/**
 * Шапка приложения — два состояния:
 *  • гость:        логотип → «/», Курсы · О проекте · AI-ассистент, Войти / Регистрация;
 *  • авторизован:  логотип → рабочее пространство, Обучение · (Студия) · AI-ассистент, меню профиля.
 */
export default function AppHeader() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const onLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  const items = user
    ? workspaceItems(user)
    : [
        { id: 'courses', to: '/courses', label: 'Курсы', icon: 'book', match: (p) => p.startsWith('/courses') || p.startsWith('/learn') },
        { id: 'about', to: '/', label: 'О проекте', icon: 'info', match: (p) => p === '/' || p === '/about', hideOnMobile: true },
      ];

  return (
    <header className="header">
      <div className="header__in">
        <Link to={user ? HOME_AUTH : '/'} className="header__brand" aria-label={`${APP_NAME} — ${user ? 'к обучению' : 'на главную'}`}>
          <Logo />
        </Link>

        <nav className="header__nav" aria-label="Основная навигация">
          {items.map((it) => {
            const active = it.match(pathname);
            return (
              <Link
                key={it.id}
                to={it.to}
                className={`hnav ${active ? 'is-active' : ''} ${it.hideOnMobile ? 'hnav--desktop' : ''}`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon name={it.icon} size={17} />
                <span>{it.label}</span>
              </Link>
            );
          })}
          <button type="button" className="hnav hnav--desktop" onClick={openAssistant}>
            <Icon name="chat" size={17} />
            <span>AI-ассистент</span>
          </button>
        </nav>

        <div className="header__actions">
          {user ? (
            <UserMenu user={user} onLogout={onLogout} />
          ) : (
            <>
              <Link to="/login" className="btn btn--outline-light btn--sm">Войти</Link>
              <Link to="/register" className="btn btn--gold btn--sm">Регистрация</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
