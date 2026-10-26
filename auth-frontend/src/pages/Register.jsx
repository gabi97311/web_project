import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import AuthLayout from '../components/AuthLayout';
import Field from '../components/Field';
import { validateRegister } from '../validation';

const INITIAL = {
  username: '',
  email: '',
  first_name: '',
  last_name: '',
  password: '',
  confirm: '',
};

export default function Register() {
  const { register, login } = useAuth();
  const navigate = useNavigate();

  const [values, setValues] = useState(INITIAL);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onChange = (e) => {
    const { name, value } = e.target;
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((er) => ({ ...er, [name]: undefined }));
    setFormError('');
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const found = validateRegister(values);
    setErrors(found);
    if (Object.keys(found).length) return;

    const username = values.username.trim();
    const payload = {
      username,
      email: values.email.trim(),
      password: values.password,
    };
    if (values.first_name.trim()) payload.first_name = values.first_name.trim();
    if (values.last_name.trim()) payload.last_name = values.last_name.trim();

    setSubmitting(true);
    setFormError('');
    try {
      await register(payload);
    } catch (err) {
      if (err.status === 409) {
        setErrors({ username: 'Это имя пользователя уже занято' });
      } else {
        setErrors(err.fields || {});
        setFormError(err.message);
      }
      setSubmitting(false);
      return;
    }

    // Аккаунт создан — сразу входим.
    try {
      await login(username, values.password);
      navigate('/', { replace: true });
    } catch {
      navigate('/login', { replace: true, state: { notice: 'Аккаунт создан. Теперь войдите.' } });
    }
  };

  return (
    <AuthLayout
      title="Создать аккаунт"
      subtitle="Займёт меньше минуты."
      footer={<>Уже есть аккаунт? <Link to="/login">Войти</Link></>}
    >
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
          hint="От 3 до 50 символов"
        />
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={values.email}
          onChange={onChange}
          error={errors.email}
        />
        <div className="field-row">
          <Field
            label="Имя"
            name="first_name"
            optional
            autoComplete="given-name"
            value={values.first_name}
            onChange={onChange}
            error={errors.first_name}
          />
          <Field
            label="Фамилия"
            name="last_name"
            optional
            autoComplete="family-name"
            value={values.last_name}
            onChange={onChange}
            error={errors.last_name}
          />
        </div>
        <Field
          label="Пароль"
          name="password"
          type="password"
          autoComplete="new-password"
          value={values.password}
          onChange={onChange}
          error={errors.password}
          hint="Не короче 8 символов"
        />
        <Field
          label="Повторите пароль"
          name="confirm"
          type="password"
          autoComplete="new-password"
          value={values.confirm}
          onChange={onChange}
          error={errors.confirm}
        />
        <button className="btn btn--primary" type="submit" disabled={submitting}>
          {submitting ? 'Создаём аккаунт…' : 'Создать аккаунт'}
        </button>
      </form>
    </AuthLayout>
  );
}
