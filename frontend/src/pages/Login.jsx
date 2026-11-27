import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { useI18n } from '../i18n';
import { postAuthPath } from '../routes';
import AuthLayout from '../components/AuthLayout';
import Field from '../components/Field';
import { validateLogin } from '../validation';

export default function Login() {
  const { login } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();

  const [values, setValues] = useState({ username: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
      const me = await login(values.username.trim(), values.password);
      navigate(postAuthPath(me, location), { replace: true, state: location.state });
    } catch (err) {
      setFormError(err.status === 401 ? t('auth.badCredentials') : err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title={t('auth.loginTitle')}
      switchText={t('auth.noAccount')}
      switchLink={t('nav.register')}
      switchTo="/register"
    >
      {notice && <p className="alert alert--ok" role="status">{notice}</p>}
      {formError && <p className="alert" role="alert">{formError}</p>}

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
    </AuthLayout>
  );
}
