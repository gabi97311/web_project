import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { onTabListKeyDown } from '../../a11yKeys';
import { academy } from '../../api';
import { useFetch } from '../../hooks/useFetch';
import { COURSE_CATEGORIES } from '../../hooks/useProgress';
import { useI18n } from '../../i18n';
import { validateOptionalUrl } from '../../validation';
import ActivityHistoryPanel from '../../components/ActivityHistoryPanel';
import Checkbox from '../../components/Checkbox';
import ConfirmDialog from '../../components/ConfirmDialog';
import { Cover } from '../../components/CourseCard';
import Field from '../../components/Field';
import Icon from '../../components/Icon';
import { EmptyState, RowsSkeleton } from '../../components/Skeleton';
import StateView from '../../components/StateView';
import { useToast } from '../../components/ToastContext';
import FileUploader from './FileUploader';
import StorageLibrary from './StorageLibrary';

export default function Studio() {
  const navigate = useNavigate();
  const toast = useToast();
  const { t } = useI18n();
  const { data, error, loading, reload } = useFetch(() => academy.courses.list({ include_archived: true }), []);

  const [tab, setTab] = useState('courses'); // 'courses' | 'media'
  const [showCreate, setShowCreate] = useState(false);
  const [filter, setFilter] = useState('all'); // 'all' | 'published' | 'draft' | 'archived'
  const [query, setQuery] = useState('');

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'basics',
    cover_file_id: null,
    cover_url: '',
    is_published: false,
  });
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [formError, setFormError] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);

  const counts = useMemo(() => {
    const list = data || [];
    const archived = list.filter((c) => c.is_archived).length;
    const activeList = list.filter((c) => !c.is_archived);
    const published = activeList.filter((c) => c.is_published).length;
    return {
      total: activeList.length,
      published,
      draft: activeList.length - published,
      archived,
    };
  }, [data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data || []).filter((c) => {
      if (filter === 'archived') {
        if (!c.is_archived) return false;
      } else {
        if (c.is_archived) return false;
        if (filter === 'published' && !c.is_published) return false;
        if (filter === 'draft' && c.is_published) return false;
      }
      if (q && !c.title.toLowerCase().includes(q) && !(c.description || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data, filter, query]);

  const create = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return setFormError('Введите название курса');
    const urlErr = !form.cover_file_id ? validateOptionalUrl(form.cover_url) : '';
    if (urlErr) return setFormError(urlErr);

    setBusy(true);
    setFormError('');
    try {
      const course = await academy.courses.create({
        title: form.title.trim(),
        description: form.description.trim() || null,
        category: form.category || 'basics',
        cover_file_id: form.cover_file_id || null,
        cover_url: form.cover_file_id ? null : form.cover_url.trim() || null,
        is_published: form.is_published,
      });
      toast.success(`Курс «${course.title}» создан.`);
      navigate(`/studio/courses/${course.id}`);
    } catch (err) {
      setFormError(err.message);
      setBusy(false);
    }
  };

  const togglePublish = async (c) => {
    if (busyId || c.is_archived) return;
    setBusyId(c.id);
    setFormError('');
    try {
      const next = !c.is_published;
      await academy.courses.update(c.id, { is_published: next });
      toast.success(next ? `Курс «${c.title}» опубликован.` : `Курс «${c.title}» снят с публикации.`);
      reload();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const toggleArchive = async (c) => {
    if (busyId) return;
    setBusyId(c.id);
    setFormError('');
    try {
      if (c.is_archived) {
        await academy.courses.unarchive(c.id);
        toast.success(`Курс «${c.title}» восстановлен из архива.`);
      } else {
        await academy.courses.archive(c.id);
        toast.info(`Курс «${c.title}» перемещён в архив.`);
      }
      reload();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setBusyId(pendingDelete.id);
    try {
      await academy.courses.remove(pendingDelete.id);
      toast.info(`Курс «${pendingDelete.title}» удалён.`);
      setPendingDelete(null);
      reload();
    } catch (err) {
      setFormError(err.message);
      setPendingDelete(null);
    } finally {
      setBusyId(null);
    }
  };

  const createOpen = showCreate || (!loading && data && data.length === 0);

  return (
    <main id="main-content" className="container page">
      <div className="page__head">
        <div>
          <h1>Студия курсов</h1>
          <p className="page__sub">Создавайте курсы, загружайте видео и фото в S3 и управляйте программой обучения.</p>
        </div>
        {tab === 'courses' && (
          <button
            type="button"
            className={`btn ${createOpen ? 'btn--ghost' : 'btn--solid'}`}
            onClick={() => {
              setShowCreate((v) => !v);
              setFormError('');
            }}
          >
            <Icon name={createOpen ? 'close' : 'plus'} size={18} />
            <span>{createOpen ? 'Свернуть форму' : 'Новый курс'}</span>
          </button>
        )}
      </div>

      <div
        className="studio-tabs"
        role="tablist"
        aria-label="Разделы студии"
        onKeyDown={(e) => onTabListKeyDown(e, ['courses', 'media', 'history'], tab, setTab)}
      >
        <button
          type="button"
          role="tab"
          tabIndex={tab === 'courses' ? 0 : -1}
          aria-selected={tab === 'courses'}
          className={tab === 'courses' ? 'is-active' : ''}
          onClick={() => setTab('courses')}
        >
          Мои курсы
          <span className="studio-tabs__count">{counts.total}</span>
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
          tabIndex={tab === 'history' ? 0 : -1}
          aria-selected={tab === 'history'}
          className={tab === 'history' ? 'is-active' : ''}
          onClick={() => setTab('history')}
        >
          История (Undo)
        </button>
      </div>

      {tab === 'courses' ? (
        <>
          {createOpen && (
            <form className="panel studio-create" onSubmit={create} noValidate>
              <div className="studio-create__head">
                <h2>Создание нового курса</h2>
                <p>Заполните название — описание и обложку можно загрузить сразу или добавить позже.</p>
              </div>
              {formError && <p className="alert" role="alert">{formError}</p>}

              <div className="studio-create__grid">
                <div>
                  <Field
                    label="Название курса"
                    placeholder="Например: Основы казахского жестового языка"
                    maxLength={200}
                    value={form.title}
                    onChange={(e) => {
                      setForm((s) => ({ ...s, title: e.target.value }));
                      if (formError) setFormError('');
                    }}
                    autoFocus
                  />
                  <div className="field">
                    <label htmlFor="studio-course-category">{t('courses.categoryLabel')}</label>
                    <select
                      id="studio-course-category"
                      className="select-input"
                      value={form.category}
                      onChange={(e) => setForm((s) => ({ ...s, category: e.target.value }))}
                    >
                      {COURSE_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {t(`categories.${cat}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Field
                    label="Краткое описание"
                    multiline
                    optional
                    placeholder="Для кого курс и какие жесты освоит студент…"
                    value={form.description}
                    onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))}
                  />
                  <Checkbox
                    label="Опубликовать сразу после создания"
                    checked={form.is_published}
                    onChange={(e) => setForm((s) => ({ ...s, is_published: e.target.checked }))}
                  />
                </div>

                <div>
                  <FileUploader
                    kind="image"
                    compact
                    label="Обложка курса (фото)"
                    fileId={form.cover_file_id}
                    externalUrl={form.cover_url}
                    externalPlaceholder="https://…/cover.jpg"
                    disabled={busy}
                    onChangeFileId={(fid) => setForm((s) => ({ ...s, cover_file_id: fid }))}
                    onChangeExternalUrl={(url) => setForm((s) => ({ ...s, cover_url: url }))}
                  />
                </div>
              </div>

              <div className="lform__actions">
                <button className="btn btn--solid" type="submit" disabled={busy}>
                  <Icon name="plus" size={18} />
                  <span>{busy ? 'Создаём…' : 'Создать и перейти к программе'}</span>
                </button>
                {data?.length > 0 && (
                  <button
                    type="button"
                    className="btn btn--ghost"
                    disabled={busy}
                    onClick={() => setShowCreate(false)}
                  >
                    Отмена
                  </button>
                )}
              </div>
            </form>
          )}

          {!createOpen && formError && <p className="alert" role="alert">{formError}</p>}

          {data?.length > 0 && (
            <div className="studio-toolbar">
              <div
                className="studio-pills"
                role="tablist"
                aria-label="Фильтр курсов"
                onKeyDown={(e) => onTabListKeyDown(e, ['all', 'published', 'draft', 'archived'], filter, setFilter)}
              >
                {[
                  ['all', `Все (${counts.total})`],
                  ['published', `Опубликованные (${counts.published})`],
                  ['draft', `Черновики (${counts.draft})`],
                  ['archived', `Архив (${counts.archived})`],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    tabIndex={filter === key ? 0 : -1}
                    aria-selected={filter === key}
                    className={`studio-pill ${filter === key ? 'is-active' : ''}`}
                    onClick={() => setFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="studio-search">
                <Icon name="search" size={16} />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Поиск по названию…"
                  aria-label="Поиск курсов"
                />
              </div>
            </div>
          )}

          <StateView loading={loading} error={error} onRetry={reload} skeleton={<RowsSkeleton count={4} />}>
            {filtered.length > 0 ? (
              <ul className="scourse-list">
                {filtered.map((c) => {
                  const rowBusy = busyId === c.id;
                  return (
                    <li key={c.id} className="row scourse-item">
                      <Link to={`/studio/courses/${c.id}`} className="scourse-item__main">
                        <Cover course={c} className="cover--sm" />
                        <div className="scourse-item__info">
                          <div className="scourse-item__top">
                            <strong>{c.title}</strong>
                            <span className="badge">{t(`categories.${c.category || 'basics'}`)}</span>
                            <span className={`badge ${c.is_archived ? 'badge--warn' : c.is_published ? 'badge--ok' : 'badge--warn'}`}>
                              {c.is_archived ? 'В архиве' : c.is_published ? 'Опубликован' : 'Черновик'}
                            </span>
                            {c.cover_file_id && <span className="badge">Обложка S3</span>}
                          </div>
                          {c.description && <p className="scourse-item__desc">{c.description}</p>}
                        </div>
                      </Link>
                      <div className="row__actions">
                        <Link className="btn btn--solid btn--sm" to={`/studio/courses/${c.id}`}>
                          <Icon name="studio" size={15} />
                          <span>Редактор</span>
                        </Link>
                        <Link className="btn btn--ghost btn--sm" to={`/courses/${c.id}`} title="Посмотреть как студент">
                          <Icon name="eye" size={15} />
                        </Link>
                        {!c.is_archived && (
                          <button
                            type="button"
                            className="btn btn--ghost btn--sm"
                            disabled={rowBusy}
                            onClick={() => togglePublish(c)}
                          >
                            {c.is_published ? 'В черновик' : 'Опубликовать'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          disabled={rowBusy}
                          onClick={() => toggleArchive(c)}
                        >
                          {c.is_archived ? 'Из архива' : 'В архив'}
                        </button>
                        <button
                          type="button"
                          className="btn btn--danger btn--sm"
                          disabled={rowBusy}
                          onClick={() => setPendingDelete(c)}
                          aria-label={`Удалить курс ${c.title}`}
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : data?.length ? (
              <EmptyState
                icon="search"
                title="Ничего не найдено"
                description="Попробуйте изменить поисковый запрос или сбросить фильтр."
              />
            ) : (
              <EmptyState
                icon="studio"
                title="Курсов пока нет"
                description="Заполните форму выше, чтобы создать первый курс и наполнить его модулями и уроками."
              />
            )}
          </StateView>
        </>
      ) : tab === 'media' ? (
        <StorageLibrary />
      ) : (
        <ActivityHistoryPanel onUndone={() => reload()} />
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Удалить курс?"
        message={
          pendingDelete
            ? `Курс «${pendingDelete.title}» будет удалён вместе со всеми модулями и уроками. Это действие нельзя отменить.`
            : ''
        }
        confirmLabel="Удалить курс"
        danger
        busy={Boolean(busyId)}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </main>
  );
}
