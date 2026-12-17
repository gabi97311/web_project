import { useEffect, useRef } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import Icon from './Icon';

/**
 * Доступный модальный диалог подтверждения (замена window.confirm).
 */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Подтвердить',
  cancelLabel = 'Отмена',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}) {
  const cancelRef = useRef(null);
  const dialogRef = useRef(null);
  useDialogFocus(open, dialogRef);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) onCancel?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onCancel]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel?.();
      }}
    >
      <div
        ref={dialogRef}
        className="modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-desc"
      >
        <div className="modal__head">
          <span className={`modal__icon ${danger ? 'modal__icon--danger' : ''}`} aria-hidden="true">
            <Icon name={danger ? 'alert' : 'info'} size={22} />
          </span>
          <h2 id="confirm-title">{title}</h2>
        </div>
        <p id="confirm-desc" className="modal__desc">{message}</p>
        <div className="modal__actions">
          <button
            ref={cancelRef}
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={onCancel}
            disabled={busy}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn btn--sm ${danger ? 'btn--danger-solid' : 'btn--solid'}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Выполняем…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
