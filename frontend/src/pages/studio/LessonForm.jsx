import { useState } from 'react';
import { academy } from '../../api';
import { useFetch } from '../../hooks/useFetch';
import { useStorageUrl } from '../../hooks/useStorageUrl';
import { validateOptionalUrl } from '../../validation';
import Checkbox from '../../components/Checkbox';
import Field from '../../components/Field';
import Icon from '../../components/Icon';
import { useToast } from '../../components/ToastContext';
import FileUploader from './FileUploader';

function MediaRow({ item, busy, onRemove }) {
  const isImage = item.media_type === 'image';
  const { url, meta } = useStorageUrl(item.file_id, item.media_url || '');
  const label = item._filename || meta?.filename || item.media_url || item.file_id;

  return (
    <li className="row mitem">
      <div className="row__main">
        <div className={`mitem__thumb ${isImage ? 'is-image' : 'is-video'}`}>
          {isImage && url ? (
            <img src={url} alt={label || 'Фото урока'} loading="lazy" />
          ) : (
            <Icon name={isImage ? 'image' : 'video'} size={18} />
          )}
        </div>
        <div className="mitem__info">
          <strong className="ellipsis" title={label}>{label}</strong>
          <div className="mitem__badges">
            <span className="badge">{isImage ? 'Фото' : 'Видео'}</span>
            {item.file_id && <span className="badge badge--ok">S3</span>}
          </div>
        </div>
      </div>
      <button
        type="button"
        className="btn btn--danger btn--sm"
        disabled={busy}
        onClick={onRemove}
        aria-label="Удалить медиа"
      >
        <Icon name="trash" size={14} />
        <span>Удалить</span>
      </button>
    </li>
  );
}

function MediaEditor({ lessonId, staged, onAddStaged, onRemoveStaged }) {
  const toast = useToast();
  const isPersisted = Boolean(lessonId);
  const { data, reload } = useFetch(
    () => (lessonId ? academy.lessons.get(lessonId) : Promise.resolve({ media: [] })),
    [lessonId]
  );

  const [addKind, setAddKind] = useState(null); // null | 'image' | 'video'
  const [extUrl, setExtUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const items = isPersisted ? data?.media || [] : staged;

  const attachFile = async (kind, fileId, fileMeta) => {
    if (!fileId) return;
    setError('');
    if (!isPersisted) {
      onAddStaged({
        _tempId: `${Date.now()}-${Math.random()}`,
        media_type: kind,
        file_id: fileId,
        media_url: null,
        _filename: fileMeta?.filename || '',
      });
      setAddKind(null);
      return;
    }

    setBusy(true);
    try {
      await academy.lessons.addMedia(lessonId, { media_type: kind, file_id: fileId });
      toast.success(kind === 'image' ? 'Фото добавлено к уроку.' : 'Видео добавлено к уроку.');
      setAddKind(null);
      reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const attachUrl = async () => {
    const trimmed = extUrl.trim();
    if (!trimmed) return setError('Введите URL изображения или видео');
    const urlErr = validateOptionalUrl(trimmed);
    if (urlErr) return setError(urlErr);

    setError('');
    const kind = addKind || 'image';
    if (!isPersisted) {
      onAddStaged({
        _tempId: `${Date.now()}-${Math.random()}`,
        media_type: kind,
        file_id: null,
        media_url: trimmed,
      });
      setExtUrl('');
      setAddKind(null);
      return;
    }

    setBusy(true);
    try {
      await academy.lessons.addMedia(lessonId, { media_type: kind, media_url: trimmed });
      setExtUrl('');
      setAddKind(null);
      toast.success('Медиа добавлено к уроку.');
      reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const removeItem = async (item) => {
    if (!isPersisted) {
      onRemoveStaged(item._tempId);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await academy.lessons.removeMedia(lessonId, item.id);
      toast.info('Медиа удалено.');
      reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <fieldset className="media">
      <legend>Галерея фото и доп. видео</legend>
      <p className="uploader__hint">
        Фотографии ракурсов жеста или дополнительные ролики, которые увидит студент под конспектом урока.
      </p>
      {error && <p className="alert" role="alert">{error}</p>}

      {items.length > 0 && (
        <ul className="rows media__list">
          {items.map((m) => (
            <MediaRow
              key={m.id || m._tempId}
              item={m}
              busy={busy}
              onRemove={() => removeItem(m)}
            />
          ))}
        </ul>
      )}

      <div className="media__triggers">
        <button
          type="button"
          className={`btn btn--sm ${addKind === 'image' ? 'btn--solid' : 'btn--ghost'}`}
          disabled={busy}
          onClick={() => {
            setAddKind((k) => (k === 'image' ? null : 'image'));
            setExtUrl('');
            setError('');
          }}
        >
          <Icon name="image" size={15} />
          <span>+ Добавить фото</span>
        </button>
        <button
          type="button"
          className={`btn btn--sm ${addKind === 'video' ? 'btn--solid' : 'btn--ghost'}`}
          disabled={busy}
          onClick={() => {
            setAddKind((k) => (k === 'video' ? null : 'video'));
            setExtUrl('');
            setError('');
          }}
        >
          <Icon name="video" size={15} />
          <span>+ Добавить видео</span>
        </button>
      </div>

      {addKind && (
        <div className="media__picker">
          <FileUploader
            key={addKind}
            kind={addKind}
            compact
            label={addKind === 'image' ? 'Загрузить фото в S3 или выбрать из медиатеки' : 'Загрузить видео в S3 или выбрать из медиатеки'}
            allowExternalUrl={false}
            disabled={busy}
            onChangeFileId={(fid, meta) => {
              if (fid) attachFile(addKind, fid, meta);
            }}
          />
          <div className="media__url-fallback">
            <input
              type="url"
              placeholder={addKind === 'image' ? 'Или вставьте внешнюю ссылку на фото https://…' : 'Или вставьте ссылку на видео https://…'}
              value={extUrl}
              onChange={(e) => {
                setExtUrl(e.target.value);
                if (error) setError('');
              }}
              aria-label="Внешняя ссылка на медиа"
              disabled={busy}
            />
            <button type="button" className="btn btn--ghost btn--sm" disabled={busy || !extUrl.trim()} onClick={attachUrl}>
              Добавить по URL
            </button>
          </div>
        </div>
      )}
    </fieldset>
  );
}

export default function LessonForm({ moduleId, moduleTitle, lesson, onSaved, onCancel, onDelete }) {
  const toast = useToast();
  const [v, setV] = useState({
    title: lesson?.title ?? '',
    content: lesson?.content ?? '',
    video_file_id: lesson?.video_file_id ?? null,
    video_url: lesson?.video_url ?? '',
    is_interactive: lesson?.is_interactive ?? false,
    target_gesture: lesson?.target_gesture ?? '',
  });
  const [stagedMedia, setStagedMedia] = useState([]);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (name) => (e) => {
    setErrors((prev) => ({ ...prev, [name]: undefined }));
    setError('');
    setV((s) => ({ ...s, [name]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!v.title.trim()) nextErrors.title = 'Введите название урока';
    const urlErr = !v.video_file_id ? validateOptionalUrl(v.video_url) : '';
    if (urlErr) nextErrors.video_url = urlErr;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    // пустые строки → null, чтобы очищать необязательные поля
    const body = {
      title: v.title.trim(),
      content: v.content.trim() || null,
      video_file_id: v.video_file_id || null,
      video_url: v.video_file_id ? null : v.video_url.trim() || null,
      is_interactive: v.is_interactive,
      target_gesture: v.is_interactive ? v.target_gesture.trim() || null : null,
    };

    setBusy(true);
    setError('');
    try {
      let saved;
      if (lesson) {
        saved = await academy.lessons.update(lesson.id, body);
        toast.success('Урок обновлён.');
      } else {
        saved = await academy.lessons.create({ ...body, module_id: moduleId });
        if (stagedMedia.length > 0) {
          await Promise.all(
            stagedMedia.map((m) =>
              academy.lessons.addMedia(saved.id, {
                media_type: m.media_type,
                file_id: m.file_id || undefined,
                media_url: m.media_url || undefined,
              })
            )
          );
        }
        toast.success('Урок создан.');
      }
      onSaved(saved);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form className="panel lform-pane" onSubmit={submit} noValidate>
      <div className="lform-pane__head">
        <div>
          {moduleTitle && <span className="lform-pane__eyebrow">Модуль: {moduleTitle}</span>}
          <h3>{lesson ? 'Редактирование урока' : 'Новый урок'}</h3>
        </div>
        {lesson && onDelete && (
          <button
            type="button"
            className="btn btn--danger btn--sm"
            disabled={busy}
            onClick={() => onDelete(lesson)}
          >
            <Icon name="trash" size={15} />
            <span>Удалить урок</span>
          </button>
        )}
      </div>

      {error && <p className="alert" role="alert">{error}</p>}

      <Field
        label="Название урока"
        value={v.title}
        onChange={set('title')}
        maxLength={200}
        placeholder="Например: Буква А"
        error={errors.title}
        autoFocus={!lesson}
      />

      <FileUploader
        kind="video"
        label="Видео урока"
        hint="Загрузите видео в S3 (будет сохранено по video_file_id) или вставьте ссылку на YouTube."
        fileId={v.video_file_id}
        externalUrl={v.video_url}
        externalPlaceholder="https://youtube.com/watch?v=… или прямая ссылка на mp4/webm"
        externalHint="YouTube (включая Shorts) или прямая ссылка на видеофайл"
        disabled={busy}
        onChangeFileId={(fid) => {
          setError('');
          setV((s) => ({ ...s, video_file_id: fid }));
        }}
        onChangeExternalUrl={(url) => {
          setError('');
          setErrors((prev) => ({ ...prev, video_url: undefined }));
          setV((s) => ({ ...s, video_url: url }));
        }}
      />
      {errors.video_url && <p className="field__err" role="alert">{errors.video_url}</p>}

      <Field
        label="Конспект урока"
        multiline
        optional
        value={v.content}
        onChange={set('content')}
        placeholder="Пошаговое объяснение жеста, советы по положению руки…"
        hint="Абзацы разделяйте пустой строкой; строки с «-» или «1.» станут списками"
      />

      <div className="lform-pane__box">
        <Checkbox
          label="Интерактивный урок (практика с умной перчаткой)"
          checked={v.is_interactive}
          onChange={set('is_interactive')}
        />
        {v.is_interactive && (
          <Field
            label="Целевой жест"
            value={v.target_gesture}
            onChange={set('target_gesture')}
            maxLength={100}
            placeholder="Например: А или Привет"
          />
        )}
      </div>

      <MediaEditor
        lessonId={lesson?.id ?? null}
        staged={stagedMedia}
        onAddStaged={(item) => setStagedMedia((list) => [...list, item])}
        onRemoveStaged={(tempId) => setStagedMedia((list) => list.filter((x) => x._tempId !== tempId))}
      />

      <div className="lform__actions">
        <button type="submit" className="btn btn--solid" disabled={busy}>
          <Icon name="check" size={17} />
          <span>{busy ? 'Сохраняем…' : lesson ? 'Сохранить изменения' : 'Создать урок'}</span>
        </button>
        {onCancel && (
          <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={busy}>
            Отмена
          </button>
        )}
      </div>
    </form>
  );
}
