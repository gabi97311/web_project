import { useState } from 'react';
import { useAuth } from '../AuthContext';
import { APP_NAME } from '../config';

const ROLE_LABELS = {
  student: 'Студент',
  instructor: 'Преподаватель',
  admin: 'Администратор',
};

const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeStyle: 'short' });

function formatDate(value) {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : dateFormat.format(d);
}

function initials(user) {
  const source = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username;
  return source
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}

export default function Profile() {
  const { user, logout } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ');

  const onLogout = async () => {
    setLeaving(true);
    await logout();
  };

  return (
    <div className="shell">
      <header className="topbar">
        <span className="topbar__brand">{APP_NAME}</span>
        <button className="btn btn--ghost" onClick={onLogout} disabled={leaving}>
          {leaving ? 'Выходим…' : 'Выйти'}
        </button>
      </header>

      <main className="profile">
        <section className="profile__card" aria-labelledby="profile-name">
          <div className="profile__head">
            <div className="avatar" aria-hidden="true">
              {user.avatar_url && !imgFailed ? (
                <img src={user.avatar_url} alt="" onError={() => setImgFailed(true)} />
              ) : (
                initials(user)
              )}
            </div>
            <div className="profile__id">
              <h1 id="profile-name">{fullName || user.username}</h1>
              <p className="profile__username">@{user.username}</p>
            </div>
            <span className="badge">{ROLE_LABELS[user.role] ?? user.role}</span>
          </div>

          <dl className="facts">
            <div>
              <dt>Email</dt>
              <dd>{user.email}</dd>
            </div>
            <div>
              <dt>Статус аккаунта</dt>
              <dd>{user.is_active ? 'Активен' : 'Заблокирован'}</dd>
            </div>
            <div>
              <dt>Подтверждение email</dt>
              <dd>{user.is_verified ? 'Подтверждён' : 'Не подтверждён'}</dd>
            </div>
            <div>
              <dt>Дата регистрации</dt>
              <dd>{formatDate(user.created_at)}</dd>
            </div>
            <div>
              <dt>Последнее изменение</dt>
              <dd>{formatDate(user.updated_at)}</dd>
            </div>
          </dl>
        </section>
      </main>
    </div>
  );
}
