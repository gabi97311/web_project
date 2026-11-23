import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { openAssistant } from './chat/assistantBus';
import Icon from './Icon';
import { workspaceItems } from './nav';

/** Нижний таб-бар для авторизованных на телефонах (≤ 760px): иконка + подпись, активный раздел подсвечен. */
export default function TabBar() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (!user) return null;

  const items = workspaceItems(user);
  const profileActive = pathname.startsWith('/profile');

  return (
    <nav className="tabbar" aria-label="Разделы">
      {items.map((it) => {
        const active = it.match(pathname);
        return (
          <Link key={it.id} to={it.to} className={active ? 'is-active' : ''} aria-current={active ? 'page' : undefined}>
            <Icon name={it.icon} size={22} />
            <span>{it.label}</span>
          </Link>
        );
      })}
      <button type="button" onClick={openAssistant}>
        <Icon name="chat" size={22} />
        <span>Ассистент</span>
      </button>
      <Link to="/profile" className={profileActive ? 'is-active' : ''} aria-current={profileActive ? 'page' : undefined}>
        <Icon name="user" size={22} />
        <span>Профиль</span>
      </Link>
    </nav>
  );
}
