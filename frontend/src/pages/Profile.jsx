import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { onTabListKeyDown } from '../a11yKeys';
import { useAuth } from '../AuthContext';
import { useProgress } from '../hooks/useProgress';
import { useI18n } from '../i18n';
import { initials } from '../components/nav';
import Field from '../components/Field';
import Icon from '../components/Icon';
import SecurityTab from '../components/SecurityTab';
import { ActivityCalendar, LevelCard } from '../components/Sidebar';
import { useToast } from '../components/ToastContext';
import VerifyCodeForm from '../components/VerifyCodeForm';

function formatDate(value, locale) {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? '—'
    : new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' }).format(d);
}

function EditProfileTab({ user, updateProfile, onSaved }) {
  const { t } = useI18n();
  const toast = useToast();
  const [values, setValues] = useState({
    username: user.username || '',
    first_name: user.first_name || '',
    last_name: user.last_name || '',
    avatar_url: user.avatar_url || '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setValues({
      username: user.username || '',
      first_name: user.first_name || '',
      last_name: user.last_name || '',
      avatar_url: user.avatar_url || '',
    });
  }, [user.username, user.first_name, user.last_name, user.avatar_url]);

  const onChange = (e) => {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: undefined }));
    setFormError('');
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    const trimmedUsername = values.username.trim();
    const trimmedAvatar = values.avatar_url.trim();

    if (trimmedUsername.length < 3 || trimmedUsername.length > 50) {
      nextErrors.username = t('profile.errUsername');
    }
    if (trimmedAvatar && !/^https?:\/\//i.test(trimmedAvatar)) {
      nextErrors.avatar_url = t('profile.errAvatarUrl');
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSaving(true);
    setFormError('');
    try {
      await updateProfile({
        username: trimmedUsername,
        first_name: values.first_name.trim(),
        last_name: values.last_name.trim(),
        avatar_url: trimmedAvatar,
      });
      toast.ok(t('profile.savedToast'));
      onSaved?.();
    } catch (err) {
      if (err.fields && Object.keys(err.fields).length) setErrors(err.fields);
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="profile-edit" onSubmit={onSubmit} noValidate>
      {formError && <p className="alert" role="alert">{formError}</p>}
      <Field
        label={t('auth.username')}
        name="username"
        autoComplete="username"
        value={values.username}
        onChange={onChange}
        error={errors.username}
        hint={t('auth.usernameHint')}
      />
      <div className="profile-edit__row">
        <Field
          label={t('profile.firstName')}
          name="first_name"
          autoComplete="given-name"
          optional
          value={values.first_name}
          onChange={onChange}
          error={errors.first_name}
        />
        <Field
          label={t('profile.lastName')}
          name="last_name"
          autoComplete="family-name"
          optional
          value={values.last_name}
          onChange={onChange}
          error={errors.last_name}
        />
      </div>
      <Field
        label={t('profile.avatarUrl')}
        name="avatar_url"
        type="url"
        optional
        value={values.avatar_url}
        onChange={onChange}
        error={errors.avatar_url}
        hint={t('profile.avatarHint')}
      />
      <div className="profile-edit__actions">
        <button type="submit" className="btn btn--solid" disabled={saving}>
          {saving ? t('profile.saving') : t('profile.saveBtn')}
        </button>
      </div>
    </form>
  );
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
  const { user, refreshUser, updateProfile } = useAuth();
  const { t, locale } = useI18n();
  const [imgFailed, setImgFailed] = useState(false);
  const [params, setParams] = useSearchParams();
  const rawTab = params.get('tab');
  const tab = ['edit', 'security', 'email'].includes(rawTab) ? rawTab : 'info';
  const selectTab = (next) => setParams(next === 'info' ? {} : { tab: next }, { replace: true });

  useEffect(() => {
    setImgFailed(false);
  }, [user.avatar_url]);

  const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ');
  const { progress, done } = useProgress();
  const lessonsDone = done.size;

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

        <div
          className="ptabs"
          role="tablist"
          aria-label={t('nav.profile')}
          onKeyDown={(e) => onTabListKeyDown(e, ['info', 'edit', 'security', 'email'], tab, selectTab)}
        >
          <button
            type="button"
            role="tab"
            id="tab-info"
            tabIndex={tab === 'info' ? 0 : -1}
            aria-selected={tab === 'info'}
            aria-controls="panel-info"
            onClick={() => selectTab('info')}
          >
            {t('profile.tabInfo')}
          </button>
          <button
            type="button"
            role="tab"
            id="tab-edit"
            tabIndex={tab === 'edit' ? 0 : -1}
            aria-selected={tab === 'edit'}
            aria-controls="panel-edit"
            onClick={() => selectTab('edit')}
          >
            {t('profile.tabEdit')}
          </button>
          <button
            type="button"
            role="tab"
            id="tab-security"
            tabIndex={tab === 'security' ? 0 : -1}
            aria-selected={tab === 'security'}
            aria-controls="panel-security"
            onClick={() => selectTab('security')}
          >
            {t('profile.tabSecurity')}
          </button>
          <button
            type="button"
            role="tab"
            id="tab-email"
            tabIndex={tab === 'email' ? 0 : -1}
            aria-selected={tab === 'email'}
            aria-controls="panel-email"
            onClick={() => selectTab('email')}
          >
            {t('profile.tabEmail')}
            {!user.is_verified && <span className="ptabs__dot" title={t('profile.notVerified')} aria-label={t('profile.notVerified')} />}
          </button>
        </div>

        {tab === 'info' && (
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
        )}

        {tab === 'edit' && (
          <div className="profile__panel" role="tabpanel" id="panel-edit" aria-labelledby="tab-edit">
            <EditProfileTab
              user={user}
              updateProfile={updateProfile}
              onSaved={() => selectTab('info')}
            />
          </div>
        )}

        {tab === 'security' && (
          <div className="profile__panel" role="tabpanel" id="panel-security" aria-labelledby="tab-security">
            <SecurityTab refreshUser={refreshUser} />
          </div>
        )}

        {tab === 'email' && (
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
