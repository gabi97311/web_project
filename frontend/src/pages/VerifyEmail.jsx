import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { afterAuthPath } from '../routes';
import { validateEmail } from '../validation';
import AuthLayout from '../components/AuthLayout';
import Field from '../components/Field';
import Splash from '../components/Splash';
import VerifyCodeForm from '../components/VerifyCodeForm';

/**
 * /verify-email — подтверждение почты кодом отдельно от регистрации. Три случая:
 *  1) вошёл, но почта не подтверждена  → email берём из профиля, код отправляем сразу;
 *  2) гость пришёл со ссылкой «Confirm your email» (email в state) → то же самое;
 *  3) гость без email (закрыл вкладку после регистрации) → сначала спрашиваем email.
 * Бэкенд (/auth/send-code, /auth/verify-code) не требует авторизации, поэтому подтвердить можно и без входа.
 */
export default function VerifyEmail() {
  const { user, loading, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [guestEmail, setGuestEmail] = useState(location.state?.email || '');
  const [step, setStep] = useState(location.state?.email ? 'code' : 'email');
  const [emailInput, setEmailInput] = useState(location.state?.email || '');
  const [emailError, setEmailError] = useState('');

  if (loading) return <Splash />;
  if (user?.is_verified) return <Navigate to={afterAuthPath(location)} replace />;

  const email = user ? user.email : guestEmail;

  const onVerified = async () => {
    if (user) {
      try {
        await refreshUser(); // is_verified = true → страница сама редиректнет
        return;
      } catch {
        /* профиль не прочитался — пусть войдёт заново */
      }
    }
    navigate('/login', { replace: true, state: { notice: 'Почта подтверждена. Теперь войдите в аккаунт.' } });
  };

  const onEmailSubmit = (e) => {
    e.preventDefault();
    const problem = validateEmail(emailInput);
    setEmailError(problem);
    if (problem) return;
    setGuestEmail(emailInput.trim());
    setStep('code');
  };

  const onSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <AuthLayout
      title="Подтверждение почты"
      switchText="Уже подтвердили?"
      switchLink="Войти"
      switchTo="/login"
    >
      {user || step === 'code' ? (
        <>
          <VerifyCodeForm key={email} email={email} autoSend onVerified={onVerified} />
          {user ? (
            <button type="button" className="linkbtn" onClick={onSignOut}>
              Войти под другим аккаунтом
            </button>
          ) : (
            <button type="button" className="linkbtn" onClick={() => setStep('email')}>
              Указать другой email
            </button>
          )}
        </>
      ) : (
        <form onSubmit={onEmailSubmit} noValidate>
          <p className="auth__text">Введите email, с которым вы регистрировались, — мы отправим код.</p>
          <Field
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            autoFocus
            value={emailInput}
            onChange={(e) => {
              setEmailInput(e.target.value);
              setEmailError('');
            }}
            error={emailError}
          />
          <div className="auth__actions"><button className="btn btn--solid btn--block" type="submit">Отправить код</button></div>
        </form>
      )}
    </AuthLayout>
  );
}
