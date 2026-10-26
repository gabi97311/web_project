import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import AuthLayout from '../components/AuthLayout';
import Field from '../components/Field';
import { validateLogin } from '../validation';

export default function Login() {
  const { login } = useAuth();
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
      await login(values.username.trim(), values.password);
      navigate('/', { replace: true });
    } catch (err) {
      setFormError(err.status === 401 ? 'Неверное имя пользователя или пароль.' : err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Вход"
      subtitle="Введите данные, с которыми вы регистрировались."
      footer={<>Нет аккаунта? <Link to="/register">Зарегистрироваться</Link></>}
    >
      {notice && <p className="alert alert--ok" role="status">{notice}</p>}
      {formError && <p className="alert" role="alert">{formError}</p>}

      <form onSubmit={onSubmit} noValidate>
        <Field
          label="Имя пользователя"
          name="username"
          autoComplete="username"
          autoFocus
          value={values.username}
          onChange={onChange}
          error={errors.username}
        />
        <Field
          label="Пароль"
          name="password"
          type="password"
          autoComplete="current-password"
          value={values.password}
          onChange={onChange}
          error={errors.password}
        />
        <button className="btn btn--primary" type="submit" disabled={submitting}>
          {submitting ? 'Входим…' : 'Войти'}
        </button>
      </form>
    </AuthLayout>
  );
}
