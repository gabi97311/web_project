import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';
import Icon from './Icon';
import LangSwitch from './LangSwitch';
import Logo from './Logo';

const SOCIALS = ['Google', 'Facebook', 'Apple', 'GitHub'];
// Скрываем блок соцвхода до реального подключения OAuth на бэкенде (AUTH-003).
const SHOW_SOCIAL_AUTH = false;

export default function AuthLayout({ title, switchText, switchLink, switchTo, children }) {
  const { t } = useI18n();
  return (
    <div className="auth mesh-hero">
      <div className="auth__bar">
        <Link to="/" className="btn btn--outline-light btn--sm">
          <Icon name="arrowLeft" size={18} /> {t('nav.home')}
        </Link>
        <LangSwitch />
      </div>
      <main id="main-content" className="auth__card">
        <Link to="/" className="auth__logo" aria-label="Qolqanat">
          <Logo tone="dark" />
        </Link>
        <h1 className="auth__title">{title}</h1>

        {children}

        <p className="auth__switch">
          {switchText} <Link to={switchTo}>{switchLink}</Link>
        </p>

        {SHOW_SOCIAL_AUTH && (
          <div className="auth__soon">
            <span className="dev-pill dev-pill--soon">{t('common.inDev')}</span>
            <p>{t('auth.socialSoon')}</p>
            <div className="auth__chips">
              {SOCIALS.map((name) => (
                <button key={name} type="button" className="btn btn--ghost btn--sm" disabled>
                  {name}
                </button>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
