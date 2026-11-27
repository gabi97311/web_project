import { useI18n } from '../i18n';
import Icon from './Icon';

export default function GloveStatusCard({ gesture, compact = false }) {
  const { t } = useI18n();
  return (
    <aside
      className={`glove-card ${compact ? 'glove-card--compact' : ''}`}
      aria-label={t('lesson.gloveTitle')}
    >
      <div className="glove-card__head">
        <span className="glove-card__icon" aria-hidden="true">
          <Icon name="glove" size={22} />
        </span>
        <div className="glove-card__meta">
          <span className="glove-card__pill">
            <i aria-hidden="true" /> {t('lesson.glovePill')}
          </span>
          <h3>{gesture ? t('lesson.gloveTitle') : t('lesson.gloveTitleGeneric')}</h3>
        </div>
      </div>

      {gesture ? (
        <div className="glove-card__target">
          <span>{t('lesson.gloveTarget')}</span>
          <strong className="glove-card__gesture">«{gesture}»</strong>
        </div>
      ) : null}

      <p className="glove-card__desc">
        {gesture ? t('lesson.gloveDesc') : t('lesson.gloveDescGeneric')}
      </p>
    </aside>
  );
}
