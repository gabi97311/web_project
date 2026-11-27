import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { academy } from '../api';
import { useAuth } from '../AuthContext';
import { useFetch } from '../hooks/useFetch';
import { percentDone, useCourseStats } from '../hooks/useCourseStats';
import { useI18n } from '../i18n';
import { getProgress } from '../progress';
import CourseCard from '../components/CourseCard';
import Icon from '../components/Icon';
import { CourseGridSkeleton, EmptyState } from '../components/Skeleton';
import StateView from '../components/StateView';
import { ActivityCalendar, LevelCard } from '../components/Sidebar';

export default function Courses() {
  const { user } = useAuth();
  const { t, countLessons } = useI18n();
  const { data, error, loading, reload } = useFetch(() => academy.courses.list({ is_published: true }), []);
  const stats = useCourseStats(data);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');

  const filters = [
    { id: 'all', label: t('courses.all') },
    { id: 'active', label: t('courses.active') },
    { id: 'done', label: t('courses.done') },
    { id: 'new', label: t('courses.new') },
  ];

  const progress = user ? getProgress(user.id ?? user.username) : {};
  const done = new Set(Object.keys(progress));
  const pctOf = (c) => (user ? percentDone(stats[c.id], done) : undefined);
  const card = (c) => <CourseCard key={c.id} course={c} stats={stats[c.id]} pct={pctOf(c)} />;
  const needle = q.trim().toLowerCase();

  const resume = useMemo(() => {
    if (!data || !user) return null;
    const last = (c) => Math.max(0, ...(stats[c.id]?.lessonIds || []).map((id) => progress[id] || 0));
    const started = data
      .filter((c) => last(c) > 0 && percentDone(stats[c.id], done) < 100)
      .sort((a, b) => last(b) - last(a));
    return started[0] || null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, stats, user]);

  const filtered = useMemo(() => {
    if (!data) return [];
    let list = data;
    if (needle) {
      list = list.filter((c) => `${c.title} ${c.description || ''}`.toLowerCase().includes(needle));
    }
    if (user && filter !== 'all') {
      list = list.filter((c) => {
        const p = percentDone(stats[c.id], done);
        if (filter === 'active') return p > 0 && p < 100;
        if (filter === 'done') return p === 100 && (stats[c.id]?.lessonIds?.length || 0) > 0;
        if (filter === 'new') return p === 0;
        return true;
      });
    } else if (!needle && resume) {
      list = list.filter((c) => c.id !== resume.id);
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, needle, resume, user, filter, stats]);

  const lessonsDone = Object.keys(progress).length;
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

        <StateView loading={loading} error={error} onRetry={reload} skeleton={<CourseGridSkeleton count={6} />}>
          {resume && !needle && filter === 'all' ? (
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
          ) : !needle && filter === 'all' && (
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
                {needle ? t('courses.searchResults') : filter !== 'all' ? filters.find((f) => f.id === filter)?.label : resume ? t('courses.otherCourses') : t('courses.allCourses')}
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
                title={needle ? t('courses.emptySearchTitle') : filter !== 'all' ? t('courses.emptyFilterTitle') : t('courses.emptyAllTitle')}
                description={
                  needle
                    ? t('courses.emptySearchDesc', { q: q.trim() })
                    : filter !== 'all'
                      ? t('courses.emptyFilterDesc')
                      : t('courses.emptyAllDesc')
                }
                action={
                  needle || filter !== 'all' ? (
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      onClick={() => {
                        setQ('');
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
