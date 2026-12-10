import { useEffect, useId, useRef, useState } from 'react';
import { academy, formatBytes, STORAGE_LIMITS } from '../../api';
import { useStorageUrl } from '../../hooks/useStorageUrl';
import { validateOptionalUrl } from '../../validation';
import Icon from '../../components/Icon';
import { useToast } from '../../components/ToastContext';

const STAGE_LABEL = {
  init: 'Подготовка загрузки…',
  uploading: 'Загрузка в S3…',
  confirming: 'Проверка и подтверждение файла…',
};

/**
 * Универсальный загрузчик видео или фото в S3 (presigned POST + confirm)
 * с переключением: «Загрузить файл» | «Из медиатеки» | «По ссылке (URL)».
 */
export default function FileUploader({
  kind = 'video', // 'video' | 'image'
  label,
  hint,
  fileId = null,
  externalUrl = '',
  allowExternalUrl = true,
  externalPlaceholder,
  externalHint,
  onChangeFileId,
  onChangeExternalUrl,
  onUploaded,
  compact = false,
  disabled = false,
}) {
  const inputId = useId();
  const toast = useToast();
  const cfg = STORAGE_LIMITS[kind];
  const isImage = kind === 'image';

  const [mode, setMode] = useState(() => (!fileId && externalUrl && allowExternalUrl ? 'url' : 'upload'));
  const [dragging, setDragging] = useState(false);
  const [stage, setStage] = useState(''); // '' | 'init' | 'uploading' | 'confirming'
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [localPreview, setLocalPreview] = useState(null); // { fileId, url, filename, size }
  const [library, setLibrary] = useState({ items: [], loading: false, loaded: false, error: '' });
  const [downloading, setDownloading] = useState(false);

  const abortRef = useRef(null);
  const inputRef = useRef(null);

  const hasLocal = Boolean(localPreview && localPreview.fileId === fileId);
  const { url: resolvedUrl, meta: resolvedMeta, loading: loadingPreview } = useStorageUrl(
    hasLocal ? null : fileId,
    '',
    { enabled: Boolean(fileId && !hasLocal) }
  );

  const previewUrl = hasLocal ? localPreview.url : resolvedUrl;
  const previewName = hasLocal ? localPreview.filename : resolvedMeta?.filename || '';
  const previewSize = hasLocal ? localPreview.size : resolvedMeta?.size || 0;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (localPreview?.url?.startsWith('blob:')) {
        URL.revokeObjectURL(localPreview.url);
      }
    };
  }, [localPreview]);

  useEffect(() => {
    if (mode !== 'library' || library.loaded || library.loading) return;
    let active = true;
    setLibrary((s) => ({ ...s, loading: true, error: '' }));
    academy.storage
      .listFiles({ status: 'ready', kind, limit: 50 })
      .then((items) => {
        if (!active) return;
        setLibrary({ items: items || [], loading: false, loaded: true, error: '' });
      })
      .catch((err) => {
        if (!active) return;
        setLibrary({ items: [], loading: false, loaded: false, error: err.message });
      });
    return () => {
      active = false;
    };
  }, [mode, kind, library.loaded, library.loading]);

  const reloadLibrary = () => {
    setLibrary({ items: [], loading: false, loaded: false, error: '' });
  };

  const handleFile = async (file) => {
    if (!file || disabled || stage) return;
    setError('');
    setProgress(0);
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const confirmed = await academy.storage.uploadFile(kind, file, {
        signal: ctrl.signal,
        onStage: (s) => setStage(s === 'done' ? '' : s),
        onProgress: setProgress,
      });

      const blobUrl = URL.createObjectURL(file);
      if (localPreview?.url?.startsWith('blob:')) URL.revokeObjectURL(localPreview.url);
      setLocalPreview({
        fileId: confirmed.id,
        url: blobUrl,
        filename: confirmed.filename,
        size: confirmed.size,
      });

      onChangeFileId?.(confirmed.id, confirmed);
      if (allowExternalUrl && externalUrl) onChangeExternalUrl?.('');
      onUploaded?.(confirmed);
      setLibrary((s) => ({ ...s, loaded: false }));
      toast.success(isImage ? 'Фото загружено в S3.' : 'Видео загружено в S3.');
    } catch (err) {
      if (err?.name === 'AbortError') {
        toast.info('Загрузка отменена.');
      } else {
        setError(err.message || 'Не удалось загрузить файл.');
      }
    } finally {
      abortRef.current = null;
      setStage('');
      setProgress(0);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const cancelUpload = () => {
    abortRef.current?.abort();
  };

  const clearFile = () => {
    setError('');
    onChangeFileId?.(null, null);
  };

  const handleDownload = async () => {
    if (!fileId || downloading) return;
    setDownloading(true);
    try {
      const data = await academy.storage.getUrl(fileId, { download: true });
      if (data?.url) window.open(data.url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloading(false);
    }
  };

  const urlErr = mode === 'url' && externalUrl ? validateOptionalUrl(externalUrl) : '';
  const uploading = Boolean(stage);

  return (
    <div className={`uploader ${compact ? 'uploader--compact' : ''}`}>
      <div className="uploader__top">
        {label && <span className="uploader__label">{label}</span>}
        <div className="uploader__modes" role="tablist" aria-label="Способ добавления файла">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'upload'}
            className={`uploader__mode ${mode === 'upload' ? 'is-active' : ''}`}
            disabled={uploading || disabled}
            onClick={() => {
              setMode('upload');
              setError('');
            }}
          >
            <Icon name="upload" size={14} />
            <span>Загрузить</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'library'}
            className={`uploader__mode ${mode === 'library' ? 'is-active' : ''}`}
            disabled={uploading || disabled}
            onClick={() => {
              setMode('library');
              setError('');
            }}
          >
            <Icon name="folder" size={14} />
            <span>Медиатека</span>
          </button>
          {allowExternalUrl && (
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'url'}
              className={`uploader__mode ${mode === 'url' ? 'is-active' : ''}`}
              disabled={uploading || disabled}
              onClick={() => {
                setMode('url');
                setError('');
              }}
            >
              <Icon name="link" size={14} />
              <span>По ссылке</span>
            </button>
          )}
        </div>
      </div>

      {hint && <p className="uploader__hint">{hint}</p>}
      {error && <p className="alert uploader__alert" role="alert">{error}</p>}

      {uploading && (
        <div className="uploader__progress-box" role="status" aria-live="polite">
          <div className="uploader__progress-head">
            <span>{STAGE_LABEL[stage] || 'Загрузка…'}</span>
            <strong>{stage === 'uploading' ? `${progress}%` : '…'}</strong>
          </div>
          <div className="uploader__bar" aria-hidden="true">
            <div
              className={`uploader__bar-fill ${stage !== 'uploading' ? 'is-indeterminate' : ''}`}
              style={{ width: stage === 'uploading' ? `${progress}%` : '45%' }}
            />
          </div>
          <div className="uploader__progress-foot">
            <button type="button" className="btn btn--ghost btn--sm" onClick={cancelUpload}>
              Отменить
            </button>
          </div>
        </div>
      )}

      {!uploading && fileId && mode !== 'url' && (
        <div className="uploader__attached">
          <div className={`uploader__preview ${isImage ? 'uploader__preview--img' : 'uploader__preview--vid'}`}>
            {loadingPreview ? (
              <span className="uploader__preview-loading">Загружаем превью…</span>
            ) : previewUrl ? (
              isImage ? (
                <img src={previewUrl} alt={previewName || 'Превью изображения'} />
              ) : (
                // eslint-disable-next-line jsx-a11y/media-has-caption
                <video src={previewUrl} controls preload="metadata" />
              )
            ) : (
              <span className="uploader__preview-fallback">
                <Icon name={isImage ? 'image' : 'video'} size={28} />
              </span>
            )}
          </div>
          <div className="uploader__meta">
            <div className="uploader__file-title">
              <span className="badge badge--ok">S3 · Готов</span>
              <strong className="ellipsis" title={previewName || fileId}>
                {previewName || `${fileId.slice(0, 8)}…`}
              </strong>
            </div>
            {previewSize > 0 && <span className="uploader__file-size">{formatBytes(previewSize)}</span>}
            <div className="uploader__meta-actions">
              <label htmlFor={inputId} className="btn btn--ghost btn--sm">
                <Icon name="upload" size={14} />
                <span>Заменить</span>
              </label>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                disabled={downloading}
                onClick={handleDownload}
              >
                <Icon name="download" size={14} />
                <span>{downloading ? '…' : 'Скачать'}</span>
              </button>
              <button
                type="button"
                className="btn btn--danger btn--sm"
                disabled={disabled}
                onClick={clearFile}
              >
                <Icon name="trash" size={14} />
                <span>Убрать</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={cfg.accept}
        className="sr-only"
        disabled={uploading || disabled}
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      {!uploading && mode === 'upload' && !fileId && (
        <label
          htmlFor={inputId}
          className={`dropzone ${dragging ? 'is-dragging' : ''} ${disabled ? 'is-disabled' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!disabled) handleFile(e.dataTransfer.files?.[0]);
          }}
        >
          <span className="dropzone__icon">
            <Icon name={isImage ? 'image' : 'video'} size={24} />
          </span>
          <span className="dropzone__title">
            Перетащите {isImage ? 'фото' : 'видео'} сюда или <u>выберите файл</u>
          </span>
          <span className="dropzone__sub">
            {cfg.extsLabel} · до {cfg.maxLabel}
          </span>
        </label>
      )}

      {!uploading && mode === 'library' && (
        <div className="uploader__library">
          <div className="uploader__library-head">
            <span>Загруженные {isImage ? 'фото' : 'видео'} (статус «Готов»)</span>
            <button type="button" className="btn btn--ghost btn--sm" onClick={reloadLibrary} disabled={library.loading}>
              <Icon name="refresh" size={14} />
              <span>Обновить</span>
            </button>
          </div>
          {library.error && <p className="alert" role="alert">{library.error}</p>}
          {library.loading ? (
            <p className="uploader__hint">Загружаем список файлов…</p>
          ) : library.items.length === 0 ? (
            <p className="uploader__hint">
              Пока нет подтверждённых {isImage ? 'изображений' : 'видео'} в S3. Переключитесь на вкладку «Загрузить».
            </p>
          ) : (
            <ul className="uploader__library-list">
              {library.items.map((item) => {
                const selected = item.id === fileId;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`uploader__lib-item ${selected ? 'is-selected' : ''}`}
                      onClick={() => {
                        onChangeFileId?.(item.id, item);
                        if (allowExternalUrl && externalUrl) onChangeExternalUrl?.('');
                        setMode('upload');
                      }}
                    >
                      <Icon name={isImage ? 'image' : 'video'} size={16} />
                      <span className="ellipsis">{item.filename}</span>
                      <small>{formatBytes(item.size)}</small>
                      {selected && <span className="badge badge--ok">Выбрано</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {!uploading && mode === 'url' && allowExternalUrl && (
        <div className="uploader__url-box">
          <input
            type="url"
            value={externalUrl}
            maxLength={512}
            disabled={disabled}
            placeholder={externalPlaceholder || (isImage ? 'https://…/cover.jpg' : 'https://youtube.com/watch?v=…')}
            onChange={(e) => {
              onChangeExternalUrl?.(e.target.value);
              if (fileId && e.target.value.trim()) onChangeFileId?.(null, null);
            }}
            aria-label={label || 'Внешняя ссылка'}
          />
          {externalHint && <p className="uploader__hint">{externalHint}</p>}
          {urlErr && <p className="field__err" role="alert">{urlErr}</p>}
        </div>
      )}
    </div>
  );
}
