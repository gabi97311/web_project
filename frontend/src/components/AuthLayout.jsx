import { Link } from 'react-router-dom';
import Icon from './Icon';
import Logo from './Logo';

// Соцсети пока не поддерживаются бэкендом — показываем честно: отключённые кнопки с названиями и пояснением.
const SOCIALS = ['Google', 'Facebook', 'Apple', 'GitHub'];

// Полноэкранный фон бренда, по центру — светлая карточка с формой: чёрный текст на белом читается лучше, чем белый на градиенте.
export default function AuthLayout({ title, switchText, switchLink, switchTo, children }) {
  return (
    <div className="auth aurora">
      <Link to="/" className="btn btn--outline-light btn--sm auth__back">
        <Icon name="arrowLeft" size={18} /> На главную
      </Link>
      <main className="auth__card">
        <Link to="/" className="auth__logo" aria-label="Qolqanat — на главную">
          <Logo tone="dark" />
        </Link>
        <h1 className="auth__title">{title}</h1>

        {children}

        <p className="auth__switch">
          {switchText} <Link to={switchTo}>{switchLink}</Link>
        </p>

        <div className="auth__soon">
          <p>Вход через соцсети пока недоступен — скоро появится.</p>
          <div className="auth__chips">
            {SOCIALS.map((name) => (
              <button key={name} type="button" className="btn btn--ghost btn--sm" disabled aria-label={`${name} — скоро будет доступно`}>
                {name}
              </button>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
