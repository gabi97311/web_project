import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { academy } from '../api';
import { useAuth } from '../AuthContext';
import { useFetch } from '../hooks/useFetch';
import { percentDone, useCourseStats } from '../hooks/useCourseStats';
import { LESSONS, plural } from '../format';
import { getProgress } from '../progress';
import CourseCard from '../components/CourseCard';
import Icon from '../components/Icon';
import StateView from '../components/StateView';
import { ActivityCalendar, LevelCard } from '../components/Sidebar';

export default function Courses() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useFetch(() => academy.courses.list({ is_published: true }), []);
  const stats = useCourseStats(data);
  const [q, setQ] = useState('');

  const progress = user ? getProgress(user.id ?? user.username) : {};
  const done = new Set(Object.keys(progress));
  const pctOf = (c) => (user ? percentDone(stats[c.id], done) : undefined);
  const card = (c) => <CourseCard key={c.id} course={c} stats={stats[c.id]} pct={pctOf(c)} />;
  const needle = q.trim().toLowerCase();

  // «Продолжить» — один курс: тот, где последний раз отмечали урок и он ещё не пройден до конца.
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
    if (needle) return data.filter((c) => `${c.title} ${c.description || ''}`.toLowerCase().includes(needle));
    // Курс из блока «Продолжить» второй раз не показываем.
    return resume ? data.filter((c) => c.id !== resume.id) : data;
  }, [data, needle, resume]);

  const lessonsDone = Object.keys(progress).length;
  const resumeStats = resume && stats[resume.id];
  const resumePct = resume ? percentDone(resumeStats, done) : 0;
  const resumeDone = resumeStats ? resumeStats.lessonIds.filter((id) => done.has(id)).length : 0;

  return (
    <div className={`dash ${user ? 'dash--side' : ''}`}>
      <div className="dash__main">
        <div className="phead">
          <div>
            <h1>Курсы</h1>
            <p>Выберите курс и учитесь в своём темпе.</p>
          </div>
          <label className="searchbox">
            <span>Поиск по курсам</span>
            <input type="search" placeholder="Например, алфавит" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>

        <StateView loading={loading} error={error} onRetry={reload}>
          {resume && !needle && (
            <section className="resume" aria-labelledby="resume-title">
              <div className="resume__body">
                <p className="resume__eyebrow">Продолжить обучение</p>
                <h2 id="resume-title">{resume.title}</h2>
                <p className="resume__meta">
                  Пройдено {resumeDone} из {resumeStats ? plural(resumeStats.lessonIds.length, LESSONS) : '…'} ({resumePct}%)
                </p>
                <div className="progress" aria-hidden="true"><div className="progress__bar" style={{ width: `${resumePct}%` }} /></div>
              </div>
              <Link to={`/learn/${resume.id}`} className="btn btn--gold">
                Продолжить <Icon name="arrowRight" size={20} />
              </Link>
            </section>
          )}

          <section className="csec" aria-labelledby="all-courses">
            <h2 id="all-courses">{needle ? 'Результаты поиска' : resume ? 'Другие курсы' : 'Все курсы'}</h2>
            {filtered.length ? (
              <div className="cgrid">{filtered.map(card)}</div>
            ) : (
              <p className="empty">{needle ? 'Ничего не найдено. Попробуйте другое слово.' : 'Опубликованных курсов пока нет.'}</p>
            )}
          </section>
        </StateView>
      </div>

      {user && (
        <aside className="dash__side" aria-label="Ваш прогресс">
          <LevelCard lessonsDone={lessonsDone} />
          <ActivityCalendar progress={progress} />
        </aside>
      )}
    </div>
  );
}
