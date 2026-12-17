import { Link, useParams } from 'react-router-dom';
import { academy } from '../api';
import { useAuth } from '../AuthContext';
import { useFetch } from '../hooks/useFetch';
import { useProgress } from '../hooks/useProgress';
import { useI18n } from '../i18n';
import Breadcrumbs from '../components/Breadcrumbs';
import Icon from '../components/Icon';
import { Cover } from '../components/CourseCard';
import { CourseDetailSkeleton, EmptyState } from '../components/Skeleton';
import StateView from '../components/StateView';

export default function CourseDetail() {
  const { courseId } = useParams();
  const { user } = useAuth();
  const { t, countModules, countLessons } = useI18n();
  const { data, error, loading, reload } = useFetch(() => academy.tree(courseId), [courseId]);
  const { done } = useProgress();

  return (
    <StateView loading={loading} error={error} onRetry={reload} skeleton={<CourseDetailSkeleton />}>
      {data && (() => {
        const { course, modules } = data;
        const all = modules.flatMap((m) => m.lessons);
        const doneCount = all.filter((l) => done.has(l.id)).length;
        const next = all.find((l) => !done.has(l.id)) || all[0];

        return (
          <main id="main-content" className="container page">
            <Breadcrumbs items={[{ label: t('nav.courses'), to: '/courses' }, { label: course.title }]} />
            <div className="course">
              <div className="course__info">
                <span className="badge">{t(`categories.${course.category || 'basics'}`)}</span>
                <h1>{course.title}</h1>
                {course.description && <p className="course__desc">{course.description}</p>}
                <p className="course__meta">
                  {countModules(modules.length)} · {countLessons(all.length)}
                  {user && all.length > 0 && ` · ${t('courseDetail.doneMeta', { done: doneCount, total: all.length })}`}
                </p>
                {next ? (
                  <Link
                    to={user ? `/learn/${course.id}/${next.id}` : '/login'}
                    state={user ? undefined : { from: { pathname: `/learn/${course.id}/${next.id}` }, notice: t('courseDetail.loginToStart') }}
                    className="btn btn--solid"
                  >
                    {!user ? t('courseDetail.btnLoginStart') : doneCount ? t('courseDetail.btnContinue') : t('courseDetail.btnStart')}
                    <Icon name="arrowRight" size={18} />
                  </Link>
                ) : (
                  <p className="empty">{t('courseDetail.noLessons')}</p>
                )}
              </div>
              <Cover course={course} className="cover--lg" />
            </div>

            {modules.length > 0 ? (
              <section className="syllabus" aria-labelledby="syllabus-title">
                <h2 id="syllabus-title">{t('courseDetail.syllabus')}</h2>
                {modules.map((m, i) => (
                  <details key={m.id} className="module" open={i === 0}>
                    <summary>
                      <span>{i + 1}. {m.title}</span>
                      <small>{countLessons(m.lessons.length)}</small>
                    </summary>
                    <ul>
                      {m.lessons.map((l) => {
                        const isDone = done.has(l.id);
                        const target = user ? `/learn/${course.id}/${l.id}` : '/login';
                        const linkState = user
                          ? undefined
                          : { from: { pathname: `/learn/${course.id}/${l.id}` }, notice: t('courseDetail.loginToOpen') };

                        return (
                          <li key={l.id}>
                            <Link to={target} state={linkState} className="module__link">
                              <span className={`dot ${isDone ? 'dot--done' : ''}`} aria-hidden="true">
                                {isDone && <Icon name="check" size={14} />}
                              </span>
                              <span className="module__title">{l.title}</span>
                              {l.is_interactive && <span className="badge badge--accent">{t('courseDetail.gloveSoon')}</span>}
                              <Icon name="chevronRight" size={16} className="module__arrow" />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                ))}
              </section>
            ) : (
              <EmptyState
                icon="book"
                title={t('courseDetail.emptyTitle')}
                description={t('courseDetail.emptyDesc')}
              />
            )}
          </main>
        );
      })()}
    </StateView>
  );
}
