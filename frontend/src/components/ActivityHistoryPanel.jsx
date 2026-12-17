import { useCallback, useEffect, useState } from 'react';
import { academy } from '../api';
import { useI18n } from '../i18n';
import Icon from './Icon';
import { EmptyState } from './Skeleton';
import StateView from './StateView';
import { useToast } from './ToastContext';

const ENTITY_FILTERS = ['all', 'course', 'module', 'lesson', 'application'];

function formatDateTime(value, locale) {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? '—'
    : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(d);
}

function formatVal(val) {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  const str = String(val);
  return str.length > 70 ? `${str.slice(0, 70)}…` : str;
}

function computeChanges(before, after) {
  if (!before && !after) return [];
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  const diffs = [];
  for (const key of keys) {
    const a = before ? before[key] : undefined;
    const b = after ? after[key] : undefined;
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      diffs.push({ key, before: formatVal(a), after: formatVal(b) });
    }
  }
  return diffs;
}

export default function ActivityHistoryPanel({ onUndone }) {
  const { t, locale } = useI18n();
  const toast = useToast();

  const [logs, setLogs] = useState([]);
  const [entityFilter, setEntityFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const loadLogs = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const data = await academy.activity.list(
          entityFilter === 'all' ? undefined : { entity_type: entityFilter },
          signal
        );
        setLogs(Array.isArray(data) ? data : []);
      } catch (err) {
        if (err?.name !== 'AbortError') setError(err);
      } finally {
        setLoading(false);
      }
    },
    [entityFilter]
  );

  useEffect(() => {
    const ctrl = new AbortController();
    loadLogs(ctrl.signal);
    return () => ctrl.abort();
  }, [loadLogs]);

  const handleUndo = async (entry) => {
    setBusyId(entry.id);
    try {
      const res = await academy.activity.undo(entry.id);
      toast.success(t('activity.undoneToast', { title: entry.entity_title }));
      await loadLogs();
      onUndone?.(res);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="practice-sec" aria-labelledby="activity-heading">
      <div className="practice-bar">
        <div>
          <h2 id="activity-heading">{t('activity.title')}</h2>
          <p className="practice-bar__sub">{t('activity.subtitle')}</p>
        </div>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => loadLogs()} disabled={loading}>
          <Icon name="refresh" size={16} /> {t('common.retry')}
        </button>
      </div>

      <div className="fchips" role="group" aria-label={t('activity.title')}>
        {ENTITY_FILTERS.map((key) => (
          <button
            key={key}
            type="button"
            className={`fchip ${entityFilter === key ? 'is-on' : ''}`}
            aria-pressed={entityFilter === key}
            onClick={() => setEntityFilter(key)}
          >
            {t(`activity.entity_${key}`)}
          </button>
        ))}
      </div>

      <StateView loading={loading} error={error} onRetry={() => loadLogs()}>
        {logs.length === 0 ? (
          <EmptyState
            icon="history"
            title={t('activity.emptyTitle')}
            description={t('activity.emptyDesc')}
          />
        ) : (
          <ul className="act-list">
            {logs.map((entry) => {
              const diffs = computeChanges(entry.before_data, entry.after_data);
              const busy = busyId === entry.id;
              return (
                <li key={entry.id} className={`panel act-item ${entry.undone_at ? 'is-undone' : ''}`}>
                  <div className="act-item__top">
                    <div className="act-item__badges">
                      <span className={`act-action act-action--${entry.action}`}>
                        {t(`activity.action_${entry.action}`) || entry.action}
                      </span>
                      <span className="badge">{t(`activity.entity_${entry.entity_type}`) || entry.entity_type}</span>
                      {entry.undone_at && <span className="badge badge--warn">{t('activity.revertedBadge')}</span>}
                    </div>
                    <time className="act-item__time" dateTime={entry.created_at}>
                      {formatDateTime(entry.created_at, locale)}
                    </time>
                  </div>

                  <div className="act-item__body">
                    <div>
                      <h3 className="act-item__title">{entry.entity_title}</h3>
                      <p className="act-item__actor">
                        {t('activity.byActor', {
                          role: t(`roles.${entry.actor_role}`) || entry.actor_role,
                          id: String(entry.actor_id).slice(0, 8),
                        })}
                      </p>
                    </div>
                    {entry.can_undo && (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        disabled={busy}
                        onClick={() => handleUndo(entry)}
                      >
                        <Icon name="history" size={15} />
                        <span>{busy ? t('profile.saving') : t('activity.undoBtn')}</span>
                      </button>
                    )}
                  </div>

                  {diffs.length > 0 && (
                    <ul className="act-diffs">
                      {diffs.map((d) => (
                        <li key={d.key}>
                          <code>{d.key}</code>:{' '}
                          {entry.before_data && <span className="act-diff__old">{d.before}</span>}
                          {entry.before_data && entry.after_data && ' → '}
                          {entry.after_data && <span className="act-diff__new">{d.after}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </StateView>
    </section>
  );
}
