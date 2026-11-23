import { useState } from 'react';
import { academy } from '../../api';
import { useFetch } from '../../hooks/useFetch';
import Field from '../../components/Field';
import Checkbox from '../../components/Checkbox';

function MediaEditor({ lessonId }) {
  const { data, reload } = useFetch(() => academy.lessons.get(lessonId), [lessonId]);
  const [type, setType] = useState('image');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');

  const add = async () => {
    if (!url.trim()) return;
    try {
      await academy.lessons.addMedia(lessonId, { media_type: type, media_url: url.trim() });
      setUrl('');
      setError('');
      reload();
    } catch (err) {
      setError(err.message);
    }
  };

  const remove = async (id) => {
    try {
      await academy.lessons.removeMedia(lessonId, id);
      reload();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <fieldset className="media">
      <legend>Медиа урока</legend>
      {error && <p className="alert" role="alert">{error}</p>}
      <ul className="rows">
        {(data?.media || []).map((m) => (
          <li key={m.id} className="row">
            <span className="row__main"><span className="badge">{m.media_type}</span> <span className="ellipsis">{m.media_url}</span></span>
            <button type="button" className="btn btn--danger btn--sm" onClick={() => remove(m.id)}>Удалить</button>
          </li>
        ))}
      </ul>
      <div className="media__add">
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Тип медиа">
          <option value="image">Изображение</option>
          <option value="video">Видео</option>
        </select>
        <input placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="URL медиа" />
        <button type="button" className="btn btn--ghost btn--sm" onClick={add}>Добавить</button>
      </div>
    </fieldset>
  );
}

export default function LessonForm({ moduleId, lesson, onSaved, onCancel }) {
  const [v, setV] = useState({
    title: lesson?.title ?? '',
    content: lesson?.content ?? '',
    video_url: lesson?.video_url ?? '',
    is_interactive: lesson?.is_interactive ?? false,
    target_gesture: lesson?.target_gesture ?? '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (name) => (e) =>
    setV((s) => ({ ...s, [name]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!v.title.trim()) return setError('Введите название урока');
    // пустые строки → null, чтобы очищать необязательные поля
    const body = {
      title: v.title.trim(),
      content: v.content.trim() || null,
      video_url: v.video_url.trim() || null,
      is_interactive: v.is_interactive,
      target_gesture: v.is_interactive ? v.target_gesture.trim() || null : null,
    };
    setBusy(true);
    setError('');
    try {
      if (lesson) await academy.lessons.update(lesson.id, body);
      else await academy.lessons.create({ ...body, module_id: moduleId });
      onSaved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form className="lform" onSubmit={submit} noValidate>
      {error && <p className="alert" role="alert">{error}</p>}
      <Field label="Название" value={v.title} onChange={set('title')} maxLength={200} autoFocus />
      <Field label="Текст урока" multiline optional value={v.content} onChange={set('content')}
             hint="Абзацы разделяйте пустой строкой" />
      <Field label="Ссылка на видео" optional value={v.video_url} onChange={set('video_url')}
             hint="YouTube или прямая ссылка на mp4/webm" maxLength={512} />
      <Checkbox label="Интерактивный урок (нужна умная перчатка)" checked={v.is_interactive} onChange={set('is_interactive')} />
      {v.is_interactive && (
        <Field label="Целевой жест" value={v.target_gesture} onChange={set('target_gesture')} maxLength={100} placeholder="Например: А" />
      )}
      {lesson && <MediaEditor lessonId={lesson.id} />}
      <div className="lform__actions">
        <button className="btn btn--solid btn--sm" disabled={busy}>{busy ? 'Сохраняем…' : 'Сохранить'}</button>
        <button type="button" className="btn btn--ghost btn--sm" onClick={onCancel}>Отмена</button>
      </div>
    </form>
  );
}
