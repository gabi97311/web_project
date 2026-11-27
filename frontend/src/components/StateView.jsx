import { useI18n } from '../i18n';
import Splash from './Splash';

export default function StateView({ loading, error, onRetry, skeleton, children }) {
  const { t } = useI18n();
  if (loading) return skeleton || <Splash />;
  if (error) {
    return (
      <div className="container state">
        <p className="alert" role="alert">{error.message}</p>
        {onRetry && <button type="button" className="btn btn--ghost btn--sm" onClick={onRetry}>{t('common.retry')}</button>}
      </div>
    );
  }
  return children;
}
