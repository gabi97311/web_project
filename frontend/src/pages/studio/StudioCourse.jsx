import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { academy } from '../../api';
import { useFetch } from '../../hooks/useFetch';
import { validateOptionalUrl } from '../../validation';
import Breadcrumbs from '../../components/Breadcrumbs';
import Checkbox from '../../components/Checkbox';
import ConfirmDialog from '../../components/ConfirmDialog';
import Field from '../../components/Field';
import { RowsSkeleton } from '../../components/Skeleton';
import StateView from '../../components/StateView';
import { useToast } from '../../components/ToastContext';
import LessonForm from './LessonForm';

function CourseForm({ course, onSaved, onError }) {
  const toast = useToast();
  const [v, setV] = useState({
    title: course.title,
    description: course.description ?? '',
    cover_url: course.cover_url ?? '',
    is_published: course.is_published,
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const set = (name) => (e) => {
    setErrors((prev) => ({ ...prev, [name]: undefined }));
    setV((s) => ({ ...s, [name]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!v.title.trim()) nextErrors.title = 'Введите название курса';
    const urlErr = validateOptionalUrl(v.cover_url);
    if (urlErr) nextErrors.cover_url = urlErr;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setBusy(true);
    try {
      await academy.courses.update(course.id, {
        title: v.title.trim(),
        description: v.description.trim() || null,
        cover_url: v.cover_url.trim() || null,
        is_published: v.is_published,
      });
      onError('');
      toast.success('Изменения курса сохранены.');
      onSaved();
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel" onSubmit={submit} noValidate>
      <Field label="Название" value={v.title} onChange={set('title')} maxLength={200} error={errors.title} />
      <Field label="Описание" multiline optional value={v.description} onChange={set('description')} />
      <Field
        label="Ссылка на обложку"
        optional
        value={v.cover_url}
        onChange={set('cover_url')}
        maxLength={512}
        placeholder="https://…"
        error={errors.cover_url}
      />
      <Checkbox label="Опубликован (виден студентам)" checked={v.is_published} onChange={set('is_published')} />
      <div className="lform__actions">
        <button type="submit" className="btn btn--solid btn--sm" disabled={busy}>
          {busy ? 'Сохраняем…' : 'Сохранить курс'}
        </button>
      </div>
    </form>
  );
}

function ModuleBlock({ module, index, total, siblings, busy, run, reload, onRequestDelete }) {
  const [title, setTitle] = useState(module.title);
  const [editingLesson, setEditingLesson] = useState(null); // lesson | 'new' | null

  useEffect(() => {
    setTitle(module.title);
  }, [module.title]);

  const swap = (list, i, j, api) =>
    run(async () => {
      const a = list[i], b = list[j];
      // порядок хранится в order_index — меняем местами значения двух соседей
      await api.update(a.id, { order_index: b.order_index });
      await api.update(b.id, { order_index: a.order_index });
    }, 'Порядок обновлён.');

  return (
    <section className="mblock">
      <div className="mblock__head">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() =>
            title.trim() &&
            title.trim() !== module.title &&
            run(() => academy.modules.update(module.id, { title: title.trim() }), 'Название модуля обновлено.')
          }
          aria-label="Название модуля"
          maxLength={200}
        />
        <div className="row__actions">
          <button type="button" className="btn btn--ghost btn--sm" disabled={busy || index === 0} onClick={() => swap(siblings, index, index - 1, academy.modules)} aria-label="Переместить модуль выше">↑</button>
          <button type="button" className="btn btn--ghost btn--sm" disabled={busy || index === total - 1} onClick={() => swap(siblings, index, index + 1, academy.modules)} aria-label="Переместить модуль ниже">↓</button>
          <button
            type="button"
            className="btn btn--danger btn--sm"
            disabled={busy}
            onClick={() =>
              onRequestDelete({
                title: 'Удалить модуль?',
                message: `Модуль «${module.title}» и все входящие в него уроки будут удалены.`,
                confirmLabel: 'Удалить модуль',
                action: () => academy.modules.remove(module.id),
                successMsg: `Модуль «${module.title}» удалён.`,
              })
            }
          >
            Удалить
          </button>
        </div>
      </div>

      <ul className="rows">
        {module.lessons.map((l, i) => (
          <li key={l.id}>
            {editingLesson?.id === l.id ? (
              <LessonForm lesson={l} onCancel={() => setEditingLesson(null)} onSaved={() => { setEditingLesson(null); reload(); }} />
            ) : (
              <div className="row">
                <span className="row__main">
                  {l.title}
                  {l.is_interactive && <span className="badge badge--accent">перчатка · скоро</span>}
                </span>
                <div className="row__actions">
                  <button type="button" className="btn btn--ghost btn--sm" disabled={busy || i === 0} onClick={() => swap(module.lessons, i, i - 1, academy.lessons)} aria-label="Переместить урок выше">↑</button>
                  <button type="button" className="btn btn--ghost btn--sm" disabled={busy || i === module.lessons.length - 1} onClick={() => swap(module.lessons, i, i + 1, academy.lessons)} aria-label="Переместить урок ниже">↓</button>
                  <button type="button" className="btn btn--ghost btn--sm" disabled={busy} onClick={() => setEditingLesson(l)}>Изменить</button>
                  <button
                    type="button"
                    className="btn btn--danger btn--sm"
                    disabled={busy}
                    onClick={() =>
                      onRequestDelete({
                        title: 'Удалить урок?',
                        message: `Урок «${l.title}» будет удалён без возможности восстановления.`,
                        confirmLabel: 'Удалить урок',
                        action: () => academy.lessons.remove(l.id),
                        successMsg: `Урок «${l.title}» удалён.`,
                      })
                    }
                  >
                    Удалить
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>

      {editingLesson === 'new' ? (
        <LessonForm moduleId={module.id} onCancel={() => setEditingLesson(null)} onSaved={() => { setEditingLesson(null); reload(); }} />
      ) : (
        <button type="button" className="btn btn--ghost btn--sm" disabled={busy} onClick={() => setEditingLesson('new')}>
          + Добавить урок
        </button>
      )}
    </section>
  );
}

export default function StudioCourse() {
  const { courseId } = useParams();
  const toast = useToast();
  const { data, error, loading, reload } = useFetch(() => academy.tree(courseId), [courseId]);
  const [actionError, setActionError] = useState('');
  const [newModule, setNewModule] = useState('');
  const [moduleError, setModuleError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmState, setConfirmState] = useState(null);

  // Выполняет действие с блокировкой повторных кликов, затем перезагружает дерево курса.
  const run = async (fn, successMsg = '') => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
      setActionError('');
      if (successMsg) toast.success(successMsg);
      reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const addModule = (e) => {
    e.preventDefault();
    if (!newModule.trim()) {
      setModuleError('Введите название модуля');
      return;
    }
    setModuleError('');
    run(async () => {
      await academy.modules.create({ course_id: courseId, title: newModule.trim() });
      setNewModule('');
    }, 'Модуль добавлен.');
  };

  const handleConfirm = async () => {
    if (!confirmState) return;
    const { action, successMsg } = confirmState;
    setConfirmState(null);
    await run(action, successMsg);
  };

  return (
    <StateView loading={loading} error={error} onRetry={reload} skeleton={<div className="container page"><RowsSkeleton count={5} /></div>}>
      {data && (
        <main id="main-content" className="container page">
          <Breadcrumbs items={[{ label: 'Студия', to: '/studio' }, { label: data.course.title }]} />
          <div className="page__head">
            <h1>{data.course.title}</h1>
            <Link className="btn btn--ghost btn--sm" to={`/courses/${courseId}`}>Посмотреть как студент</Link>
          </div>
          {actionError && <p className="alert" role="alert">{actionError}</p>}

          <h2 className="h2">О курсе</h2>
          <CourseForm course={data.course} onSaved={reload} onError={setActionError} />

          <h2 className="h2">Модули и уроки</h2>
          {data.modules.map((m, i) => (
            <ModuleBlock
              key={m.id}
              module={m}
              index={i}
              total={data.modules.length}
              siblings={data.modules}
              busy={busy}
              run={run}
              reload={reload}
              onRequestDelete={setConfirmState}
            />
          ))}
          <form className="inline-form" onSubmit={addModule} noValidate>
            <Field
              label="Новый модуль"
              placeholder="Название модуля"
              maxLength={200}
              value={newModule}
              error={moduleError}
              onChange={(e) => {
                setNewModule(e.target.value);
                if (moduleError) setModuleError('');
              }}
            />
            <button type="submit" className="btn btn--solid" disabled={busy}>
              Добавить модуль
            </button>
          </form>

          <ConfirmDialog
            open={Boolean(confirmState)}
            title={confirmState?.title || ''}
            message={confirmState?.message || ''}
            confirmLabel={confirmState?.confirmLabel || 'Удалить'}
            danger
            busy={busy}
            onConfirm={handleConfirm}
            onCancel={() => setConfirmState(null)}
          />
        </main>
      )}
    </StateView>
  );
}
