import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { academy } from '../../api';
import { useFetch } from '../../hooks/useFetch';
import ConfirmDialog from '../../components/ConfirmDialog';
import Field from '../../components/Field';
import { EmptyState, RowsSkeleton } from '../../components/Skeleton';
import StateView from '../../components/StateView';
import { useToast } from '../../components/ToastContext';

export default function Studio() {
  const navigate = useNavigate();
  const toast = useToast();
  const { data, error, loading, reload } = useFetch(() => academy.courses.list(), []);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [formError, setFormError] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);

  const create = async (e) => {
    e.preventDefault();
    if (!title.trim()) return setFormError('Введите название курса');
    setBusy(true);
    setFormError('');
    try {
      const course = await academy.courses.create({ title: title.trim() });
      toast.success(`Курс «${course.title}» создан.`);
      navigate(`/studio/courses/${course.id}`);
    } catch (err) {
      setFormError(err.message);
      setBusy(false);
    }
  };

  const togglePublish = async (c) => {
    if (busyId) return;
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

  return (
    <main id="main-content" className="container page">
      <div className="page__head">
        <div>
          <h1>Студия</h1>
          <p className="page__sub">Создавайте и публикуйте курсы для Академии Qolqanat.</p>
        </div>
      </div>

      <form className="inline-form" onSubmit={create} noValidate>
        <Field
          label="Новый курс"
          placeholder="Название курса"
          maxLength={200}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (formError) setFormError('');
          }}
        />
        <button className="btn btn--solid" type="submit" disabled={busy}>
          {busy ? 'Создаём…' : 'Создать курс'}
        </button>
      </form>
      {formError && <p className="alert" role="alert">{formError}</p>}

      <StateView loading={loading} error={error} onRetry={reload} skeleton={<RowsSkeleton count={4} />}>
        {data?.length ? (
          <ul className="rows">
            {data.map((c) => {
              const rowBusy = busyId === c.id;
              return (
                <li key={c.id} className="row">
                  <div className="row__main">
                    <Link to={`/studio/courses/${c.id}`}><strong>{c.title}</strong></Link>
                    <span className={`status ${c.is_published ? 'status--on' : ''}`}>
                      {c.is_published ? 'Опубликован' : 'Черновик'}
                    </span>
                  </div>
                  <div className="row__actions">
                    <button
                      type="button"
                      className="btn btn--ghost btn--sm"
                      disabled={rowBusy}
                      onClick={() => togglePublish(c)}
                    >
                      {c.is_published ? 'Снять с публикации' : 'Опубликовать'}
                    </button>
                    <Link className="btn btn--ghost btn--sm" to={`/studio/courses/${c.id}`}>Редактировать</Link>
                    <button
                      type="button"
                      className="btn btn--danger btn--sm"
                      disabled={rowBusy}
                      onClick={() => setPendingDelete(c)}
                    >
                      Удалить
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon="studio"
            title="Курсов пока нет"
            description="Введите название выше, чтобы создать первый курс и наполнить его модулями и уроками."
          />
        )}
      </StateView>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Удалить курс?"
        message={pendingDelete ? `Курс «${pendingDelete.title}» будет удалён вместе со всеми модулями и уроками. Это действие нельзя отменить.` : ''}
        confirmLabel="Удалить курс"
        danger
        busy={Boolean(busyId)}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </main>
  );
}
