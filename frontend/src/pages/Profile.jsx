import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import VerifyCodeForm from '../components/VerifyCodeForm';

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

function EmailTab({ user, refreshUser }) {
  const [done, setDone] = useState(false);

  if (user.is_verified) {
    return (
      <p className="alert alert--ok" role="status">
        {done ? 'Готово! ' : ''}Почта {user.email} подтверждена.
      </p>
    );
  }

  return (
    <>
      <p className="vform__text">
        Подтверждение почты необязательно, но позволит восстановить доступ к аккаунту и получать важные письма.
      </p>
      <div className="vform">
        <VerifyCodeForm
          email={user.email}
          onVerified={async () => {
            setDone(true);
            try {
              await refreshUser(); // is_verified = true → вкладка покажет «подтверждена»
            } catch {
              /* профиль обновится при следующей загрузке страницы */
            }
          }}
        />
      </div>
    </>
  );
}

export default function Profile() {
  const { user, refreshUser } = useAuth();
  const [imgFailed, setImgFailed] = useState(false);
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'email' ? 'email' : 'info';
  const selectTab = (next) => setParams(next === 'email' ? { tab: 'email' } : {}, { replace: true });

  const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ');

  return (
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

        <div className="ptabs" role="tablist" aria-label="Разделы профиля">
          <button
            type="button"
            role="tab"
            id="tab-info"
            aria-selected={tab === 'info'}
            aria-controls="panel-info"
            onClick={() => selectTab('info')}
          >
            Профиль
          </button>
          <button
            type="button"
            role="tab"
            id="tab-email"
            aria-selected={tab === 'email'}
            aria-controls="panel-email"
            onClick={() => selectTab('email')}
          >
            Подтверждение email
            {!user.is_verified && <span className="ptabs__dot" title="Не подтверждена" aria-label="не подтверждена" />}
          </button>
        </div>

        {tab === 'info' ? (
          <div role="tabpanel" id="panel-info" aria-labelledby="tab-info">
          <dl className="facts">
            <div><dt>Email</dt><dd>{user.email}</dd></div>
            <div><dt>Статус аккаунта</dt><dd>{user.is_active ? 'Активен' : 'Заблокирован'}</dd></div>
            <div><dt>Подтверждение email</dt><dd>
              {user.is_verified ? 'Подтверждён' : <>Не подтверждён · <button type="button" className="linkbtn" onClick={() => selectTab('email')}>Подтвердить</button></>}
            </dd></div>
            <div><dt>Дата регистрации</dt><dd>{formatDate(user.created_at)}</dd></div>
            <div><dt>Последнее изменение</dt><dd>{formatDate(user.updated_at)}</dd></div>
          </dl>
          </div>
        ) : (
          <div className="profile__panel" role="tabpanel" id="panel-email" aria-labelledby="tab-email">
            <EmailTab user={user} refreshUser={refreshUser} />
          </div>
        )}
      </section>
    </main>
  );
}
