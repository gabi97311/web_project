import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { useI18n } from '../i18n';
import { getProgress } from '../progress';
import { initials } from '../components/nav';
import Icon from '../components/Icon';
import { ActivityCalendar, LevelCard } from '../components/Sidebar';
import VerifyCodeForm from '../components/VerifyCodeForm';

function formatDate(value, locale) {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? '—'
    : new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' }).format(d);
}

function EmailTab({ user, refreshUser }) {
  const { t } = useI18n();

  if (user.is_verified) {
    return (
      <p className="alert alert--ok" role="status">
        {t('profile.verifiedMsg', { email: user.email })}
      </p>
    );
  }

  return (
    <>
      <p className="vform__text">{t('profile.verifyIntro')}</p>
      <div className="vform">
        <VerifyCodeForm
          email={user.email}
          onVerified={async () => {
            try {
              await refreshUser();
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
  const { t, locale } = useI18n();
  const [imgFailed, setImgFailed] = useState(false);
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'email' ? 'email' : 'info';
  const selectTab = (next) => setParams(next === 'email' ? { tab: 'email' } : {}, { replace: true });

  const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ');
  const progress = getProgress(user.id ?? user.username);
  const lessonsDone = Object.keys(progress).length;

  return (
    <main id="main-content" className="container profile-grid">
      {/* Левая колонка: карточка пользователя (стиль референса) */}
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
          <span className="badge">{t(`roles.${user.role}`) || user.role}</span>
        </div>

        <div className="ptabs" role="tablist" aria-label={t('nav.profile')}>
          <button
            type="button"
            role="tab"
            id="tab-info"
            aria-selected={tab === 'info'}
            aria-controls="panel-info"
            onClick={() => selectTab('info')}
          >
            {t('profile.tabInfo')}
          </button>
          <button
            type="button"
            role="tab"
            id="tab-email"
            aria-selected={tab === 'email'}
            aria-controls="panel-email"
            onClick={() => selectTab('email')}
          >
            {t('profile.tabEmail')}
            {!user.is_verified && <span className="ptabs__dot" title={t('profile.notVerified')} aria-label={t('profile.notVerified')} />}
          </button>
        </div>

        {tab === 'info' ? (
          <div role="tabpanel" id="panel-info" aria-labelledby="tab-info">
            <dl className="facts">
              <div><dt>{t('profile.email')}</dt><dd>{user.email}</dd></div>
              <div><dt>{t('profile.status')}</dt><dd>{user.is_active ? t('profile.active') : t('profile.blocked')}</dd></div>
              <div>
                <dt>{t('profile.tabEmail')}</dt>
                <dd>
                  {user.is_verified ? t('profile.verified') : (
                    <>
                      {t('profile.notVerified')} ·{' '}
                      <button type="button" className="linkbtn" onClick={() => selectTab('email')}>
                        {t('profile.verifyBtn')}
                      </button>
                    </>
                  )}
                </dd>
              </div>
              <div><dt>{t('profile.created')}</dt><dd>{formatDate(user.created_at, locale)}</dd></div>
              <div><dt>{t('profile.updated')}</dt><dd>{formatDate(user.updated_at, locale)}</dd></div>
            </dl>
          </div>
        ) : (
          <div className="profile__panel" role="tabpanel" id="panel-email" aria-labelledby="tab-email">
            <EmailTab user={user} refreshUser={refreshUser} />
          </div>
        )}
      </section>

      {/* Правая колонка: 2 тёмно-синие карточки (Уровень + Модуль перчатки «В разработке») и Календарь */}
      <div className="profile__stats">
        <div className="profile__topcards">
          <LevelCard lessonsDone={lessonsDone} />
          <section className="sooncard" aria-label={t('landing.gloveTitle')}>
            <span className="sooncard__icon" aria-hidden="true"><Icon name="glove" size={28} /></span>
            <span className="sooncard__pill">{t('common.inDev')}</span>
            <h2>{t('landing.gloveTitle')}</h2>
            <p>{t('lesson.gloveDescGeneric')}</p>
          </section>
        </div>
        <div className="profile__calcard">
          <ActivityCalendar progress={progress} />
        </div>
      </div>
    </main>
  );
}
