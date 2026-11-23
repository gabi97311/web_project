import { Link, useParams } from 'react-router-dom';
import { academy } from '../api';
import { useAuth } from '../AuthContext';
import { useFetch } from '../hooks/useFetch';
import { LESSONS, MODULES, plural } from '../format';
import { getDone } from '../progress';
import Breadcrumbs from '../components/Breadcrumbs';
import Icon from '../components/Icon';
import { Cover } from '../components/CourseCard';
import StateView from '../components/StateView';

export default function CourseDetail() {
  const { courseId } = useParams();
  const { user } = useAuth();
  const { data, error, loading, reload } = useFetch(() => academy.tree(courseId), [courseId]);

  const done = user ? getDone(user.id ?? user.username) : new Set();

  return (
    <StateView loading={loading} error={error} onRetry={reload}>
      {data && (() => {
        const { course, modules } = data;
        const all = modules.flatMap((m) => m.lessons);
        const doneCount = all.filter((l) => done.has(l.id)).length;
        const next = all.find((l) => !done.has(l.id)) || all[0];

        return (
          <div className="container page">
            <Breadcrumbs items={[{ label: 'Курсы', to: '/courses' }, { label: course.title }]} />
            <div className="course">
              <div className="course__info">
                <h1>{course.title}</h1>
                <p className="course__desc">{course.description}</p>
                <p className="course__meta">
                  {plural(modules.length, MODULES)} · {plural(all.length, LESSONS)}
                  {user && all.length > 0 && ` · пройдено ${doneCount} из ${all.length}`}
                </p>
                {next ? (
                  <Link
                    to={user ? `/learn/${course.id}/${next.id}` : '/login'}
                    state={user ? undefined : { notice: 'Войдите, чтобы начать обучение.' }}
                    className="btn btn--solid"
                  >
                    {!user ? 'Войти и начать' : doneCount ? 'Продолжить' : 'Начать курс'}
                  </Link>
                ) : (
                  <p className="empty">В курсе пока нет уроков.</p>
                )}
              </div>
              <Cover course={course} className="cover--lg" />
            </div>

            {modules.length > 0 && (
              <section className="syllabus">
                <h2>Программа курса</h2>
                {modules.map((m, i) => (
                  <details key={m.id} className="module" open={i === 0}>
                    <summary>
                      <span>{i + 1}. {m.title}</span>
                      <small>{plural(m.lessons.length, LESSONS)}</small>
                    </summary>
                    <ul>
                      {m.lessons.map((l) => (
                        <li key={l.id}>
                          <span className={`dot ${done.has(l.id) ? 'dot--done' : ''}`} aria-hidden="true">
                            {done.has(l.id) && <Icon name="check" size={14} />}
                          </span>
                          <span>{l.title}</span>
                          {done.has(l.id) && <span className="sr-only">(пройден)</span>}
                          {l.is_interactive && <span className="badge badge--accent">с перчаткой</span>}
                        </li>
                      ))}
                    </ul>
                  </details>
                ))}
              </section>
            )}
          </div>
        );
      })()}
    </StateView>
  );
}
