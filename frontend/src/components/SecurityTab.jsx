import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import { createBiometricPasskey, isWebAuthnSupported } from '../webauthn';
import Field from './Field';
import Icon from './Icon';
import { useToast } from './ToastContext';

function formatShortDate(value, locale) {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? '—'
    : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(d);
}

export default function SecurityTab({ refreshUser }) {
  const { t, locale } = useI18n();
  const toast = useToast();

  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // TOTP setup state
  const [setupData, setSetupData] = useState(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpBusy, setTotpBusy] = useState(false);

  // TOTP disable state
  const [showDisable, setShowDisable] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');
  const [disableCode, setDisableCode] = useState('');

  // Biometric WebAuthn state
  const [deviceName, setDeviceName] = useState('');
  const [bioBusy, setBioBusy] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.mfaStatus();
      setStatus(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleStartSetup = async () => {
    setTotpBusy(true);
    setError('');
    try {
      const data = await api.setup2fa();
      setSetupData(data);
      setTotpCode('');
    } catch (err) {
      setError(err.message);
    } finally {
      setTotpBusy(false);
    }
  };

  const handleEnableTotp = async (e) => {
    e.preventDefault();
    const clean = totpCode.replace(/[\s-]/g, '');
    if (!/^\d{6}$/.test(clean)) {
      setError(t('mfa.totpCodeInvalid'));
      return;
    }
    setTotpBusy(true);
    setError('');
    try {
      await api.enable2fa(clean);
      setSetupData(null);
      setTotpCode('');
      await Promise.all([loadStatus(), refreshUser()]);
      toast.ok(t('mfa.totpEnabledToast'));
    } catch (err) {
      setError(err.message);
    } finally {
      setTotpBusy(false);
    }
  };

  const handleDisableTotp = async (e) => {
    e.preventDefault();
    setTotpBusy(true);
    setError('');
    try {
      await api.disable2fa({
        password: disablePassword,
        code: disableCode.replace(/[\s-]/g, ''),
      });
      setShowDisable(false);
      setDisablePassword('');
      setDisableCode('');
      await Promise.all([loadStatus(), refreshUser()]);
      toast.info(t('mfa.totpDisabledToast'));
    } catch (err) {
      setError(err.message);
    } finally {
      setTotpBusy(false);
    }
  };

  const handleRegisterBiometric = async () => {
    if (!isWebAuthnSupported()) {
      setError(t('mfa.webauthnUnsupported'));
      return;
    }
    setBioBusy(true);
    setError('');
    try {
      const options = await api.webauthnRegisterOptions();
      const credential = await createBiometricPasskey(options);
      await api.webauthnRegisterVerify({
        credential,
        device_name: deviceName.trim() || undefined,
      });
      setDeviceName('');
      await loadStatus();
      toast.ok(t('mfa.bioRegisteredToast'));
    } catch (err) {
      setError(err.message);
    } finally {
      setBioBusy(false);
    }
  };

  const handleDeleteBiometric = async (credId) => {
    setBioBusy(true);
    setError('');
    try {
      await api.webauthnDeleteCredential(credId);
      await loadStatus();
      toast.info(t('mfa.bioRemovedToast'));
    } catch (err) {
      setError(err.message);
    } finally {
      setBioBusy(false);
    }
  };

  if (loading && !status) {
    return <p className="vform__text">{t('mfa.loadingStatus')}</p>;
  }

  return (
    <div className="mfa-sec">
      {error && <p className="alert" role="alert">{error}</p>}

      {status && (
        <div className={`mfa-banner ${status.three_fa_ready ? 'is-ready' : ''}`} role="status">
          <Icon name="shield" size={20} />
          <div>
            <strong>{status.three_fa_ready ? t('mfa.threeFaReadyTitle') : t('mfa.threeFaSetupTitle')}</strong>
            <p>{status.three_fa_ready ? t('mfa.threeFaReadyDesc') : t('mfa.threeFaSetupDesc')}</p>
          </div>
        </div>
      )}

      {/* Factor 2: TOTP 2FA */}
      <section className="mfa-card" aria-labelledby="mfa-totp-heading">
        <div className="mfa-card__head">
          <div>
            <h3 id="mfa-totp-heading">2FA · {t('mfa.factor2Label')}</h3>
            <p className="mfa-card__sub">{t('mfa.totpDesc')}</p>
          </div>
          <span className={`admin-pill ${status?.totp_enabled ? 'is-ok' : 'is-off'}`}>
            {status?.totp_enabled ? t('mfa.statusOn') : t('mfa.statusOff')}
          </span>
        </div>

        {!status?.totp_enabled ? (
          !setupData ? (
            <button type="button" className="btn btn--solid btn--sm" disabled={totpBusy} onClick={handleStartSetup}>
              {t('mfa.setupTotpBtn')}
            </button>
          ) : (
            <div className="mfa-qr-box">
              <div className="mfa-qr-box__grid">
                <img
                  src={setupData.qr_svg_data_url}
                  alt={t('mfa.qrAlt')}
                  className="mfa-qr-img"
                  width="180"
                  height="180"
                />
                <div className="mfa-qr-box__info">
                  <p>{t('mfa.qrInstructions')}</p>
                  <p className="mfa-secret">
                    <span>{t('mfa.manualKey')}:</span> <code>{setupData.secret}</code>
                  </p>
                </div>
              </div>
              <form onSubmit={handleEnableTotp} className="mfa-inline-form" noValidate>
                <Field
                  label={t('mfa.totpCodeLabel')}
                  name="enable_totp_code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                  hint={t('mfa.totpCodeHint')}
                />
                <div className="mfa-inline-form__actions">
                  <button type="submit" className="btn btn--solid btn--sm" disabled={totpBusy}>
                    {totpBusy ? t('mfa.verifying') : t('mfa.enableTotpBtn')}
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--sm"
                    disabled={totpBusy}
                    onClick={() => setSetupData(null)}
                  >
                    {t('mfa.cancel')}
                  </button>
                </div>
              </form>
            </div>
          )
        ) : !showDisable ? (
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={() => setShowDisable(true)}
          >
            {t('mfa.disableTotpBtn')}
          </button>
        ) : (
          <form onSubmit={handleDisableTotp} className="mfa-inline-form" noValidate>
            <Field
              label={t('auth.password')}
              name="disable_totp_password"
              type="password"
              autoComplete="current-password"
              value={disablePassword}
              onChange={(e) => setDisablePassword(e.target.value)}
            />
            <Field
              label={t('mfa.totpCodeLabel')}
              name="disable_totp_code"
              inputMode="numeric"
              maxLength={6}
              value={disableCode}
              onChange={(e) => setDisableCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
            />
            <div className="mfa-inline-form__actions">
              <button type="submit" className="btn btn--solid btn--sm" disabled={totpBusy}>
                {t('mfa.confirmDisableBtn')}
              </button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => setShowDisable(false)}
              >
                {t('mfa.cancel')}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Factor 3: WebAuthn Biometrics */}
      <section className="mfa-card" aria-labelledby="mfa-bio-heading">
        <div className="mfa-card__head">
          <div>
            <h3 id="mfa-bio-heading">3FA · {t('mfa.factor3Label')}</h3>
            <p className="mfa-card__sub">{t('mfa.bioDesc')}</p>
          </div>
          <span className={`admin-pill ${status?.biometric_enabled ? 'is-ok' : 'is-off'}`}>
            {status?.biometric_enabled ? t('mfa.statusOn') : t('mfa.statusOff')}
          </span>
        </div>

        <p className="mfa-privacy">{t('mfa.bioPrivacyNote')}</p>

        {status?.credentials?.length > 0 && (
          <ul className="mfa-cred-list">
            {status.credentials.map((cred) => (
              <li key={cred.id} className="mfa-cred">
                <div>
                  <strong>{cred.device_name}</strong>
                  <span>
                    {t('mfa.addedAt')}: {formatShortDate(cred.created_at, locale)}
                    {cred.last_used_at && ` · ${t('mfa.lastUsed')}: ${formatShortDate(cred.last_used_at, locale)}`}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  disabled={bioBusy}
                  onClick={() => handleDeleteBiometric(cred.id)}
                >
                  <Icon name="trash" size={15} /> {t('mfa.removeDevice')}
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="mfa-bio-add">
          <Field
            label={t('mfa.deviceNameLabel')}
            name="webauthn_device_name"
            optional
            placeholder={t('mfa.deviceNamePlaceholder')}
            value={deviceName}
            onChange={(e) => setDeviceName(e.target.value)}
          />
          <button
            type="button"
            className="btn btn--solid btn--sm"
            disabled={bioBusy}
            onClick={handleRegisterBiometric}
          >
            <Icon name="shield" size={16} />{' '}
            {bioBusy ? t('mfa.waitingBiometrics') : t('mfa.addBiometricBtn')}
          </button>
        </div>
      </section>
    </div>
  );
}
