import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { academy } from '../api';
import { useAuth } from '../AuthContext';
import { useFetch } from '../hooks/useFetch';
import { useProgress } from '../hooks/useProgress';
import { useI18n } from '../i18n';
import Breadcrumbs from '../components/Breadcrumbs';
import Icon, { PlayIcon } from '../components/Icon';
import LessonBody from '../components/LessonBody';
import Ring from '../components/Ring';
import { LessonSkeleton } from '../components/Skeleton';
import StateView from '../components/StateView';
import { useToast } from '../components/ToastContext';

/**
 * Структура курса: прогресс, модули и уроки. Состояние урока видно не только цветом:
 *  • пройден — заполненный кружок с галочкой;
 *  • текущий — тёмный кружок со значком «играть», жирный шрифт, полоска слева и надпись «Сейчас»;
 *  • впереди — пустой кружок с номером.
 */
function OutlineBody({ course, modules, courseId, lessonId, done, pct, doneCount, total, activeRef }) {
  const { t } = useI18n();
  let n = 0;
  return (
    <>
      <div className="cprog">
        <Ring value={pct} size={56} stroke={6}>{pct}%</Ring>
        <div>
          <Link to={`/courses/${courseId}`} className="cprog__title">{course.title}</Link>
          <p className="cprog__meta">{t('lesson.doneOf', { done: doneCount, total })}</p>
          <div className="progress" role="progressbar" aria-label={t('courseDetail.syllabus')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <div className="progress__bar" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      {modules.map((m, mi) => (
        <section key={m.id} className="cmod">
          <h2>{t('lesson.moduleNum', { n: mi + 1 })}. {m.title}</h2>
          <ol>
            {m.lessons.map((l) => {
              n += 1;
              const active = l.id === lessonId;
              const isDone = done.has(l.id);
              return (
                <li key={l.id}>
                  <Link
                    to={`/learn/${courseId}/${l.id}`}
                    ref={active ? activeRef : undefined}
                    className={`citem ${active ? 'is-active' : ''} ${isDone ? 'is-done' : ''}`}
                    aria-current={active ? 'page' : undefined}
                  >
                    <span className="citem__mark" aria-hidden="true">
                      {active ? <PlayIcon size={12} /> : isDone ? <Icon name="check" size={16} /> : n}
                    </span>
                    <span className="citem__title">{l.title}</span>
                    {l.is_interactive && <span className="badge badge--accent">{t('courseDetail.gloveSoon')}</span>}
                    {active && <span className="badge">{t('lesson.nowBadge')}</span>}
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </>
  );
}

/** Десктоп: боковая панель, при смене урока прокручивается к текущему уроку. */
function OutlineAside(props) {
  const boxRef = useRef(null);
  const activeRef = useRef(null);
  useEffect(() => {
    const box = boxRef.current;
    const el = activeRef.current;
    if (box && el) box.scrollTop = Math.max(0, el.offsetTop - box.clientHeight / 2);
  }, [props.lessonId]);
  return (
    <aside className="lesson__side" aria-label="Структура курса" ref={boxRef}>
      <OutlineBody {...props} activeRef={activeRef} />
    </aside>
  );
}

/** Телефон и планшет: свёрнутое содержание над уроком — переключить урок можно, не листая весь конспект. */
function OutlineMobile({ index, ...props }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [props.lessonId]);
  return (
    <details className="outline-m" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="outline-m__sum">
          {t('lesson.lessonOf', { cur: index + 1, total: props.total })}
          <small>{t('lesson.doneOf', { done: props.doneCount, total: props.total })} · {t('lesson.outlineSummary')}</small>
        </span>
      </summary>
      <div className="outline-m__body">
        <OutlineBody {...props} />
      </div>
    </details>
  );
}

/** Узкий левый icon-rail в стиле референса: круговой прогресс вверху + квадратные иконки уроков. */
function LessonRail({ courseId, all, lessonId, done, pct }) {
  return (
    <aside className="lrail" aria-label="Course progress rail">
      <div className="lrail__ring">
        <Ring value={pct} size={50} stroke={5}>{pct}%</Ring>
      </div>
      <ol className="lrail__list">
        {all.map((l, i) => {
          const active = l.id === lessonId;
          const isDone = done.has(l.id);
          return (
            <li key={l.id}>
              <Link
                to={`/learn/${courseId}/${l.id}`}
                className={`lrail__btn ${active ? 'is-active' : ''} ${isDone ? 'is-done' : ''}`}
                title={`${i + 1}. ${l.title}`}
                aria-label={`${i + 1}. ${l.title}`}
                aria-current={active ? 'page' : undefined}
              >
                {active ? <Icon name="book" size={18} /> : isDone ? <Icon name="check" size={18} /> : <span>{i + 1}</span>}
              </Link>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}

export default function Lesson() {
  const { courseId, lessonId } = useParams();
  const { t } = useI18n();
  const toast = useToast();

  const { done, setLessonDone } = useProgress();
  const [savingProgress, setSavingProgress] = useState(false);
  const [justDone, setJustDone] = useState(false); // отметили только что — показываем более заметное подтверждение
  const actionRef = useRef(null);
  const refocus = useRef(false);
  const tree = useFetch(() => academy.tree(courseId), [courseId]);
  const lesson = useFetch(
    () => (lessonId ? academy.lessons.get(lessonId) : Promise.resolve(null)),
    [lessonId]
  );

  const isDone = done.has(lessonId);

  useEffect(() => setJustDone(false), [lessonId]);
  // Кнопка, на которую нажали, после отметки заменяется другой — возвращаем фокус, чтобы клавиатура не терялась.
  useEffect(() => {
    if (refocus.current) {
      refocus.current = false;
      actionRef.current?.focus();
    }
  }, [isDone]);

  const all = tree.data ? tree.data.modules.flatMap((m) => m.lessons) : [];

  // /learn/:courseId без урока → первый непройденный
  if (tree.data && !lessonId) {
    const first = all.find((l) => !done.has(l.id)) || all[0];
    return first
      ? <Navigate to={`/learn/${courseId}/${first.id}`} replace />
      : <Navigate to={`/courses/${courseId}`} replace />;
  }

  const idx = all.findIndex((l) => l.id === lessonId);
  const prev = idx > 0 ? all[idx - 1] : null;
  const next = idx >= 0 && idx < all.length - 1 ? all[idx + 1] : null;
  const moduleIndex = tree.data ? tree.data.modules.findIndex((m) => m.lessons.some((l) => l.id === lessonId)) : -1;

  const toggleDone = async () => {
    if (savingProgress || !lessonId) return;
    const nextState = !isDone;
    setSavingProgress(true);
    refocus.current = true;
    try {
      await setLessonDone(lessonId, nextState, {
        courseId,
        courseCategory: tree.data?.course?.category || 'basics',
      });
      setJustDone(nextState);
      if (nextState) toast.success(t('lesson.toastDone'));
      else toast.info(t('lesson.toastUndone'));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingProgress(false);
    }
  };

  const doneCount = all.filter((l) => done.has(l.id)).length;
  const pct = all.length ? Math.round((100 * doneCount) / all.length) : 0;
  const courseComplete = isDone && all.length > 0 && doneCount === all.length;

  const outline = tree.data && {
    course: tree.data.course,
    modules: tree.data.modules,
    courseId,
    lessonId,
    done,
    pct,
    doneCount,
    total: all.length,
  };

  return (
    <StateView loading={tree.loading} error={tree.error} onRetry={tree.reload} skeleton={<LessonSkeleton />}>
      {tree.data && (
        <div className="lesson">
          <Breadcrumbs
            items={[
              { label: t('nav.courses'), to: '/courses' },
              { label: tree.data.course.title, to: `/courses/${courseId}` },
              { label: lesson.data?.title },
            ]}
          />

          <OutlineMobile {...outline} index={Math.max(idx, 0)} />

          <div className="lesson__grid lesson__grid--rail">
            <LessonRail courseId={courseId} all={all} lessonId={lessonId} done={done} pct={pct} />

            {/* Главное: заголовок с синими кнопками < >, видео, практика, конспект */}
            <main id="main-content" className="lesson__main">
              <StateView loading={lesson.loading} error={lesson.error} onRetry={lesson.reload}>
                {lesson.data && (
                  <article>
                    {idx >= 0 && (
                      <p className="lesson__eyebrow">
                        {moduleIndex >= 0 && `${t('lesson.moduleNum', { n: moduleIndex + 1 })} · `}
                        {t('lesson.lessonOf', { cur: idx + 1, total: all.length })}
                      </p>
                    )}
                    <div className="lesson__head">
                      <div className="lesson__titlewrap">
                        <h1>{lesson.data.title}</h1>
                        {isDone && <span className="badge badge--ok"><Icon name="check" size={16} /> {t('lesson.doneBadge')}</span>}
                      </div>
                      {(prev || next) && (
                        <div className="lesson__toparrows" aria-label="Quick navigation">
                          {prev ? (
                            <Link to={`/learn/${courseId}/${prev.id}`} className="sqbtn" aria-label={t('lesson.prevLesson')} title={prev.title}>
                              <Icon name="chevronLeft" size={20} />
                            </Link>
                          ) : (
                            <span className="sqbtn is-disabled" aria-hidden="true"><Icon name="chevronLeft" size={20} /></span>
                          )}
                          {next ? (
                            <Link to={`/learn/${courseId}/${next.id}`} className="sqbtn" aria-label={t('lesson.nextLesson')} title={next.title}>
                              <Icon name="chevronRight" size={20} />
                            </Link>
                          ) : (
                            <span className="sqbtn is-disabled" aria-hidden="true"><Icon name="chevronRight" size={20} /></span>
                          )}
                        </div>
                      )}
                    </div>

                    <LessonBody lesson={lesson.data} />

                    <div role="status">
                      {isDone ? (
                        <section className="donebox donebox--done" aria-label={t('lesson.doneTitle')}>
                          <span className="donebox__icon" aria-hidden="true"><Icon name="check" size={30} /></span>
                          <div className="donebox__text">
                            <h2>{courseComplete ? t('lesson.doneTitleCourse') : justDone ? t('lesson.doneTitleJust') : t('lesson.doneTitle')}</h2>
                            <p>{t('lesson.doneSub', { done: doneCount, total: all.length, pct })}</p>
                          </div>
                          <div className="donebox__actions">
                            {next && !courseComplete ? (
                              <Link ref={actionRef} className="btn btn--solid" to={`/learn/${courseId}/${next.id}`}>
                                {t('lesson.nextLesson')} <Icon name="arrowRight" size={20} />
                              </Link>
                            ) : (
                              <Link ref={actionRef} className="btn btn--solid" to={`/courses/${courseId}`}>{t('lesson.toCourse')}</Link>
                            )}
                            <button type="button" className="btn btn--ghost" onClick={toggleDone}>{t('lesson.unmark')}</button>
                          </div>
                        </section>
                      ) : (
                        <section className="donebox" aria-label={t('lesson.finishTitle')}>
                          <span className="donebox__icon" aria-hidden="true"><Icon name="flag" size={26} /></span>
                          <div className="donebox__text">
                            <h2>{t('lesson.finishTitle')}</h2>
                            <p>{t('lesson.finishSub')}</p>
                          </div>
                          <div className="donebox__actions">
                            <button ref={actionRef} type="button" className="btn btn--solid" onClick={toggleDone}>
                              <Icon name="check" size={20} /> {t('lesson.markDone')}
                            </button>
                          </div>
                        </section>
                      )}
                    </div>

                    {(prev || next) && (
                      <nav className="lessonnav" aria-label="Lesson navigation">
                        {prev && (
                          <Link className="btn btn--ghost lessonnav__btn" to={`/learn/${courseId}/${prev.id}`}>
                            <span className="lessonnav__label"><Icon name="chevronLeft" size={16} /> {t('lesson.prevLesson')}</span>
                            <span className="lessonnav__title">{prev.title}</span>
                          </Link>
                        )}
                        {next && (
                          <Link className="btn btn--ghost lessonnav__btn lessonnav__btn--next" to={`/learn/${courseId}/${next.id}`}>
                            <span className="lessonnav__label">{t('lesson.nextLesson')} <Icon name="chevronRight" size={16} /></span>
                            <span className="lessonnav__title">{next.title}</span>
                          </Link>
                        )}
                      </nav>
                    )}
                  </article>
                )}
              </StateView>
            </main>

            <OutlineAside {...outline} />
          </div>

          {lesson.data && (
            <nav className="lesson-dock" aria-label="Lesson controls">
              {prev ? (
                <Link className="lesson-dock__nav" to={`/learn/${courseId}/${prev.id}`}>
                  <Icon name="chevronLeft" size={20} />
                  <span>{t('lesson.dockBack')}</span>
                </Link>
              ) : (
                <span className="lesson-dock__nav is-disabled" aria-hidden="true">
                  <Icon name="chevronLeft" size={20} />
                  <span>{t('lesson.dockBack')}</span>
                </span>
              )}

              <button
                type="button"
                className={`lesson-dock__done ${isDone ? 'is-done' : ''}`}
                onClick={toggleDone}
              >
                <Icon name="check" size={18} />
                <span>{isDone ? t('lesson.dockDone') : t('lesson.dockFinish')}</span>
              </button>

              {next ? (
                <Link className="lesson-dock__nav" to={`/learn/${courseId}/${next.id}`}>
                  <span>{t('lesson.dockNext')}</span>
                  <Icon name="chevronRight" size={20} />
                </Link>
              ) : (
                <Link className="lesson-dock__nav" to={`/courses/${courseId}`}>
                  <span>{t('lesson.dockCourse')}</span>
                  <Icon name="chevronRight" size={20} />
                </Link>
              )}
            </nav>
          )}
        </div>
      )}
    </StateView>
  );
}
