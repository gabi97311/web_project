import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import { useI18n } from '../i18n';
import Icon from '../components/Icon';
import { initials } from '../components/nav';
import StateView from '../components/StateView';
import ThreeFAModal from '../components/ThreeFAModal';
import { useToast } from '../components/ToastContext';

const ROLES = ['student', 'instructor', 'admin'];

function formatShortDate(value, locale) {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? '—'
    : new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(d);
}

export default function AdminUsers() {
  const { user: currentUser } = useAuth();
  const { t, locale } = useI18n();
  const toast = useToast();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [busyId, setBusyId] = useState(null);

  // Pending 3FA-protected sensitive action:
  // { type: 'change_role', target, nextRole } | { type: 'export_users' } | null
  const [pending3fa, setPending3fa] = useState(null);

  const loadUsers = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.listUsers({ limit: 200 }, signal);
      setUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err?.name !== 'AbortError') setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadUsers(controller.signal);
    return () => controller.abort();
  }, [loadUsers]);

  const counts = useMemo(() => {
    const acc = { total: users.length, admin: 0, instructor: 0, student: 0 };
    for (const u of users) {
      if (acc[u.role] !== undefined) acc[u.role] += 1;
    }
    return acc;
  }, [users]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      const hay = [u.username, u.email, u.first_name, u.last_name].filter(Boolean).join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [users, search, roleFilter]);

  const requestRoleChange = (target, nextRole) => {
    if (nextRole === target.role) return;
    setPending3fa({ type: 'change_role', target, nextRole });
  };

  const handle3faConfirmed = async (threeFaToken) => {
    if (!pending3fa) return;

    if (pending3fa.type === 'change_role') {
      const { target, nextRole } = pending3fa;
      setBusyId(target.id);
      try {
        const updated = await api.updateUserRole(target.id, nextRole, threeFaToken);
        setUsers((prev) => prev.map((u) => (u.id === target.id ? updated : u)));
        toast.ok(
          t('admin.roleUpdated', {
            name: target.username,
            role: t(`roles.${nextRole}`) || nextRole,
          })
        );
      } finally {
        setBusyId(null);
      }
      return;
    }

    if (pending3fa.type === 'export_users') {
      const blob = await api.exportUsersCsv(threeFaToken);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'qolqanat-users.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.ok(t('admin.exportSuccess'));
    }
  };

  const handleStatusToggle = async (target) => {
    const nextActive = !target.is_active;
    setBusyId(target.id);
    try {
      const updated = await api.updateUserStatus(target.id, nextActive);
      setUsers((prev) => prev.map((u) => (u.id === target.id ? updated : u)));
      toast.ok(
        t(nextActive ? 'admin.statusActivated' : 'admin.statusBlocked', {
          name: target.username,
        })
      );
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const pendingDescription = pending3fa
    ? pending3fa.type === 'change_role'
      ? t('admin.confirmRole3fa', {
          name: pending3fa.target.username,
          role: t(`roles.${pending3fa.nextRole}`) || pending3fa.nextRole,
        })
      : t('admin.confirmExport3fa')
    : '';

  return (
    <main id="main-content" className="container admin-page">
      <header className="admin-head">
        <div>
          <h1>{t('admin.title')}</h1>
          <p className="admin-head__sub">{t('admin.subtitle')}</p>
        </div>
        <div className="admin-head__actions">
          <button
            type="button"
            className="btn btn--solid btn--sm"
            onClick={() => setPending3fa({ type: 'export_users' })}
          >
            <Icon name="download" size={16} /> {t('admin.exportCsv')}
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => loadUsers()} disabled={loading}>
            <Icon name="refresh" size={16} /> {t('common.retry')}
          </button>
        </div>
      </header>

      <section className="admin-stats" aria-label={t('admin.title')}>
        <div className="admin-stat">
          <span>{t('admin.total')}</span>
          <strong>{counts.total}</strong>
        </div>
        <div className="admin-stat">
          <span>{t('admin.admins')}</span>
          <strong>{counts.admin}</strong>
        </div>
        <div className="admin-stat">
          <span>{t('admin.instructors')}</span>
          <strong>{counts.instructor}</strong>
        </div>
        <div className="admin-stat">
          <span>{t('admin.students')}</span>
          <strong>{counts.student}</strong>
        </div>
      </section>

      <div className="admin-toolbar">
        <div className="admin-search">
          <label htmlFor="admin-user-search" className="sr-only">
            {t('admin.searchLabel')}
          </label>
          <Icon name="search" size={18} className="admin-search__icon" />
          <input
            id="admin-user-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('admin.searchPlaceholder')}
          />
        </div>

        <div className="fchips" role="group" aria-label={t('admin.colRole')}>
          {['all', ...ROLES].map((r) => (
            <button
              key={r}
              type="button"
              className={`fchip ${roleFilter === r ? 'is-on' : ''}`}
              aria-pressed={roleFilter === r}
              onClick={() => setRoleFilter(r)}
            >
              {r === 'all' ? t('admin.filterAll') : t(`roles.${r}`)}
            </button>
          ))}
        </div>
      </div>

      <StateView loading={loading} error={error} onRetry={() => loadUsers()}>
        {filtered.length === 0 ? (
          <div className="panel admin-empty">
            <p>{t('admin.empty')}</p>
          </div>
        ) : (
          <div className="panel admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">{t('admin.colUser')}</th>
                  <th scope="col">{t('admin.colRole')}</th>
                  <th scope="col">{t('admin.colStatus')}</th>
                  <th scope="col">{t('admin.colJoined')}</th>
                  <th scope="col">{t('admin.colActions')}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  const fullName = [u.first_name, u.last_name].filter(Boolean).join(' ');
                  const isBusy = busyId === u.id;
                  return (
                    <tr key={u.id} className={!u.is_active ? 'is-inactive' : undefined}>
                      <td data-label={t('admin.colUser')}>
                        <div className="admin-user">
                          <span className="avatar avatar--sm" aria-hidden="true">
                            {initials(u)}
                          </span>
                          <div className="admin-user__meta">
                            <strong>
                              {fullName || u.username}
                              {isSelf && <span className="badge admin-you">{t('admin.youBadge')}</span>}
                              {u.totp_enabled && <span className="admin-2fa-badge">2FA</span>}
                            </strong>
                            <span>@{u.username} · {u.email}</span>
                          </div>
                        </div>
                      </td>
                      <td data-label={t('admin.colRole')}>
                        <select
                          className="admin-select"
                          aria-label={t('admin.roleLabel', { name: u.username })}
                          value={u.role}
                          disabled={isSelf || isBusy}
                          title={isSelf ? t('admin.selfHint') : t('admin.role3faHint')}
                          onChange={(e) => requestRoleChange(u, e.target.value)}
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {t(`roles.${r}`)}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td data-label={t('admin.colStatus')}>
                        <span className={`admin-pill ${u.is_active ? 'is-ok' : 'is-off'}`}>
                          {u.is_active ? t('profile.active') : t('profile.blocked')}
                        </span>
                      </td>
                      <td data-label={t('admin.colJoined')}>{formatShortDate(u.created_at, locale)}</td>
                      <td data-label={t('admin.colActions')}>
                        <button
                          type="button"
                          className={`btn btn--sm ${u.is_active ? 'btn--ghost' : 'btn--solid'}`}
                          disabled={isSelf || isBusy}
                          title={isSelf ? t('admin.selfHint') : undefined}
                          onClick={() => handleStatusToggle(u)}
                        >
                          {u.is_active ? t('admin.deactivate') : t('admin.activate')}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </StateView>

      <ThreeFAModal
        open={Boolean(pending3fa)}
        action={pending3fa?.type || 'change_role'}
        actionDescription={pendingDescription}
        onClose={() => setPending3fa(null)}
        onConfirmed={handle3faConfirmed}
      />
    </main>
  );
}
