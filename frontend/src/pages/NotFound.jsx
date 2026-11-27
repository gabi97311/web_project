import { Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { HOME_AUTH } from '../config';
import { useI18n } from '../i18n';
import Icon from '../components/Icon';

export default function NotFound() {
  const { user } = useAuth();
  const { t } = useI18n();
  const homePath = user ? HOME_AUTH : '/';
  const homeLabel = user ? t('common.goCourses') : t('common.goHome');

  return (
    <main id="main-content" className="container notfound">
      <div className="notfound__card">
        <span className="notfound__code" aria-hidden="true">404</span>
        <h1>{t('common.notFoundTitle')}</h1>
        <p>{t('common.notFoundDesc')}</p>
        <div className="notfound__actions">
          <Link to={homePath} className="btn btn--solid">
            <Icon name="arrowLeft" size={18} /> {homeLabel}
          </Link>
          <Link to="/courses" className="btn btn--ghost">
            {t('common.catalog')}
          </Link>
        </div>
      </div>
    </main>
  );
}
