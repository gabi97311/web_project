import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { VERIFY_PATH } from '../config';
import { useI18n } from '../i18n';
import { afterAuthPath } from '../routes';
import AuthLayout from '../components/AuthLayout';
import Field from '../components/Field';
import VerifyCodeForm from '../components/VerifyCodeForm';
import { validateRegister } from '../validation';

const INITIAL = {
  username: '',
  email: '',
  password: '',
  confirm: '',
};

export default function Register() {
  const { register, login } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();

  const [values, setValues] = useState(INITIAL);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [verifyHint, setVerifyHint] = useState(false); // показать ссылку «подтвердить почту»
  const [submitting, setSubmitting] = useState(false);
  const [step, setStep] = useState('form'); // 'form' | 'verify'

  const onChange = (e) => {
    const { name, value } = e.target;
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((er) => ({ ...er, [name]: undefined }));
    setFormError('');
    setVerifyHint(false);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const found = validateRegister(values);
    setErrors(found);
    if (Object.keys(found).length) return;

    const username = values.username.trim();
    const email = values.email.trim();

    setSubmitting(true);
    setFormError('');
    setVerifyHint(false);
    try {
      await register({ username, email, password: values.password });
    } catch (err) {
      if (err.status === 409) {
        // Бэкенд кладёт в detail ровно то значение, которое уже занято (логин или email).
        if (err.detail === email) {
          setErrors({ email: 'Аккаунт с таким email уже существует' });
          setVerifyHint(true); // регистрацию начинали, но почту не подтвердили
        } else {
          setErrors({ username: 'Этот логин уже занят' });
        }
      } else {
        setErrors(err.fields || {});
        setFormError(err.message);
        // 5xx: аккаунт мог создаться, а письмо не уйти — даём путь к повторной отправке кода.
        if (err.status >= 500) setVerifyHint(true);
      }
      setSubmitting(false);
      return;
    }

    // Аккаунт создан, код на почту уже отправил сам /auth/register — просим его ввести.
    setSubmitting(false);
    setStep('verify');
  };

  // Почта подтверждена (или пользователь выбрал «Пропустить пока») — входим, пароль ещё в памяти формы.
  const onVerified = async () => {
    try {
      await login(values.username.trim(), values.password);
      navigate(afterAuthPath(location), { replace: true });
    } catch {
      navigate('/login', { replace: true, state: { notice: 'Почта подтверждена. Теперь войдите в аккаунт.' } });
    }
  };

  const skip = async () => {
    setSubmitting(true);
    await onVerified();
  };

  return (
    <AuthLayout
      title={step === 'verify' ? t('auth.verifyTitle') : t('auth.registerTitle')}
      switchText={t('auth.hasAccount')}
      switchLink={t('nav.login')}
      switchTo="/login"
    >
      {step === 'verify' ? (
        <>
          <VerifyCodeForm
            email={values.email.trim()}
            justSent
            onVerified={onVerified}
            onSkip={skip}
          />
          <p className="auth__text">{t('auth.verifyLater')}</p>
        </>
      ) : (
        <>
          {formError && <p className="alert" role="alert">{formError}</p>}
          {verifyHint && (
            <p className="alert alert--ok" role="status">
              <Link to={VERIFY_PATH} state={{ email: values.email.trim() }}>{t('auth.verifyTitle')}</Link>
            </p>
          )}

          <form onSubmit={onSubmit} noValidate>
            <Field
              label={t('auth.username')}
              hint={t('auth.usernameHint')}
              name="username"
              autoComplete="username"
              autoFocus
              value={values.username}
              onChange={onChange}
              error={errors.username}
            />
            <Field
              label={t('auth.email')}
              name="email"
              type="email"
              autoComplete="email"
              value={values.email}
              onChange={onChange}
              error={errors.email}
            />
            <Field
              label={t('auth.password')}
              hint={t('auth.passwordHint')}
              name="password"
              type="password"
              autoComplete="new-password"
              value={values.password}
              onChange={onChange}
              error={errors.password}
            />
            <Field
              label={t('auth.confirmPassword')}
              name="confirm"
              type="password"
              autoComplete="new-password"
              value={values.confirm}
              onChange={onChange}
              error={errors.confirm}
            />
            <div className="auth__actions">
              <button className="btn btn--solid btn--block" type="submit" disabled={submitting}>
                {submitting ? t('auth.creating') : t('nav.register')}
              </button>
            </div>
          </form>
        </>
      )}
    </AuthLayout>
  );
}
