import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { useI18n } from '../i18n';
import { openAssistant } from './chat/assistantBus';
import Icon from './Icon';
import { mobileTabItems } from './nav';

/** Нижний таб-бар для авторизованных на телефонах (≤ 760px): ровно 5 вкладок (Студия/Пользователи доступны в меню профиля). */
export default function TabBar() {
  const { user } = useAuth();
  const { t } = useI18n();
  const { pathname } = useLocation();
  if (!user || pathname.startsWith('/learn')) return null;

  const items = mobileTabItems();
  const profileActive = pathname.startsWith('/profile');

  return (
    <nav className="tabbar" aria-label={t('footer.platform')}>
      {items.map((it) => {
        const active = it.match(pathname);
        return (
          <Link key={it.id} to={it.to} className={active ? 'is-active' : ''} aria-current={active ? 'page' : undefined}>
            <Icon name={it.icon} size={22} />
            <span>{t(`nav.${it.id}`)}</span>
          </Link>
        );
      })}
      <button type="button" onClick={openAssistant}>
        <Icon name="chat" size={22} />
        <span>{t('nav.assistantShort')}</span>
      </button>
      <Link to="/profile" className={profileActive ? 'is-active' : ''} aria-current={profileActive ? 'page' : undefined}>
        <Icon name="user" size={22} />
        <span>{t('nav.profile')}</span>
      </Link>
    </nav>
  );
}
