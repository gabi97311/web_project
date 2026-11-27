import { useEffect, useRef } from 'react';
import { useA11y } from '../A11yContext';
import { useI18n } from '../i18n';
import Icon from './Icon';

export default function A11yMenu() {
  const { highContrast, largeFont, reduceMotion, toggleContrast, toggleLargeFont, toggleReduceMotion, reset } = useA11y();
  const { t } = useI18n();
  const ref = useRef(null);
  const activeCount = (highContrast ? 1 : 0) + (largeFont ? 1 : 0) + (reduceMotion ? 1 : 0);

  useEffect(() => {
    const close = () => {
      if (ref.current) ref.current.open = false;
    };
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

  return (
    <details className="a11ymenu" ref={ref}>
      <summary
        className={`a11ymenu__btn ${activeCount ? 'is-active' : ''}`}
        aria-label={t('a11y.btnTitle')}
        title={t('a11y.btnTitle')}
      >
        <Icon name="contrast" size={18} />
        <span className="a11ymenu__label">Аа</span>
        {activeCount > 0 && <span className="a11ymenu__badge" aria-hidden="true">{activeCount}</span>}
      </summary>
      <div className="a11ymenu__panel" role="group" aria-label={t('a11y.title')}>
        <p className="a11ymenu__title">{t('a11y.title')}</p>
        <button
          type="button"
          className={`a11ymenu__opt ${highContrast ? 'is-on' : ''}`}
          aria-pressed={highContrast}
          onClick={toggleContrast}
        >
          <span>{t('a11y.contrast')}</span>
          <span className="a11ymenu__state">{highContrast ? t('a11y.on') : t('a11y.off')}</span>
        </button>
        <button
          type="button"
          className={`a11ymenu__opt ${largeFont ? 'is-on' : ''}`}
          aria-pressed={largeFont}
          onClick={toggleLargeFont}
        >
          <span>{t('a11y.largeFont')}</span>
          <span className="a11ymenu__state">{largeFont ? t('a11y.on') : t('a11y.off')}</span>
        </button>
        <button
          type="button"
          className={`a11ymenu__opt ${reduceMotion ? 'is-on' : ''}`}
          aria-pressed={reduceMotion}
          onClick={toggleReduceMotion}
        >
          <span>{t('a11y.reduceMotion')}</span>
          <span className="a11ymenu__state">{reduceMotion ? t('a11y.on') : t('a11y.off')}</span>
        </button>
        {activeCount > 0 && (
          <button type="button" className="a11ymenu__reset" onClick={reset}>
            {t('a11y.reset')}
          </button>
        )}
      </div>
    </details>
  );
}
