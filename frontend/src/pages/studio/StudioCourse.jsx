import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { onTabListKeyDown } from '../../a11yKeys';
import { academy } from '../../api';
import { useFetch } from '../../hooks/useFetch';
import { COURSE_CATEGORIES } from '../../hooks/useProgress';
import { useI18n } from '../../i18n';
import { validateOptionalUrl } from '../../validation';
import Breadcrumbs from '../../components/Breadcrumbs';
import Checkbox from '../../components/Checkbox';
import ConfirmDialog from '../../components/ConfirmDialog';
import { Cover } from '../../components/CourseCard';
import Field from '../../components/Field';
import Icon from '../../components/Icon';
import { EmptyState, RowsSkeleton } from '../../components/Skeleton';
import StateView from '../../components/StateView';
import { useToast } from '../../components/ToastContext';
import FileUploader from './FileUploader';
import LessonCsvImport from './LessonCsvImport';
import LessonForm from './LessonForm';
import StorageLibrary from './StorageLibrary';

function CourseSettings({ course, modulesCount, lessonsCount, onSaved, onError }) {
  const toast = useToast();
  const { t } = useI18n();
  const [v, setV] = useState({
    title: course.title,
    description: course.description ?? '',
    category: course.category || 'basics',
    cover_file_id: course.cover_file_id ?? null,
    cover_url: course.cover_url ?? '',
    is_published: course.is_published,
    is_archived: Boolean(course.is_archived),
  });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setV({
      title: course.title,
      description: course.description ?? '',
      category: course.category || 'basics',
      cover_file_id: course.cover_file_id ?? null,
      cover_url: course.cover_url ?? '',
      is_published: course.is_published,
      is_archived: Boolean(course.is_archived),
    });
  }, [course]);

  const set = (name) => (e) => {
    setErrors((prev) => ({ ...prev, [name]: undefined }));
    setV((s) => ({ ...s, [name]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!v.title.trim()) nextErrors.title = 'Введите название курса';
    const urlErr = !v.cover_file_id ? validateOptionalUrl(v.cover_url) : '';
    if (urlErr) nextErrors.cover_url = urlErr;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setBusy(true);
    try {
      await academy.courses.update(course.id, {
        title: v.title.trim(),
        description: v.description.trim() || null,
        category: v.category || 'basics',
        cover_file_id: v.cover_file_id || null,
        cover_url: v.cover_file_id ? null : v.cover_url.trim() || null,
        is_published: v.is_archived ? false : v.is_published,
        is_archived: v.is_archived,
      });
      onError('');
      toast.success('Настройки курса сохранены.');
      onSaved();
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const previewCourse = {
    ...course,
    title: v.title.trim() || 'Название курса',
    description: v.description.trim(),
    cover_file_id: v.cover_file_id,
    cover_url: v.cover_file_id ? null : v.cover_url.trim() || null,
  };

  return (
    <div className="csettings">
      <form className="panel csettings__form" onSubmit={submit} noValidate>
        <Field label="Название курса" value={v.title} onChange={set('title')} maxLength={200} error={errors.title} />
        <div className="field">
          <label htmlFor="course-settings-category">{t('courses.categoryLabel')}</label>
          <select
            id="course-settings-category"
            className="select-input"
            value={v.category}
            onChange={set('category')}
          >
            {COURSE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {t(`categories.${cat}`)}
              </option>
            ))}
          </select>
        </div>
        <Field
          label="Описание"
          multiline
          optional
          value={v.description}
          onChange={set('description')}
          placeholder="Чему научится студент и для кого этот курс…"
        />

        <FileUploader
          kind="image"
          label="Обложка курса"
          hint="Загрузите фото в S3 (рекомендуется 16:9) или выберите из медиатеки."
          fileId={v.cover_file_id}
          externalUrl={v.cover_url}
          externalPlaceholder="https://…/cover.jpg"
          disabled={busy}
          onChangeFileId={(fid) => setV((s) => ({ ...s, cover_file_id: fid }))}
          onChangeExternalUrl={(url) => {
            setErrors((prev) => ({ ...prev, cover_url: undefined }));
            setV((s) => ({ ...s, cover_url: url }));
          }}
        />
        {errors.cover_url && <p className="field__err" role="alert">{errors.cover_url}</p>}

        <Checkbox
          label="Опубликован (виден студентам в каталоге)"
          checked={v.is_archived ? false : v.is_published}
          disabled={v.is_archived}
          onChange={set('is_published')}
        />
        <Checkbox
          label="Архивирован (скрыт из каталога студентов)"
          checked={v.is_archived}
          onChange={(e) =>
            setV((s) => ({
              ...s,
              is_archived: e.target.checked,
              is_published: e.target.checked ? false : s.is_published,
            }))
          }
        />

        <div className="lform__actions">
          <button type="submit" className="btn btn--solid" disabled={busy}>
            <Icon name="check" size={17} />
            <span>{busy ? 'Сохраняем…' : 'Сохранить настройки'}</span>
          </button>
        </div>
      </form>

      <aside className="csettings__preview" aria-label="Предпросмотр обложки">
        <span className="csettings__preview-label">Предпросмотр курса</span>
        <div className="panel csettings__card">
          <Cover course={previewCourse} className="cover--preview" />
          <div className="csettings__card-body">
            <span className={`status ${v.is_published ? 'status--on' : ''}`}>
              {v.is_published ? 'Опубликован' : 'Черновик'}
            </span>
            <h3>{previewCourse.title}</h3>
            {previewCourse.description && <p>{previewCourse.description}</p>}
            <small>{modulesCount} модулей · {lessonsCount} уроков</small>
          </div>
        </div>
      </aside>
    </div>
  );
}

function ModuleOutline({
  module,
  index,
  total,
  siblings,
  selection,
  busy,
  run,
  onSelectLesson,
  onCreateLesson,
  onRequestDelete,
}) {
  const [title, setTitle] = useState(module.title);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    setTitle(module.title);
  }, [module.title]);

  const saveTitle = () => {
    const trimmed = title.trim();
    if (!trimmed) {
      setTitle(module.title);
      return;
    }
    if (trimmed !== module.title) {
      run(() => academy.modules.update(module.id, { title: trimmed }), 'Название модуля обновлено.');
    }
  };

  const swap = (list, i, j, api) =>
    run(async () => {
      const a = list[i];
      const b = list[j];
      await api.update(a.id, { order_index: b.order_index });
      await api.update(b.id, { order_index: a.order_index });
    }, 'Порядок обновлён.');

  const isAddingHere = selection?.mode === 'new' && selection.moduleId === module.id;

  return (
    <section className="mcard">
      <div className="mcard__head">
        <button
          type="button"
          className="mcard__toggle"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? 'Свернуть модуль' : 'Развернуть модуль'}
        >
          <Icon name={open ? 'chevronDown' : 'chevronRight'} size={16} />
          <span className="mcard__num">{index + 1}</span>
        </button>

        <input
          className="mcard__title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={saveTitle}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          aria-label="Название модуля"
          maxLength={200}
        />

        <div className="mcard__controls">
          <button
            type="button"
            className="mcard__iconbtn"
            disabled={busy || index === 0}
            onClick={() => swap(siblings, index, index - 1, academy.modules)}
            aria-label="Переместить модуль выше"
            title="Выше"
          >
            ↑
          </button>
          <button
            type="button"
            className="mcard__iconbtn"
            disabled={busy || index === total - 1}
            onClick={() => swap(siblings, index, index + 1, academy.modules)}
            aria-label="Переместить модуль ниже"
            title="Ниже"
          >
            ↓
          </button>
          <button
            type="button"
            className="mcard__iconbtn mcard__iconbtn--danger"
            disabled={busy}
            onClick={() =>
              onRequestDelete({
                title: 'Удалить модуль?',
                message: `Модуль «${module.title}» и все входящие в него уроки (${module.lessons.length}) будут удалены.`,
                confirmLabel: 'Удалить модуль',
                action: () => academy.modules.remove(module.id),
                successMsg: `Модуль «${module.title}» удалён.`,
              })
            }
            aria-label="Удалить модуль"
            title="Удалить модуль"
          >
            <Icon name="trash" size={14} />
          </button>
        </div>
      </div>

      {open && (
        <div className="mcard__body">
          {module.lessons.length > 0 ? (
            <ul className="mcard__lessons">
              {module.lessons.map((l, i) => {
                const active = selection?.mode === 'edit' && selection.lessonId === l.id;
                const hasVideo = Boolean(l.video_file_id || l.video_url);
                return (
                  <li key={l.id} className={`litem ${active ? 'is-active' : ''}`}>
                    <button
                      type="button"
                      className="litem__btn"
                      onClick={() => onSelectLesson(l.id, module.id)}
                    >
                      <span className="litem__num">{i + 1}</span>
                      <span className="litem__content">
                        <strong className="ellipsis">{l.title}</strong>
                        <span className="litem__tags">
                          {hasVideo && (
                            <span className={`ltag ${l.video_file_id ? 'ltag--ok' : ''}`}>
                              <Icon name="video" size={12} />
                              <span>{l.video_file_id ? 'S3' : 'URL'}</span>
                            </span>
                          )}
                          {l.content && (
                            <span className="ltag">
                              <Icon name="fileText" size={12} />
                              <span>Текст</span>
                            </span>
                          )}
                          {l.is_interactive && (
                            <span className="ltag ltag--accent">
                              <Icon name="glove" size={12} />
                              <span>{l.target_gesture || 'Жест'}</span>
                            </span>
                          )}
                          {!hasVideo && !l.content && <span className="ltag ltag--muted">Пустой урок</span>}
                        </span>
                      </span>
                    </button>
                    <div className="litem__order">
                      <button
                        type="button"
                        className="mcard__iconbtn"
                        disabled={busy || i === 0}
                        onClick={() => swap(module.lessons, i, i - 1, academy.lessons)}
                        aria-label="Переместить урок выше"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="mcard__iconbtn"
                        disabled={busy || i === module.lessons.length - 1}
                        onClick={() => swap(module.lessons, i, i + 1, academy.lessons)}
                        aria-label="Переместить урок ниже"
                      >
                        ↓
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mcard__empty">В этом модуле пока нет уроков.</p>
          )}

          <button
            type="button"
            className={`mcard__addbtn ${isAddingHere ? 'is-active' : ''}`}
            disabled={busy}
            onClick={() => onCreateLesson(module.id)}
          >
            <Icon name="plus" size={15} />
            <span>Добавить урок</span>
          </button>
        </div>
      )}
    </section>
  );
}

export default function StudioCourse() {
  const { courseId } = useParams();
  const toast = useToast();
  const { data, error, loading, reload } = useFetch(() => academy.tree(courseId), [courseId]);

  const [tab, setTab] = useState('program'); // 'program' | 'settings' | 'media'
  const [selection, setSelection] = useState(null); // { mode: 'edit', lessonId, moduleId } | { mode: 'new', moduleId } | null
  const [actionError, setActionError] = useState('');
  const [newModule, setNewModule] = useState('');
  const [moduleError, setModuleError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmState, setConfirmState] = useState(null);

  const stats = useMemo(() => {
    if (!data) return { modules: 0, lessons: 0, withVideo: 0 };
    const all = data.modules.flatMap((m) => m.lessons);
    return {
      modules: data.modules.length,
      lessons: all.length,
      withVideo: all.filter((l) => l.video_file_id || l.video_url).length,
    };
  }, [data]);

  // Находим актуальный объект выбранного урока в свежем дереве.
  const selectedContext = useMemo(() => {
    if (!data || !selection) return null;
    if (selection.mode === 'new') {
      const mod = data.modules.find((m) => m.id === selection.moduleId);
      return mod ? { mode: 'new', module: mod } : null;
    }
    for (const mod of data.modules) {
      const lesson = mod.lessons.find((l) => l.id === selection.lessonId);
      if (lesson) return { mode: 'edit', module: mod, lesson };
    }
    return null;
  }, [data, selection]);

  // При первой загрузке автоматически открываем первый урок курса, чтобы сразу было удобно работать.
  useEffect(() => {
    if (!data || selection) return;
    const firstMod = data.modules.find((m) => m.lessons.length > 0);
    if (firstMod) {
      setSelection({ mode: 'edit', lessonId: firstMod.lessons[0].id, moduleId: firstMod.id });
    }
  }, [data, selection]);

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

  const togglePublish = () => {
    if (!data) return;
    const next = !data.course.is_published;
    run(
      () => academy.courses.update(courseId, { is_published: next }),
      next ? 'Курс опубликован и виден студентам.' : 'Курс переведён в черновики.'
    );
  };

  const addModule = (e) => {
    e.preventDefault();
    if (!newModule.trim()) {
      setModuleError('Введите название модуля');
      return;
    }
    setModuleError('');
    run(async () => {
      const created = await academy.modules.create({ course_id: courseId, title: newModule.trim() });
      setNewModule('');
      setSelection({ mode: 'new', moduleId: created.id });
    }, 'Модуль добавлен — теперь создайте первый урок.');
  };

  const requestDeleteLesson = (lesson) => {
    setConfirmState({
      title: 'Удалить урок?',
      message: `Урок «${lesson.title}» будет удалён без возможности восстановления.`,
      confirmLabel: 'Удалить урок',
      action: async () => {
        await academy.lessons.remove(lesson.id);
        setSelection(null);
      },
      successMsg: `Урок «${lesson.title}» удалён.`,
    });
  };

  const handleConfirm = async () => {
    if (!confirmState) return;
    const { action, successMsg } = confirmState;
    setConfirmState(null);
    await run(action, successMsg);
  };

  return (
    <StateView
      loading={loading}
      error={error}
      onRetry={reload}
      skeleton={<div className="container page"><RowsSkeleton count={5} /></div>}
    >
      {data && (
        <main id="main-content" className="container page">
          <Breadcrumbs items={[{ label: 'Студия', to: '/studio' }, { label: data.course.title }]} />

          <div className="scourse__head">
            <div className="scourse__title">
              <div className="scourse__badges">
                <span className={`badge ${data.course.is_published ? 'badge--ok' : 'badge--warn'}`}>
                  {data.course.is_published ? 'Опубликован' : 'Черновик'}
                </span>
                <span className="scourse__stats">
                  {stats.modules} мод. · {stats.lessons} ур. · {stats.withVideo} с видео
                </span>
              </div>
              <h1>{data.course.title}</h1>
            </div>

            <div className="scourse__actions">
              <button
                type="button"
                className={`btn btn--sm ${data.course.is_published ? 'btn--ghost' : 'btn--solid'}`}
                disabled={busy}
                onClick={togglePublish}
              >
                {data.course.is_published ? 'Снять с публикации' : 'Опубликовать курс'}
              </button>
              <Link className="btn btn--ghost btn--sm" to={`/courses/${courseId}`}>
                <Icon name="eye" size={16} />
                <span>Как студент</span>
              </Link>
            </div>
          </div>

          <div
            className="studio-tabs"
            role="tablist"
            aria-label="Разделы редактора курса"
            onKeyDown={(e) => onTabListKeyDown(e, ['program', 'settings', 'media', 'import'], tab, setTab)}
          >
            <button
              type="button"
              role="tab"
              tabIndex={tab === 'program' ? 0 : -1}
              aria-selected={tab === 'program'}
              className={tab === 'program' ? 'is-active' : ''}
              onClick={() => setTab('program')}
            >
              Программа курса
              <span className="studio-tabs__count">{stats.lessons}</span>
            </button>
            <button
              type="button"
              role="tab"
              tabIndex={tab === 'settings' ? 0 : -1}
              aria-selected={tab === 'settings'}
              className={tab === 'settings' ? 'is-active' : ''}
              onClick={() => setTab('settings')}
            >
              Настройки и обложка
            </button>
            <button
              type="button"
              role="tab"
              tabIndex={tab === 'media' ? 0 : -1}
              aria-selected={tab === 'media'}
              className={tab === 'media' ? 'is-active' : ''}
              onClick={() => setTab('media')}
            >
              Медиатека S3
            </button>
            <button
              type="button"
              role="tab"
              tabIndex={tab === 'import' ? 0 : -1}
              aria-selected={tab === 'import'}
              className={tab === 'import' ? 'is-active' : ''}
              onClick={() => setTab('import')}
            >
              Импорт CSV
            </button>
          </div>

          {actionError && <p className="alert" role="alert">{actionError}</p>}

          {tab === 'program' && (
            <div className="builder">
              <aside className="builder__nav" aria-label="Структура курса">
                {data.modules.map((m, i) => (
                  <ModuleOutline
                    key={m.id}
                    module={m}
                    index={i}
                    total={data.modules.length}
                    siblings={data.modules}
                    selection={selection}
                    busy={busy}
                    run={run}
                    onSelectLesson={(lessonId, moduleId) => setSelection({ mode: 'edit', lessonId, moduleId })}
                    onCreateLesson={(moduleId) => setSelection({ mode: 'new', moduleId })}
                    onRequestDelete={setConfirmState}
                  />
                ))}

                <form className="panel builder__addmod" onSubmit={addModule} noValidate>
                  <Field
                    label="Новый модуль"
                    placeholder="Например: Базовые жесты"
                    maxLength={200}
                    value={newModule}
                    error={moduleError}
                    onChange={(e) => {
                      setNewModule(e.target.value);
                      if (moduleError) setModuleError('');
                    }}
                  />
                  <button type="submit" className="btn btn--solid btn--sm btn--full" disabled={busy}>
                    <Icon name="plus" size={16} />
                    <span>Добавить модуль</span>
                  </button>
                </form>
              </aside>

              <div className="builder__editor">
                {selectedContext ? (
                  <LessonForm
                    key={
                      selectedContext.mode === 'edit'
                        ? selectedContext.lesson.id
                        : `new-${selectedContext.module.id}`
                    }
                    moduleId={selectedContext.module.id}
                    moduleTitle={selectedContext.module.title}
                    lesson={selectedContext.mode === 'edit' ? selectedContext.lesson : null}
                    onDelete={selectedContext.mode === 'edit' ? requestDeleteLesson : undefined}
                    onCancel={selectedContext.mode === 'new' ? () => setSelection(null) : undefined}
                    onSaved={(saved) => {
                      if (saved?.id) {
                        setSelection({
                          mode: 'edit',
                          lessonId: saved.id,
                          moduleId: saved.module_id || selectedContext.module.id,
                        });
                      }
                      reload();
                    }}
                  />
                ) : (
                  <div className="panel builder__placeholder">
                    <EmptyState
                      icon="studio"
                      title={data.modules.length ? 'Выберите урок для редактирования' : 'Начните со структуры курса'}
                      description={
                        data.modules.length
                          ? 'Кликните на любой урок в списке слева или создайте новый, чтобы добавить видео из S3, конспект и фото.'
                          : 'Добавьте первый модуль в панели слева — после этого сразу откроется редактор первого урока.'
                      }
                    />
                    {data.modules.length > 0 && (
                      <button
                        type="button"
                        className="btn btn--solid"
                        onClick={() => setSelection({ mode: 'new', moduleId: data.modules[0].id })}
                      >
                        <Icon name="plus" size={18} />
                        <span>Создать урок в «{data.modules[0].title}»</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <CourseSettings
              course={data.course}
              modulesCount={stats.modules}
              lessonsCount={stats.lessons}
              onSaved={reload}
              onError={setActionError}
            />
          )}

          {tab === 'media' && <StorageLibrary />}
          {tab === 'import' && <LessonCsvImport modules={data.modules} onImported={reload} />}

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
