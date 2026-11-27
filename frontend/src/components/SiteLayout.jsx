import { Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { useI18n } from '../i18n';
import AppHeader from './AppHeader';
import SiteFooter from './SiteFooter';
import ChatWidget from './chat/ChatWidget';
import TabBar from './TabBar';

export default function SiteLayout() {
  const { user } = useAuth();
  const { t } = useI18n();
  const { pathname } = useLocation();

  const landing = pathname === '/' || pathname === '/about';
  const learning = pathname.startsWith('/learn');

  // У гостя лендинг рисует свою прозрачную шапку поверх градиента;
  // авторизованному (в т.ч. на /about) всегда показываем шапку рабочего пространства.
  const showHeader = !(landing && !user);

  return (
    <div className={`site ${user ? 'site--tabbar' : ''} ${learning ? 'site--learning' : ''}`}>
      <a href="#main-content" className="skip-link">{t('nav.skip')}</a>

      {showHeader && <AppHeader />}

      <div className="site__body"><Outlet /></div>

      {!learning && <SiteFooter />}

      <TabBar />

      {/* Ассистент: fixed в правом нижнем углу; key — своя история у каждого аккаунта */}
      <ChatWidget key={user?.id ?? 'guest'} />
    </div>
  );
}
