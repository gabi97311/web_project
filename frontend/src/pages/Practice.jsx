import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { onTabListKeyDown } from '../a11yKeys';
import { academy } from '../api';
import { useAuth } from '../AuthContext';
import { STAFF_ROLES } from '../config';
import { useI18n } from '../i18n';
import Field from '../components/Field';
import Icon from '../components/Icon';
import { EmptyState } from '../components/Skeleton';
import StateView from '../components/StateView';
import { useToast } from '../components/ToastContext';

const APP_TYPES = ['glove_training', 'instructor_role', 'certification'];
const APP_STATUSES = ['submitted', 'under_review', 'approved', 'rejected', 'withdrawn'];

function formatDateTime(value, locale) {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? '—'
    : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(d);
}

function defaultSlotTimes() {
  const start = new Date(Date.now() + 24 * 3600 * 1000);
  start.setMinutes(0, 0, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const toLocal = (dt) => {
    const pad = (n) => String(n).padStart(2, '0');
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  };
  return { starts_at: toLocal(start), ends_at: toLocal(end) };
}

function SlotsPanel({ user, isStaff }) {
  const { t, locale } = useI18n();
  const toast = useToast();

  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(() => ({
    title: '',
    description: '',
    instructor_name: [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username,
    location: 'Qolqanat Lab / Online',
    capacity: 1,
    ...defaultSlotTimes(),
  }));
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState('');

  const loadSlots = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    try {
      const data = await academy.slots.list(signal);
      setSlots(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err?.name !== 'AbortError') setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    loadSlots(ctrl.signal);
    return () => ctrl.abort();
  }, [loadSlots]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.title.trim()) {
      setFormError(t('practice.errSlotTitle'));
      return;
    }
    setCreating(true);
    try {
      await academy.slots.create({
        title: form.title.trim(),
        description: form.description.trim() || null,
        instructor_name: form.instructor_name.trim(),
        location: form.location.trim(),
        starts_at: new Date(form.starts_at).toISOString(),
        ends_at: new Date(form.ends_at).toISOString(),
        capacity: Number(form.capacity) || 1,
      });
      toast.success(t('practice.slotCreated'));
      setShowCreate(false);
      setForm((s) => ({ ...s, title: '', description: '' }));
      await loadSlots();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleBook = async (slot) => {
    setBusyId(slot.id);
    try {
      const name = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username;
      await academy.slots.book(slot.id, name);
      toast.success(t('practice.bookedToast', { title: slot.title }));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
      loadSlots();
    }
  };

  const handleCancelBooking = async (slot) => {
    setBusyId(slot.id);
    try {
      await academy.slots.cancelBooking(slot.id);
      toast.info(t('practice.bookingCancelled'));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
      loadSlots();
    }
  };

  const handleDeleteSlot = async (slot) => {
    setBusyId(slot.id);
    try {
      await academy.slots.remove(slot.id);
      toast.info(t('practice.slotDeleted'));
      await loadSlots();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="practice-sec" aria-labelledby="slots-heading">
      <div className="practice-bar">
        <div>
          <h2 id="slots-heading">{t('practice.slotsTitle')}</h2>
          <p className="practice-bar__sub">{t('practice.slotsSub')}</p>
        </div>
        <div className="admin-head__actions">
          {isStaff && (
            <button
              type="button"
              className={`btn btn--sm ${showCreate ? 'btn--ghost' : 'btn--solid'}`}
              onClick={() => setShowCreate((v) => !v)}
            >
              <Icon name={showCreate ? 'close' : 'plus'} size={16} />
              <span>{showCreate ? t('mfa.cancel') : t('practice.newSlotBtn')}</span>
            </button>
          )}
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => loadSlots()} disabled={loading}>
            <Icon name="refresh" size={16} /> {t('common.retry')}
          </button>
        </div>
      </div>

      {isStaff && showCreate && (
        <form className="panel practice-form" onSubmit={handleCreate} noValidate>
          <h3>{t('practice.newSlotBtn')}</h3>
          {formError && <p className="alert" role="alert">{formError}</p>}
          <div className="practice-form__grid">
            <Field
              label={t('practice.slotTitleLabel')}
              value={form.title}
              onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))}
              placeholder={t('practice.slotTitlePlaceholder')}
            />
            <Field
              label={t('practice.instructorLabel')}
              value={form.instructor_name}
              onChange={(e) => setForm((s) => ({ ...s, instructor_name: e.target.value }))}
            />
            <Field
              label={t('practice.locationLabel')}
              value={form.location}
              onChange={(e) => setForm((s) => ({ ...s, location: e.target.value }))}
            />
            <Field
              label={t('practice.capacityLabel')}
              type="number"
              min={1}
              max={50}
              value={form.capacity}
              onChange={(e) => setForm((s) => ({ ...s, capacity: e.target.value }))}
            />
            <Field
              label={t('practice.startsAtLabel')}
              type="datetime-local"
              value={form.starts_at}
              onChange={(e) => setForm((s) => ({ ...s, starts_at: e.target.value }))}
            />
            <Field
              label={t('practice.endsAtLabel')}
              type="datetime-local"
              value={form.ends_at}
              onChange={(e) => setForm((s) => ({ ...s, ends_at: e.target.value }))}
            />
          </div>
          <Field
            label={t('practice.descLabel')}
            multiline
            optional
            value={form.description}
            onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))}
          />
          <div>
            <button type="submit" className="btn btn--solid" disabled={creating}>
              {creating ? t('profile.saving') : t('practice.createSlotSubmit')}
            </button>
          </div>
        </form>
      )}

      <StateView loading={loading} error={error} onRetry={() => loadSlots()}>
        {slots.length === 0 ? (
          <EmptyState
            icon="glove"
            title={t('practice.emptySlotsTitle')}
            description={t('practice.emptySlotsDesc')}
          />
        ) : (
          <div className="slot-grid">
            {slots.map((slot) => {
              const isFull = slot.available_seats <= 0;
              const isBooked = Boolean(slot.my_booking_id);
              const busy = busyId === slot.id;
              return (
                <article key={slot.id} className={`panel slot-card ${isBooked ? 'is-booked' : ''}`}>
                  <div className="slot-card__top">
                    <span className={`admin-pill ${isBooked ? 'is-ok' : isFull ? 'is-off' : 'is-ok'}`}>
                      {isBooked
                        ? t('practice.youBooked')
                        : isFull
                          ? t('practice.slotFull')
                          : t('practice.seatsLeft', { left: slot.available_seats, cap: slot.capacity })}
                    </span>
                    {isStaff && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        disabled={busy}
                        aria-label={t('mfa.removeDevice')}
                        onClick={() => handleDeleteSlot(slot)}
                      >
                        <Icon name="trash" size={15} />
                      </button>
                    )}
                  </div>
                  <h3>{slot.title}</h3>
                  {slot.description && <p className="slot-card__desc">{slot.description}</p>}
                  <dl className="slot-meta">
                    <div>
                      <dt>{t('practice.instructorLabel')}</dt>
                      <dd>{slot.instructor_name}</dd>
                    </div>
                    <div>
                      <dt>{t('practice.locationLabel')}</dt>
                      <dd>{slot.location}</dd>
                    </div>
                    <div>
                      <dt>{t('practice.timeLabel')}</dt>
                      <dd>
                        {formatDateTime(slot.starts_at, locale)} — {formatDateTime(slot.ends_at, locale)}
                      </dd>
                    </div>
                  </dl>
                  <div className="slot-card__actions">
                    {isBooked ? (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        disabled={busy}
                        onClick={() => handleCancelBooking(slot)}
                      >
                        {t('practice.cancelBookingBtn')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--solid btn--sm"
                        disabled={busy || isFull || !slot.is_active}
                        onClick={() => handleBook(slot)}
                      >
                        {isFull ? t('practice.slotFull') : t('practice.bookBtn')}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </StateView>
    </section>
  );
}

function ApplicationsPanel({ user, isStaff }) {
  const { t, locale } = useI18n();
  const toast = useToast();

  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [busyId, setBusyId] = useState(null);
  const [comments, setComments] = useState({});

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    applicant_name: [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username,
    application_type: 'glove_training',
    motivation: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const loadApps = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    try {
      const data = await academy.applications.list(
        statusFilter === 'all' ? undefined : { status: statusFilter },
        signal
      );
      setApps(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err?.name !== 'AbortError') setError(err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    const ctrl = new AbortController();
    loadApps(ctrl.signal);
    return () => ctrl.abort();
  }, [loadApps]);

  const handleSubmitApp = async (e) => {
    e.preventDefault();
    setFormError('');
    if (form.motivation.trim().length < 10) {
      setFormError(t('practice.errMotivation'));
      return;
    }
    setSubmitting(true);
    try {
      await academy.applications.create({
        applicant_name: form.applicant_name.trim() || user.username,
        application_type: form.application_type,
        motivation: form.motivation.trim(),
      });
      toast.success(t('practice.appSubmittedToast'));
      setForm((s) => ({ ...s, motivation: '' }));
      setShowForm(false);
      await loadApps();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransition = async (appObj, nextStatus) => {
    setBusyId(appObj.id);
    try {
      await academy.applications.transition(appObj.id, {
        status: nextStatus,
        comment: comments[appObj.id]?.trim() || undefined,
      });
      toast.success(t('practice.statusChangedToast', { status: t(`practice.status_${nextStatus}`) }));
      await loadApps();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleWithdraw = async (appObj) => {
    setBusyId(appObj.id);
    try {
      await academy.applications.withdraw(appObj.id);
      toast.info(t('practice.appWithdrawnToast'));
      await loadApps();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="practice-sec" aria-labelledby="apps-heading">
      <div className="practice-bar">
        <div>
          <h2 id="apps-heading">{t('practice.appsTitle')}</h2>
          <p className="practice-bar__sub">{t('practice.appsSub')}</p>
        </div>
        <div className="admin-head__actions">
          <button
            type="button"
            className={`btn btn--sm ${showForm ? 'btn--ghost' : 'btn--solid'}`}
            onClick={() => setShowForm((v) => !v)}
          >
            <Icon name={showForm ? 'close' : 'plus'} size={16} />
            <span>{showForm ? t('mfa.cancel') : t('practice.newAppBtn')}</span>
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => loadApps()} disabled={loading}>
            <Icon name="refresh" size={16} /> {t('common.retry')}
          </button>
        </div>
      </div>

      {showForm && (
        <form className="panel practice-form" onSubmit={handleSubmitApp} noValidate>
          <h3>{t('practice.newAppBtn')}</h3>
          {formError && <p className="alert" role="alert">{formError}</p>}
          <div className="practice-form__grid">
            <Field
              label={t('practice.applicantNameLabel')}
              value={form.applicant_name}
              onChange={(e) => setForm((s) => ({ ...s, applicant_name: e.target.value }))}
            />
            <div className="field">
              <label htmlFor="app-type-select">{t('practice.appTypeLabel')}</label>
              <select
                id="app-type-select"
                className="select-input"
                value={form.application_type}
                onChange={(e) => setForm((s) => ({ ...s, application_type: e.target.value }))}
              >
                {APP_TYPES.map((tp) => (
                  <option key={tp} value={tp}>
                    {t(`practice.type_${tp}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Field
            label={t('practice.motivationLabel')}
            multiline
            value={form.motivation}
            onChange={(e) => setForm((s) => ({ ...s, motivation: e.target.value }))}
            placeholder={t('practice.motivationPlaceholder')}
          />
          <div>
            <button type="submit" className="btn btn--solid" disabled={submitting}>
              {submitting ? t('profile.saving') : t('practice.submitAppBtn')}
            </button>
          </div>
        </form>
      )}

      <div className="fchips" role="group" aria-label={t('practice.appsTitle')}>
        <button
          type="button"
          className={`fchip ${statusFilter === 'all' ? 'is-on' : ''}`}
          aria-pressed={statusFilter === 'all'}
          onClick={() => setStatusFilter('all')}
        >
          {t('courses.all')}
        </button>
        {APP_STATUSES.map((st) => (
          <button
            key={st}
            type="button"
            className={`fchip ${statusFilter === st ? 'is-on' : ''}`}
            aria-pressed={statusFilter === st}
            onClick={() => setStatusFilter(st)}
          >
            {t(`practice.status_${st}`)}
          </button>
        ))}
      </div>

      <StateView loading={loading} error={error} onRetry={() => loadApps()}>
        {apps.length === 0 ? (
          <EmptyState
            icon="fileText"
            title={t('practice.emptyAppsTitle')}
            description={t('practice.emptyAppsDesc')}
          />
        ) : (
          <div className="app-list">
            {apps.map((a) => {
              const isOwner = a.user_id === user.id;
              const busy = busyId === a.id;
              const canWithdraw = isOwner && (a.status === 'submitted' || a.status === 'under_review');
              const isFinal = ['approved', 'rejected', 'withdrawn'].includes(a.status);

              return (
                <article key={a.id} className="panel app-card">
                  <div className="app-card__head">
                    <div>
                      <span className="badge">{t(`practice.type_${a.application_type}`)}</span>
                      <h3>{a.applicant_name}</h3>
                    </div>
                    <span className={`app-status app-status--${a.status}`}>
                      {t(`practice.status_${a.status}`)}
                    </span>
                  </div>

                  {/* Visual multi-stage pipeline */}
                  <ol className="app-stages" aria-label="Application stages">
                    <li className="is-done">1. {t('practice.status_submitted')}</li>
                    <li className={a.status !== 'submitted' && a.status !== 'withdrawn' ? 'is-done' : ''}>
                      2. {t('practice.status_under_review')}
                    </li>
                    <li className={a.status === 'approved' || a.status === 'rejected' ? 'is-done' : ''}>
                      3. {a.status === 'rejected' ? t('practice.status_rejected') : t('practice.status_approved')}
                    </li>
                  </ol>

                  <p className="app-card__motivation">{a.motivation}</p>
                  {a.reviewer_comment && (
                    <p className="app-card__comment">
                      <strong>{t('practice.reviewerComment')}:</strong> {a.reviewer_comment}
                    </p>
                  )}
                  <p className="app-card__date">{formatDateTime(a.created_at, locale)}</p>

                  {isStaff && !isFinal && (
                    <div className="app-card__mod">
                      <input
                        type="text"
                        className="app-comment-input"
                        placeholder={t('practice.commentPlaceholder')}
                        aria-label={t('practice.reviewerComment')}
                        value={comments[a.id] || ''}
                        onChange={(e) => setComments((c) => ({ ...c, [a.id]: e.target.value }))}
                      />
                      <div className="app-card__btns">
                        {a.status === 'submitted' && (
                          <button
                            type="button"
                            className="btn btn--solid btn--sm"
                            disabled={busy}
                            onClick={() => handleTransition(a, 'under_review')}
                          >
                            {t('practice.takeReviewBtn')}
                          </button>
                        )}
                        {a.status === 'under_review' && (
                          <>
                            <button
                              type="button"
                              className="btn btn--solid btn--sm"
                              disabled={busy}
                              onClick={() => handleTransition(a, 'approved')}
                            >
                              {t('practice.approveBtn')}
                            </button>
                            <button
                              type="button"
                              className="btn btn--danger btn--sm"
                              disabled={busy}
                              onClick={() => handleTransition(a, 'rejected')}
                            >
                              {t('practice.rejectBtn')}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {canWithdraw && (
                    <div className="app-card__btns">
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        disabled={busy}
                        onClick={() => handleWithdraw(a)}
                      >
                        {t('practice.withdrawBtn')}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </StateView>
    </section>
  );
}

export default function Practice() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const isStaff = STAFF_ROLES.includes(user.role);
  const tab = params.get('tab') === 'applications' ? 'applications' : 'slots';
  const selectTab = (next) => setParams(next === 'slots' ? {} : { tab: next }, { replace: true });

  return (
    <main id="main-content" className="container admin-page">
      <header className="admin-head">
        <div>
          <h1>{t('practice.pageTitle')}</h1>
          <p className="admin-head__sub">{t('practice.pageSub')}</p>
        </div>
      </header>

      <div
        className="studio-tabs"
        role="tablist"
        aria-label={t('practice.pageTitle')}
        onKeyDown={(e) => onTabListKeyDown(e, ['slots', 'applications'], tab, selectTab)}
      >
        <button
          type="button"
          role="tab"
          tabIndex={tab === 'slots' ? 0 : -1}
          aria-selected={tab === 'slots'}
          className={tab === 'slots' ? 'is-active' : ''}
          onClick={() => selectTab('slots')}
        >
          {t('practice.tabSlots')}
        </button>
        <button
          type="button"
          role="tab"
          tabIndex={tab === 'applications' ? 0 : -1}
          aria-selected={tab === 'applications'}
          className={tab === 'applications' ? 'is-active' : ''}
          onClick={() => selectTab('applications')}
        >
          {t('practice.tabApps')}
        </button>
      </div>

      {tab === 'slots' ? (
        <SlotsPanel user={user} isStaff={isStaff} />
      ) : (
        <ApplicationsPanel user={user} isStaff={isStaff} />
      )}
    </main>
  );
}
