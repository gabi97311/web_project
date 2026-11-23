import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { academy } from '../../api';
import { useFetch } from '../../hooks/useFetch';
import Field from '../../components/Field';
import StateView from '../../components/StateView';

export default function Studio() {
  const navigate = useNavigate();
  const { data, error, loading, reload } = useFetch(() => academy.courses.list(), []);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const create = async (e) => {
    e.preventDefault();
    if (!title.trim()) return setFormError('Введите название курса');
    setBusy(true);
    setFormError('');
    try {
      const course = await academy.courses.create({ title: title.trim() });
      navigate(`/studio/courses/${course.id}`);
    } catch (err) {
      setFormError(err.message);
      setBusy(false);
    }
  };

  const togglePublish = async (c) => {
    try {
      await academy.courses.update(c.id, { is_published: !c.is_published });
      reload();
    } catch (err) {
      setFormError(err.message);
    }
  };

  const remove = async (c) => {
    if (!window.confirm(`Удалить курс «${c.title}» вместе с модулями и уроками?`)) return;
    try {
      await academy.courses.remove(c.id);
      reload();
    } catch (err) {
      setFormError(err.message);
    }
  };

  return (
    <div className="container page">
      <div className="page__head"><h1>Студия</h1></div>

      <form className="inline-form" onSubmit={create} noValidate>
        <Field label="Новый курс" placeholder="Название курса" value={title} onChange={(e) => setTitle(e.target.value)} />
        <button className="btn btn--solid" disabled={busy}>{busy ? 'Создаём…' : 'Создать курс'}</button>
      </form>
      {formError && <p className="alert" role="alert">{formError}</p>}

      <StateView loading={loading} error={error} onRetry={reload}>
        {data?.length ? (
          <ul className="rows">
            {data.map((c) => (
              <li key={c.id} className="row">
                <div className="row__main">
                  <Link to={`/studio/courses/${c.id}`}><strong>{c.title}</strong></Link>
                  <span className={`status ${c.is_published ? 'status--on' : ''}`}>
                    {c.is_published ? 'Опубликован' : 'Черновик'}
                  </span>
                </div>
                <div className="row__actions">
                  <button className="btn btn--ghost btn--sm" onClick={() => togglePublish(c)}>
                    {c.is_published ? 'Снять с публикации' : 'Опубликовать'}
                  </button>
                  <Link className="btn btn--ghost btn--sm" to={`/studio/courses/${c.id}`}>Редактировать</Link>
                  <button className="btn btn--danger btn--sm" onClick={() => remove(c)}>Удалить</button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">Курсов пока нет — создайте первый.</p>
        )}
      </StateView>
    </div>
  );
}
