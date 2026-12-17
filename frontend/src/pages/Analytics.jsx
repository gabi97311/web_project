import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { onTabListKeyDown } from '../a11yKeys';
import { academy } from '../api';
import { useAuth } from '../AuthContext';
import { STAFF_ROLES } from '../config';
import { COURSE_CATEGORIES } from '../hooks/useProgress';
import { useI18n } from '../i18n';
import ActivityHistoryPanel from '../components/ActivityHistoryPanel';
import Icon from '../components/Icon';
import Ring from '../components/Ring';
import StateView from '../components/StateView';

const PERIODS = [7, 30, 90, 365];

function formatAxisDate(isoDate, locale) {
  const d = new Date(`${isoDate}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? isoDate
    : new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(d);
}

function ActivityBarChart({ points, locale, t }) {
  const [hovered, setHovered] = useState(null);

  // Aggregate into buckets when period > 35 days so SVG bars remain crisp and readable
  const displayPoints = useMemo(() => {
    if (!points?.length) return [];
    if (points.length <= 35) {
      return points.map((p) => ({
        label: formatAxisDate(p.date, locale),
        date: p.date,
        value: p.completions,
      }));
    }
    const bucketSize = points.length > 120 ? 14 : 7;
    const buckets = [];
    for (let i = 0; i < points.length; i += bucketSize) {
      const slice = points.slice(i, i + bucketSize);
      const sum = slice.reduce((acc, item) => acc + item.completions, 0);
      buckets.push({
        label: `${formatAxisDate(slice[0].date, locale)}–${formatAxisDate(slice[slice.length - 1].date, locale)}`,
        date: slice[0].date,
        value: sum,
      });
    }
    return buckets;
  }, [points, locale]);

  const maxVal = Math.max(1, ...displayPoints.map((p) => p.value));
  const width = 680;
  const height = 220;
  const padL = 34;
  const padR = 12;
  const padT = 16;
  const padB = 34;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const step = displayPoints.length ? innerW / displayPoints.length : innerW;
  const barW = Math.max(4, Math.min(28, step * 0.68));

  const activePoint = hovered !== null ? displayPoints[hovered] : null;
  const tickEvery = Math.max(1, Math.ceil(displayPoints.length / 6));

  return (
    <div className="achart">
      <div className="achart__head">
        <div>
          <h3>{t('analytics.timelineTitle')}</h3>
          <p>{t('analytics.timelineSub')}</p>
        </div>
        <div className="achart__tooltip" role="status" aria-live="polite">
          {activePoint ? (
            <>
              <strong>{activePoint.label}</strong>: {activePoint.value} {t('analytics.completionsUnit')}
            </>
          ) : (
            <span>{t('analytics.hoverHint')}</span>
          )}
        </div>
      </div>

      <svg
        className="achart__svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={t('analytics.timelineTitle')}
      >
        {/* Horizontal gridlines */}
        {[0, 0.5, 1].map((ratio) => {
          const y = padT + innerH * (1 - ratio);
          const tickVal = Math.round(maxVal * ratio);
          return (
            <g key={ratio}>
              <line x1={padL} y1={y} x2={width - padR} y2={y} className="achart__grid" />
              <text x={padL - 8} y={y + 4} textAnchor="end" className="achart__axis">
                {tickVal}
              </text>
            </g>
          );
        })}

        {/* Bars */}
        {displayPoints.map((pt, idx) => {
          const barH = pt.value > 0 ? Math.max(4, (pt.value / maxVal) * innerH) : 2;
          const x = padL + idx * step + (step - barW) / 2;
          const y = padT + innerH - barH;
          const isHot = hovered === idx;
          return (
            <g
              key={pt.date}
              tabIndex={0}
              role="button"
              aria-label={`${pt.label}: ${pt.value}`}
              onMouseEnter={() => setHovered(idx)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(idx)}
              onBlur={() => setHovered(null)}
              className="achart__bar-group"
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={4}
                className={`achart__bar ${pt.value === 0 ? 'is-zero' : ''} ${isHot ? 'is-hot' : ''}`}
              />
              {idx % tickEvery === 0 && (
                <text x={x + barW / 2} y={height - 10} textAnchor="middle" className="achart__axis">
                  {formatAxisDate(pt.date, locale)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function Analytics() {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const isStaff = STAFF_ROLES.includes(user.role);
  const [params, setParams] = useSearchParams();

  const tab = isStaff && params.get('tab') === 'history' ? 'history' : 'charts';
  const selectTab = (next) => setParams(next === 'charts' ? {} : { tab: next }, { replace: true });

  const [days, setDays] = useState(30);
  const [category, setCategory] = useState('all');
  const [scope, setScope] = useState('me');

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadAnalytics = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await academy.analytics.summary(
          {
            days,
            scope: isStaff ? scope : 'me',
            category: category === 'all' ? undefined : category,
          },
          signal
        );
        setData(res);
      } catch (err) {
        if (err?.name !== 'AbortError') setError(err);
      } finally {
        setLoading(false);
      }
    },
    [days, category, scope, isStaff]
  );

  useEffect(() => {
    if (tab !== 'charts') return;
    const ctrl = new AbortController();
    loadAnalytics(ctrl.signal);
    return () => ctrl.abort();
  }, [tab, loadAnalytics]);

  const overallCategoryPct = useMemo(() => {
    if (!data?.by_category?.length) return 0;
    const tot = data.by_category.reduce((s, c) => s + c.total_lessons, 0);
    const done = data.by_category.reduce((s, c) => s + c.completed_lessons, 0);
    return tot > 0 ? min100(Math.round((100 * done) / tot)) : 0;
  }, [data]);

  return (
    <main id="main-content" className="container admin-page">
      <header className="admin-head">
        <div>
          <h1>{t('analytics.pageTitle')}</h1>
          <p className="admin-head__sub">{t('analytics.pageSub')}</p>
        </div>
        {tab === 'charts' && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => loadAnalytics()} disabled={loading}>
            <Icon name="refresh" size={16} /> {t('common.retry')}
          </button>
        )}
      </header>

      {isStaff && (
        <div
          className="studio-tabs"
          role="tablist"
          aria-label={t('analytics.pageTitle')}
          onKeyDown={(e) => onTabListKeyDown(e, ['charts', 'history'], tab, selectTab)}
        >
          <button
            type="button"
            role="tab"
            tabIndex={tab === 'charts' ? 0 : -1}
            aria-selected={tab === 'charts'}
            className={tab === 'charts' ? 'is-active' : ''}
            onClick={() => selectTab('charts')}
          >
            {t('analytics.tabCharts')}
          </button>
          <button
            type="button"
            role="tab"
            tabIndex={tab === 'history' ? 0 : -1}
            aria-selected={tab === 'history'}
            className={tab === 'history' ? 'is-active' : ''}
            onClick={() => selectTab('history')}
          >
            {t('analytics.tabHistory')}
          </button>
        </div>
      )}

      {tab === 'history' && isStaff ? (
        <ActivityHistoryPanel />
      ) : (
        <>
          <div className="panel an-filters">
            <div className="an-filter-row">
              <span className="an-filter-label">{t('analytics.periodLabel')}</span>
              <div className="fchips" role="group" aria-label={t('analytics.periodLabel')}>
                {PERIODS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`fchip ${days === d ? 'is-on' : ''}`}
                    aria-pressed={days === d}
                    onClick={() => setDays(d)}
                  >
                    {t(`analytics.days_${d}`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="an-filter-row">
              <span className="an-filter-label">{t('courses.categoryLabel')}</span>
              <div className="fchips" role="group" aria-label={t('courses.categoryLabel')}>
                <button
                  type="button"
                  className={`fchip ${category === 'all' ? 'is-on' : ''}`}
                  aria-pressed={category === 'all'}
                  onClick={() => setCategory('all')}
                >
                  {t('categories.all')}
                </button>
                {COURSE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`fchip ${category === cat ? 'is-on' : ''}`}
                    aria-pressed={category === cat}
                    onClick={() => setCategory(cat)}
                  >
                    {t(`categories.${cat}`)}
                  </button>
                ))}
              </div>
            </div>

            {isStaff && (
              <div className="an-filter-row">
                <span className="an-filter-label">{t('analytics.scopeLabel')}</span>
                <div className="fchips" role="group" aria-label={t('analytics.scopeLabel')}>
                  <button
                    type="button"
                    className={`fchip ${scope === 'me' ? 'is-on' : ''}`}
                    aria-pressed={scope === 'me'}
                    onClick={() => setScope('me')}
                  >
                    {t('analytics.scopeMe')}
                  </button>
                  <button
                    type="button"
                    className={`fchip ${scope === 'platform' ? 'is-on' : ''}`}
                    aria-pressed={scope === 'platform'}
                    onClick={() => setScope('platform')}
                  >
                    {t('analytics.scopePlatform')}
                  </button>
                </div>
              </div>
            )}
          </div>

          <StateView loading={loading} error={error} onRetry={() => loadAnalytics()}>
            {data && (
              <>
                <section className="an-kpis" aria-label={t('analytics.kpiLabel')}>
                  <div className="admin-stat">
                    <span>{t('analytics.kpiPeriodLessons')}</span>
                    <strong>{data.lessons_completed_in_period}</strong>
                  </div>
                  <div className="admin-stat">
                    <span>{t('analytics.kpiActiveDays')}</span>
                    <strong>{data.active_days}</strong>
                  </div>
                  <div className="admin-stat">
                    <span>{t('analytics.kpiStreak')}</span>
                    <strong>{data.current_streak_days}</strong>
                  </div>
                  <div className="admin-stat">
                    <span>{t('analytics.kpiCoursesDone')}</span>
                    <strong>{data.courses_completed} / {data.courses_started}</strong>
                  </div>
                  <div className="admin-stat">
                    <span>{t('analytics.kpiApplications')}</span>
                    <strong>{data.applications_count}</strong>
                  </div>
                  <div className="admin-stat">
                    <span>{t('analytics.kpiBookings')}</span>
                    <strong>{data.bookings_count}</strong>
                  </div>
                </section>

                <div className="an-grid">
                  <section className="panel an-card">
                    <ActivityBarChart points={data.daily_activity} locale={locale} t={t} />
                  </section>

                  <section className="panel an-card" aria-labelledby="cat-chart-heading">
                    <div className="an-cathead">
                      <div>
                        <h3 id="cat-chart-heading">{t('analytics.byCategoryTitle')}</h3>
                        <p>{t('analytics.byCategorySub')}</p>
                      </div>
                      <Ring value={overallCategoryPct} size={60} stroke={6}>
                        {overallCategoryPct}%
                      </Ring>
                    </div>

                    <ul className="an-catlist">
                      {data.by_category.map((cat) => (
                        <li key={cat.category}>
                          <button
                            type="button"
                            className={`an-catrow ${category === cat.category ? 'is-active' : ''}`}
                            onClick={() => setCategory((prev) => (prev === cat.category ? 'all' : cat.category))}
                          >
                            <div className="an-catrow__top">
                              <strong>{t(`categories.${cat.category}`)}</strong>
                              <span>
                                {cat.completed_lessons} / {cat.total_lessons} ({cat.percent}%)
                              </span>
                            </div>
                            <div className="progress" aria-hidden="true">
                              <div className="progress__bar" style={{ width: `${cat.percent}%` }} />
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>

                {data.by_course.length > 0 && (
                  <section className="panel an-card" aria-labelledby="course-breakdown-heading">
                    <h3 id="course-breakdown-heading">{t('analytics.byCourseTitle')}</h3>
                    <div className="an-courses">
                      {data.by_course.map((c) => (
                        <Link key={c.course_id} to={`/courses/${c.course_id}`} className="an-course">
                          <div className="an-course__top">
                            <strong>{c.title}</strong>
                            <span className="lcard__cat">{t(`categories.${c.category}`)}</span>
                          </div>
                          <div className="an-course__meta">
                            <span>{c.completed_lessons} / {c.total_lessons}</span>
                            <strong>{c.percent}%</strong>
                          </div>
                          <div className="progress" aria-hidden="true">
                            <div className="progress__bar" style={{ width: `${c.percent}%` }} />
                          </div>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </StateView>
        </>
      )}
    </main>
  );
}

function min100(v) {
  return Math.min(100, Math.max(0, v));
}
