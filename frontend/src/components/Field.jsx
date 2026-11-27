import { useId, useState } from 'react';
import { useI18n } from '../i18n';

// Поле формы: подпись всегда видна над полем (не placeholder). Ошибка и подсказка связаны через aria-describedby.
export default function Field({
  label,
  error,
  hint,
  optional = false,
  type = 'text',
  multiline = false,
  ...inputProps
}) {
  const { t } = useI18n();
  const id = useId();
  const [shown, setShown] = useState(false);
  const isPassword = type === 'password';
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;
  const common = {
    id,
    'aria-invalid': error ? 'true' : undefined,
    'aria-describedby': describedBy,
    ...inputProps,
  };

  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {optional && <span className="field__optional"> {t('auth.optional')}</span>}
      </label>
      <div className="field__control">
        {multiline ? (
          <textarea rows={5} {...common} />
        ) : (
          <input type={isPassword && shown ? 'text' : type} {...common} />
        )}
        {isPassword && (
          <button type="button" className="field__toggle" onClick={() => setShown((s) => !s)} aria-pressed={shown}>
            {shown ? t('auth.hide') : t('auth.show')}
          </button>
        )}
      </div>
      {error && <p className="field__error" id={`${id}-error`}>{error}</p>}
      {hint && <p className="field__hint" id={`${id}-hint`}>{hint}</p>}
    </div>
  );
}
