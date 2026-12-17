import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { ADMIN_ROLES, APP_NAME, HOME_AUTH, STAFF_ROLES } from '../config';
import { useI18n } from '../i18n';
import { openAssistant } from './chat/assistantBus';
import Logo from './Logo';

export default function SiteFooter() {
  const { user } = useAuth();
  const { t } = useI18n();
  const isStaff = user && STAFF_ROLES.includes(user.role);
  const isAdmin = user && ADMIN_ROLES.includes(user.role);

  return (
    <footer className="footer footer--brand">
      <div className="container footer__grid">
        <div className="footer__brand">
          <Link to={user ? HOME_AUTH : '/'} aria-label={APP_NAME}>
            <Logo />
          </Link>
          <p>{t('footer.mission')}</p>
        </div>

        <nav className="footer__col" aria-label={t('footer.platform')}>
          <h3>{t('footer.platform')}</h3>
          <ul>
            <li><Link to="/courses">{t('footer.academy')}</Link></li>
            {user && <li><Link to="/practice">{t('nav.practice')}</Link></li>}
            {user && <li><Link to="/analytics">{t('nav.analytics')}</Link></li>}
            <li><Link to={user ? '/about' : '/'}>{t('nav.about')}</Link></li>
            {isStaff && <li><Link to="/studio">{t('footer.studioLink')}</Link></li>}
            {isAdmin && <li><Link to="/admin/users">{t('nav.admin')}</Link></li>}
            <li>
              <button type="button" className="footer__linkbtn" onClick={openAssistant}>
                {t('nav.assistant')} Qolqanat
              </button>
            </li>
          </ul>
        </nav>

        <nav className="footer__col" aria-label={t('footer.account')}>
          <h3>{t('footer.account')}</h3>
          <ul>
            {user ? (
              <>
                <li><Link to="/profile">{t('nav.profile')}</Link></li>
                <li><Link to="/profile?tab=security">{t('profile.tabSecurity')}</Link></li>
                <li><Link to="/profile?tab=email">{t('footer.verifyEmail')}</Link></li>
              </>
            ) : (
              <>
                <li><Link to="/login">{t('nav.login')}</Link></li>
                <li><Link to="/register">{t('nav.register')}</Link></li>
              </>
            )}
          </ul>
        </nav>
      </div>
      <div className="container footer__bottom">
        <span>© {new Date().getFullYear()} {APP_NAME} — {t('footer.tagline')}</span>
        <span>{t('footer.a11yNote')}</span>
      </div>
    </footer>
  );
}
