import { Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { APP_NAME } from '../config';
import AppHeader from './AppHeader';
import ChatWidget from './chat/ChatWidget';
import TabBar from './TabBar';

export default function SiteLayout() {
  const { user } = useAuth();
  const { pathname } = useLocation();

  const landing = pathname === '/' || pathname === '/about';
  const learning = pathname.startsWith('/learn');

  // У гостя лендинг рисует свою прозрачную шапку поверх градиента;
  // авторизованному (в т.ч. на /about) всегда показываем шапку рабочего пространства.
  const showHeader = !(landing && !user);

  return (
    <div className={`site ${user ? 'site--tabbar' : ''}`}>
      {showHeader && <AppHeader />}

      <div className="site__body"><Outlet /></div>

      {!landing && !learning && (
        <footer className="footer">
          <div className="container">© {new Date().getFullYear()} {APP_NAME}</div>
        </footer>
      )}

      <TabBar />

      {/* Ассистент: fixed в правом нижнем углу; key — своя история у каждого аккаунта */}
      <ChatWidget key={user?.id ?? 'guest'} />
    </div>
  );
}
