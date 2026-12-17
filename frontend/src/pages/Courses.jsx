import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { academy } from '../api';
import { useAuth } from '../AuthContext';
import { useFetch } from '../hooks/useFetch';
import { percentDone, useCourseStats } from '../hooks/useCourseStats';
import { COURSE_CATEGORIES, useProgress } from '../hooks/useProgress';
import { useI18n } from '../i18n';
import CourseCard from '../components/CourseCard';
import Icon from '../components/Icon';
import { CourseGridSkeleton, EmptyState } from '../components/Skeleton';
import StateView from '../components/StateView';
import { ActivityCalendar, LevelCard } from '../components/Sidebar';

export default function Courses() {
  const { user } = useAuth();
  const { t, countLessons } = useI18n();
  const [q, setQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [category, setCategory] = useState('all');
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);

  const { data, error, loading, reload } = useFetch(
    () =>
      academy.courses.list({
        is_published: true,
        category: category === 'all' ? undefined : category,
        search: debouncedQ || undefined,
      }),
    [category, debouncedQ]
  );
  const stats = useCourseStats(data);
  const { progress, done } = useProgress();

  const filters = [
    { id: 'all', label: t('courses.all') },
    { id: 'active', label: t('courses.active') },
    { id: 'done', label: t('courses.done') },
    { id: 'new', label: t('courses.new') },
  ];

  const pctOf = (c) => (user ? percentDone(stats[c.id], done) : undefined);
  const card = (c) => <CourseCard key={c.id} course={c} stats={stats[c.id]} pct={pctOf(c)} />;
  const needle = q.trim().toLowerCase();
  const hasFilters = Boolean(needle) || category !== 'all' || filter !== 'all';

  const resume = useMemo(() => {
    if (!data || !user || hasFilters) return null;
    const last = (c) => Math.max(0, ...(stats[c.id]?.lessonIds || []).map((id) => progress[id] || 0));
    const started = data
      .filter((c) => last(c) > 0 && percentDone(stats[c.id], done) < 100)
      .sort((a, b) => last(b) - last(a));
    return started[0] || null;
  }, [data, stats, user, progress, done, hasFilters]);

  const filtered = useMemo(() => {
    if (!data) return [];
    let list = data;
    if (user && filter !== 'all') {
      list = list.filter((c) => {
        const p = percentDone(stats[c.id], done);
        if (filter === 'active') return p > 0 && p < 100;
        if (filter === 'done') return p === 100 && (stats[c.id]?.lessonIds?.length || 0) > 0;
        if (filter === 'new') return p === 0;
        return true;
      });
    } else if (!hasFilters && resume) {
      list = list.filter((c) => c.id !== resume.id);
    }
    return list;
  }, [data, resume, user, filter, stats, done, hasFilters]);

  const lessonsDone = done.size;
  const resumeStats = resume && stats[resume.id];
  const resumePct = resume ? percentDone(resumeStats, done) : 0;
  const resumeDone = resumeStats ? resumeStats.lessonIds.filter((id) => done.has(id)).length : 0;

  return (
    <main id="main-content" className={`dash ${user ? 'dash--side' : ''}`}>
      <div className="dash__main">
        <div className="phead">
          <div>
            <h1>{t('courses.title')}</h1>
            <p>{t('courses.subtitle')}</p>
          </div>
          <label className="searchbox">
            <span>{t('courses.searchLabel')}</span>
            <input type="search" placeholder={t('courses.searchPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>

        <div className="catbar" role="group" aria-label={t('courses.categoryLabel')}>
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

        <StateView loading={loading} error={error} onRetry={reload} skeleton={<CourseGridSkeleton count={6} />}>
          {resume && !hasFilters ? (
            <section className="resume" aria-labelledby="resume-title">
              <div className="resume__body">
                <p className="resume__eyebrow">{t('courses.resumeEyebrow')}</p>
                <h2 id="resume-title">{resume.title}</h2>
                <p className="resume__meta">
                  {t('courses.doneOf', {
                    done: resumeDone,
                    total: resumeStats ? countLessons(resumeStats.lessonIds.length) : '…',
                    pct: resumePct,
                  })}
                </p>
                <div className="progress" aria-hidden="true"><div className="progress__bar" style={{ width: `${resumePct}%` }} /></div>
              </div>
              <Link to={`/learn/${resume.id}`} className="btn btn--gold">
                {t('courses.resumeBtn')} <Icon name="arrowRight" size={20} />
              </Link>
            </section>
          ) : !hasFilters && (
            <section className="resume resume--hero" aria-labelledby="academy-hero-banner">
              <div className="resume__body">
                <p className="resume__eyebrow">Qolqanat Academy</p>
                <h2 id="academy-hero-banner">{t('landing.academyTitle')}</h2>
                <p className="resume__meta">{t('courses.subtitle')}</p>
              </div>
              <span className="sooncard__pill">{t('landing.glovePill')}</span>
            </section>
          )}

          <section className="csec" aria-labelledby="all-courses">
            <div className="csec__head">
              <h2 id="all-courses">
                {needle
                  ? t('courses.searchResults')
                  : category !== 'all'
                    ? t(`categories.${category}`)
                    : filter !== 'all'
                      ? filters.find((f) => f.id === filter)?.label
                      : resume
                        ? t('courses.otherCourses')
                        : t('courses.allCourses')}
              </h2>
              {user && data?.length > 0 && (
                <div className="fchips" role="group" aria-label={t('courses.allCourses')}>
                  {filters.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={`fchip ${filter === f.id ? 'is-on' : ''}`}
                      aria-pressed={filter === f.id}
                      onClick={() => setFilter(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {filtered.length ? (
              <div className="cgrid">{filtered.map(card)}</div>
            ) : (
              <EmptyState
                icon={needle ? 'search' : 'book'}
                title={needle ? t('courses.emptySearchTitle') : hasFilters ? t('courses.emptyFilterTitle') : t('courses.emptyAllTitle')}
                description={
                  needle
                    ? t('courses.emptySearchDesc', { q: q.trim() })
                    : hasFilters
                      ? t('courses.emptyFilterDesc')
                      : t('courses.emptyAllDesc')
                }
                action={
                  hasFilters ? (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => {
                        setQ('');
                        setCategory('all');
                        setFilter('all');
                      }}
                    >
                      {t('courses.resetFilters')}
                    </button>
                  ) : null
                }
              />
            )}
          </section>
        </StateView>
      </div>

      {user && (
        <aside className="dash__side" aria-label={t('courses.levelTitle')}>
          <LevelCard lessonsDone={lessonsDone} />
          <ActivityCalendar progress={progress} />
        </aside>
      )}
    </main>
  );
}
