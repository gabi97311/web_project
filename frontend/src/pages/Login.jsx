import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { useI18n } from '../i18n';
import { postAuthPath } from '../routes';
import AuthLayout from '../components/AuthLayout';
import Field from '../components/Field';
import { validateLogin } from '../validation';

export default function Login() {
  const { login, completeLogin2fa } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();

  const [values, setValues] = useState({ username: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Step 2: 2FA (TOTP) challenge
  const [challengeToken, setChallengeToken] = useState('');
  const [totpCode, setTotpCode] = useState('');

  const notice = location.state?.notice;

  const onChange = (e) => {
    const { name, value } = e.target;
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((er) => ({ ...er, [name]: undefined }));
    setFormError('');
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const found = validateLogin(values);
    setErrors(found);
    if (Object.keys(found).length) return;

    setSubmitting(true);
    setFormError('');
    try {
      const result = await login(values.username.trim(), values.password);
      if (result.requires_2fa) {
        setChallengeToken(result.challenge_token);
        setTotpCode('');
      } else {
        navigate(postAuthPath(result.user, location), { replace: true, state: location.state });
      }
    } catch (err) {
      setFormError(err.status === 401 ? t('auth.badCredentials') : err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const onSubmit2fa = async (e) => {
    e.preventDefault();
    const clean = totpCode.replace(/[\s-]/g, '');
    if (!/^\d{6}$/.test(clean)) {
      setFormError(t('mfa.totpCodeInvalid'));
      return;
    }

    setSubmitting(true);
    setFormError('');
    try {
      const me = await completeLogin2fa(challengeToken, clean);
      navigate(postAuthPath(me, location), { replace: true, state: location.state });
    } catch (err) {
      setFormError(err.message || t('mfa.totpWrongOrExpired'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title={challengeToken ? t('mfa.login2faTitle') : t('auth.loginTitle')}
      switchText={t('auth.noAccount')}
      switchLink={t('nav.register')}
      switchTo="/register"
    >
      {notice && !challengeToken && <p className="alert alert--ok" role="status">{notice}</p>}
      {formError && <p className="alert" role="alert">{formError}</p>}

      {!challengeToken ? (
        <form onSubmit={onSubmit} noValidate>
          <Field
            label={t('auth.username')}
            name="username"
            autoComplete="username"
            autoFocus
            value={values.username}
            onChange={onChange}
            error={errors.username}
          />
          <Field
            label={t('auth.password')}
            name="password"
            type="password"
            autoComplete="current-password"
            value={values.password}
            onChange={onChange}
            error={errors.password}
          />
          <p className="field__hint">{t('auth.forgotHint')}</p>
          <div className="auth__actions">
            <button className="btn btn--solid btn--block" type="submit" disabled={submitting}>
              {submitting ? t('auth.loggingIn') : t('nav.login')}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={onSubmit2fa} noValidate>
          <p className="vform__text">{t('mfa.login2faDesc')}</p>
          <Field
            label={t('mfa.totpCodeLabel')}
            name="totp_code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            autoFocus
            value={totpCode}
            onChange={(e) => {
              setTotpCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6));
              setFormError('');
            }}
            hint={t('mfa.totpCodeHint')}
          />
          <div className="auth__actions mfa-login-actions">
            <button className="btn btn--solid btn--block" type="submit" disabled={submitting}>
              {submitting ? t('mfa.verifying') : t('mfa.confirmLogin')}
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--block"
              disabled={submitting}
              onClick={() => {
                setChallengeToken('');
                setTotpCode('');
                setFormError('');
              }}
            >
              {t('mfa.backToPassword')}
            </button>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
