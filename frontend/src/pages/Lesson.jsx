import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { academy } from '../api';
import { useAuth } from '../AuthContext';
import { useFetch } from '../hooks/useFetch';
import { getDone, setLessonDone } from '../progress';
import Breadcrumbs from '../components/Breadcrumbs';
import Icon, { PlayIcon } from '../components/Icon';
import LessonBody from '../components/LessonBody';
import Ring from '../components/Ring';
import StateView from '../components/StateView';

/**
 * Структура курса: прогресс, модули и уроки. Состояние урока видно не только цветом:
 *  • пройден — заполненный кружок с галочкой;
 *  • текущий — тёмный кружок со значком «играть», жирный шрифт, полоска слева и надпись «Сейчас»;
 *  • впереди — пустой кружок с номером.
 */
function OutlineBody({ course, modules, courseId, lessonId, done, pct, doneCount, total, activeRef }) {
  let n = 0;
  return (
    <>
      <div className="cprog">
        <Ring value={pct} size={56} stroke={6}>{pct}%</Ring>
        <div>
          <Link to={`/courses/${courseId}`} className="cprog__title">{course.title}</Link>
          <p className="cprog__meta">Пройдено {doneCount} из {total}</p>
          <div className="progress" role="progressbar" aria-label="Прогресс по курсу" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <div className="progress__bar" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      {modules.map((m, mi) => (
        <section key={m.id} className="cmod">
          <h2>Модуль {mi + 1}. {m.title}</h2>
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
                    {isDone && <span className="sr-only">(пройден)</span>}
                    {l.is_interactive && <span className="badge badge--accent">перчатка</span>}
                    {active && <span className="badge">Сейчас</span>}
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
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [props.lessonId]);
  return (
    <details className="outline-m" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="outline-m__sum">
          Урок {index + 1} из {props.total}
          <small>Пройдено {props.doneCount} из {props.total} · содержание курса</small>
        </span>
      </summary>
      <div className="outline-m__body">
        <OutlineBody {...props} />
      </div>
    </details>
  );
}

export default function Lesson() {
  const { courseId, lessonId } = useParams();
  const { user } = useAuth();
  const userKey = user.id ?? user.username;

  const [done, setDone] = useState(() => getDone(userKey));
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

  const toggleDone = () => {
    refocus.current = true;
    setLessonDone(userKey, lessonId, !isDone);
    setDone(getDone(userKey));
    setJustDone(!isDone);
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
    <StateView loading={tree.loading} error={tree.error} onRetry={tree.reload}>
      {tree.data && (
        <div className="lesson">
          <Breadcrumbs
            items={[
              { label: 'Курсы', to: '/courses' },
              { label: tree.data.course.title, to: `/courses/${courseId}` },
              { label: lesson.data?.title },
            ]}
          />

          <OutlineMobile {...outline} index={Math.max(idx, 0)} />

          <div className="lesson__grid">
            {/* Главное — слева: видео, практика, конспект, затем отметка «пройдено» и переходы */}
            <main className="lesson__main">
              <StateView loading={lesson.loading} error={lesson.error} onRetry={lesson.reload}>
                {lesson.data && (
                  <article>
                    {idx >= 0 && (
                      <p className="lesson__eyebrow">
                        {moduleIndex >= 0 && `Модуль ${moduleIndex + 1} · `}Урок {idx + 1} из {all.length}
                      </p>
                    )}
                    <div className="lesson__head">
                      <h1>{lesson.data.title}</h1>
                      {isDone && <span className="badge badge--ok"><Icon name="check" size={16} /> Пройден</span>}
                    </div>

                    <LessonBody lesson={lesson.data} />

                    {/* role=status: смена состояния озвучивается скринридером, а видна — значком, заголовком и текстом */}
                    <div role="status">
                      {isDone ? (
                        <section className="donebox donebox--done" aria-label="Урок пройден">
                          <span className="donebox__icon" aria-hidden="true"><Icon name="check" size={30} /></span>
                          <div className="donebox__text">
                            <h2>{courseComplete ? 'Курс пройден!' : justDone ? 'Отлично! Урок пройден' : 'Урок пройден'}</h2>
                            <p>Пройдено уроков: {doneCount} из {all.length} ({pct}%).</p>
                          </div>
                          <div className="donebox__actions">
                            {next && !courseComplete ? (
                              <Link ref={actionRef} className="btn btn--solid" to={`/learn/${courseId}/${next.id}`}>
                                Следующий урок <Icon name="arrowRight" size={20} />
                              </Link>
                            ) : (
                              <Link ref={actionRef} className="btn btn--solid" to={`/courses/${courseId}`}>К странице курса</Link>
                            )}
                            <button type="button" className="btn btn--ghost" onClick={toggleDone}>Снять отметку</button>
                          </div>
                        </section>
                      ) : (
                        <section className="donebox" aria-label="Завершение урока">
                          <span className="donebox__icon" aria-hidden="true"><Icon name="flag" size={26} /></span>
                          <div className="donebox__text">
                            <h2>Закончили урок?</h2>
                            <p>Отметьте его, чтобы сохранить прогресс.</p>
                          </div>
                          <div className="donebox__actions">
                            <button ref={actionRef} type="button" className="btn btn--solid" onClick={toggleDone}>
                              <Icon name="check" size={20} /> Отметить как пройденный
                            </button>
                          </div>
                        </section>
                      )}
                    </div>

                    {(prev || next) && (
                      <nav className="lessonnav" aria-label="Переход между уроками">
                        {prev && (
                          <Link className="btn btn--ghost lessonnav__btn" to={`/learn/${courseId}/${prev.id}`}>
                            <span className="lessonnav__label"><Icon name="chevronLeft" size={16} /> Предыдущий урок</span>
                            <span className="lessonnav__title">{prev.title}</span>
                          </Link>
                        )}
                        {next && (
                          <Link className="btn btn--ghost lessonnav__btn lessonnav__btn--next" to={`/learn/${courseId}/${next.id}`}>
                            <span className="lessonnav__label">Следующий урок <Icon name="chevronRight" size={16} /></span>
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
        </div>
      )}
    </StateView>
  );
}
