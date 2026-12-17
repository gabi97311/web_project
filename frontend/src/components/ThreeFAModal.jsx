import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { useI18n } from '../i18n';
import { isWebAuthnSupported, verifyBiometricAssertion } from '../webauthn';
import Field from './Field';
import Icon from './Icon';

/**
 * Reusable 3FA modal requiring all three independent factors before a sensitive action:
 * 1. Knowledge factor (password)
 * 2. Possession factor (6-digit TOTP from authenticator app)
 * 3. Biometric factor (real WebAuthn Face/Fingerprint check on the user's device)
 */
export default function ThreeFAModal({ open, action, actionDescription, onClose, onConfirmed }) {
  const { t } = useI18n();
  const dialogRef = useRef(null);
  useDialogFocus(open, dialogRef);
  const [status, setStatus] = useState(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setPassword('');
    setTotpCode('');
    setError('');
    setLoadingStatus(true);
    api
      .mfaStatus()
      .then((data) => {
        if (!cancelled) setStatus(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingStatus(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onClose]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!password) {
      setError(t('mfa.errEnterPassword'));
      return;
    }
    const cleanCode = totpCode.replace(/[\s-]/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      setError(t('mfa.totpCodeInvalid'));
      return;
    }
    if (!isWebAuthnSupported()) {
      setError(t('mfa.webauthnUnsupported'));
      return;
    }

    setSubmitting(true);
    try {
      // Request fresh biometric WebAuthn challenge from server
      const options = await api.threeFaChallenge(action);
      // Prompt real device biometrics (Face ID / Touch ID / Windows Hello)
      const assertion = await verifyBiometricAssertion(options);
      // Verify all 3 factors together on the server -> receive single-use 3FA grant token
      const result = await api.threeFaVerify({
        action,
        password,
        totp_code: cleanCode,
        webauthn_credential: assertion,
      });
      await onConfirmed(result.three_fa_token);
      onClose?.();
    } catch (err) {
      setError(err?.message || t('mfa.threeFaFailed'));
    } finally {
      setSubmitting(false);
    }
  };

  const notReady = status && !status.three_fa_ready;

  return (
    <div
      className="mfa-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        className="mfa-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="threefa-title"
      >
        <div className="mfa-dialog__head">
          <div className="mfa-dialog__title">
            <Icon name="shield" size={22} />
            <h2 id="threefa-title">{t('mfa.threeFaTitle')}</h2>
          </div>
          <button
            type="button"
            className="mfa-dialog__close"
            aria-label={t('nav.closeMenu')}
            disabled={submitting}
            onClick={onClose}
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        {actionDescription && <p className="mfa-dialog__desc">{actionDescription}</p>}
        {error && <p className="alert" role="alert">{error}</p>}

        {loadingStatus ? (
          <p className="mfa-dialog__loading">{t('mfa.loadingStatus')}</p>
        ) : notReady ? (
          <div className="mfa-not-ready">
            <p>{t('mfa.threeFaNotReady')}</p>
            <ul className="mfa-checklist">
              <li className="is-ok">✓ {t('mfa.factor1Label')}</li>
              <li className={status.totp_enabled ? 'is-ok' : 'is-miss'}>
                {status.totp_enabled ? '✓' : '✗'} {t('mfa.factor2Label')}
              </li>
              <li className={status.biometric_enabled ? 'is-ok' : 'is-miss'}>
                {status.biometric_enabled ? '✓' : '✗'} {t('mfa.factor3Label')}
              </li>
            </ul>
            <div className="mfa-dialog__actions">
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                {t('mfa.cancel')}
              </button>
              <Link to="/profile?tab=security" className="btn btn--solid" onClick={onClose}>
                {t('mfa.goToSecurity')}
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mfa-form" noValidate>
            <ol className="mfa-factors-bar" aria-label={t('mfa.threeFaTitle')}>
              <li>1. {t('mfa.factor1Short')}</li>
              <li>2. {t('mfa.factor2Short')}</li>
              <li>3. {t('mfa.factor3Short')}</li>
            </ol>

            <Field
              label={`1. ${t('mfa.factor1Label')}`}
              name="threefa_password"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError('');
              }}
            />

            <Field
              label={`2. ${t('mfa.factor2Label')}`}
              name="threefa_totp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={totpCode}
              onChange={(e) => {
                setTotpCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6));
                setError('');
              }}
              hint={t('mfa.totpCodeHint')}
            />

            <div className="mfa-bio-box">
              <strong>3. {t('mfa.factor3Label')}</strong>
              <p>{t('mfa.bioStepHint')}</p>
            </div>

            <div className="mfa-dialog__actions">
              <button type="button" className="btn btn--ghost" disabled={submitting} onClick={onClose}>
                {t('mfa.cancel')}
              </button>
              <button type="submit" className="btn btn--solid" disabled={submitting}>
                <Icon name="shield" size={16} />{' '}
                {submitting ? t('mfa.verifying3fa') : t('mfa.confirm3faBtn')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
