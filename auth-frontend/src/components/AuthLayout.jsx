import { APP_NAME } from '../config';

export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="auth">
      <aside className="auth__aside">
        <span className="auth__brand">{APP_NAME}</span>
        <p className="auth__statement">Один аккаунт для всех ваших сервисов</p>
      </aside>
      <main className="auth__main">
        <div className="auth__panel">
          <h1>{title}</h1>
          {subtitle && <p className="auth__subtitle">{subtitle}</p>}
          {children}
          {footer && <p className="auth__footer">{footer}</p>}
        </div>
      </main>
    </div>
  );
}
