import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { ADMIN_ROLES, APP_NAME, HOME_AUTH, STAFF_ROLES } from '../config';
import { useI18n } from '../i18n';
import { openAssistant } from './chat/assistantBus';
import { useToast } from './ToastContext';
import A11yMenu from './A11yMenu';
import Icon from './Icon';
import LangSwitch from './LangSwitch';
import Logo from './Logo';
import { initials, workspaceItems } from './nav';

function UserMenu({ user, onLogout }) {
  const { t } = useI18n();
  const ref = useRef(null);
  const { pathname } = useLocation();
  const close = () => {
    if (ref.current) ref.current.open = false;
  };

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
      <summary aria-label={`${t('nav.profile')}: ${name}`}>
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
          <small>{t(`roles.${user.role}`) || user.role}</small>
        </p>
        <Link to="/profile"><Icon name="user" size={16} /> {t('nav.profile')}</Link>
        <Link to="/profile?tab=security"><Icon name="shield" size={16} /> {t('profile.tabSecurity')}</Link>
        {STAFF_ROLES.includes(user.role) && (
          <Link to="/studio"><Icon name="studio" size={16} /> {t('nav.studio')}</Link>
        )}
        {ADMIN_ROLES.includes(user.role) && (
          <Link to="/admin/users"><Icon name="shield" size={16} /> {t('nav.admin')}</Link>
        )}
        <Link to="/about"><Icon name="info" size={16} /> {t('nav.about')}</Link>
        <button type="button" onClick={onLogout}><Icon name="logout" size={16} /> {t('nav.logout')}</button>
      </div>
    </details>
  );
}

export default function AppHeader() {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const onLogout = async () => {
    await logout();
    toast.info(t('nav.loggedOut'));
    navigate('/', { replace: true });
  };

  const items = user
    ? workspaceItems(user).map((it) => ({ ...it, label: t(`nav.${it.id}`) }))
    : [
        { id: 'courses', to: '/courses', label: t('nav.courses'), icon: 'book', match: (p) => p.startsWith('/courses') || p.startsWith('/learn') },
        { id: 'about', to: '/', label: t('nav.about'), icon: 'info', match: (p) => p === '/' || p === '/about', hideOnMobile: true },
      ];

  return (
    <header className="header">
      <div className="header__in">
        <Link to={user ? HOME_AUTH : '/'} className="header__brand" aria-label={APP_NAME}>
          <Logo />
        </Link>

        <nav className="header__nav" aria-label="Main navigation">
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
            <span>{t('nav.assistant')}</span>
          </button>
        </nav>

        <div className="header__actions">
          <LangSwitch />
          <A11yMenu />
          {user ? (
            <UserMenu user={user} onLogout={onLogout} />
          ) : (
            <>
              <Link to="/login" className="btn btn--outline-light btn--sm header__auth-btn">{t('nav.login')}</Link>
              <Link to="/register" className="btn btn--gold btn--sm header__auth-btn">{t('nav.register')}</Link>
              <button
                type="button"
                className="header__burger"
                aria-expanded={mobileOpen}
                aria-controls="guest-mobile-nav"
                aria-label={mobileOpen ? t('nav.closeMenu') : t('nav.openMenu')}
                onClick={() => setMobileOpen((v) => !v)}
              >
                <Icon name={mobileOpen ? 'close' : 'menu'} size={22} />
              </button>
            </>
          )}
        </div>
      </div>

      {!user && mobileOpen && (
        <nav id="guest-mobile-nav" className="mobile-drawer" aria-label="Mobile navigation">
          <Link to="/courses" className="mobile-drawer__link"><Icon name="book" size={18} /> {t('nav.courses')}</Link>
          <Link to="/" className="mobile-drawer__link"><Icon name="info" size={18} /> {t('nav.about')}</Link>
          <button
            type="button"
            className="mobile-drawer__link"
            onClick={() => {
              setMobileOpen(false);
              openAssistant();
            }}
          >
            <Icon name="chat" size={18} /> {t('nav.assistant')}
          </button>
          <div className="mobile-drawer__actions">
            <Link to="/login" className="btn btn--outline-light btn--sm btn--block">{t('nav.login')}</Link>
            <Link to="/register" className="btn btn--gold btn--sm btn--block">{t('nav.register')}</Link>
          </div>
        </nav>
      )}
    </header>
  );
}
