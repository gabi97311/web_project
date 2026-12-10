import { useState } from 'react';
import { academy, formatBytes } from '../../api';
import { useFetch } from '../../hooks/useFetch';
import { useStorageUrl } from '../../hooks/useStorageUrl';
import ConfirmDialog from '../../components/ConfirmDialog';
import Icon from '../../components/Icon';
import { EmptyState, RowsSkeleton } from '../../components/Skeleton';
import StateView from '../../components/StateView';
import { useToast } from '../../components/ToastContext';
import FileUploader from './FileUploader';

function MediaThumb({ file }) {
  const isImage = file.kind === 'image';
  const { url } = useStorageUrl(file.status === 'ready' && isImage ? file.id : null);

  if (isImage && url) {
    return (
      <div className="libcard__thumb">
        <img src={url} alt={file.filename} loading="lazy" />
      </div>
    );
  }
  return (
    <div className={`libcard__thumb libcard__thumb--icon ${isImage ? 'is-image' : 'is-video'}`}>
      <Icon name={isImage ? 'image' : 'video'} size={24} />
    </div>
  );
}

export default function StorageLibrary() {
  const toast = useToast();
  const [kindFilter, setKindFilter] = useState('all'); // 'all' | 'video' | 'image'
  const [uploadKind, setUploadKind] = useState(null);  // null | 'video' | 'image'
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [previewItem, setPreviewItem] = useState(null); // { file, url }

  const { data, error, loading, reload } = useFetch(
    () => academy.storage.listFiles(kindFilter === 'all' ? {} : { kind: kindFilter }),
    [kindFilter]
  );

  const openFile = async (file, download = false) => {
    setBusyId(file.id);
    setActionError('');
    try {
      const res = await academy.storage.getUrl(file.id, { download });
      if (download) {
        window.open(res.url, '_blank', 'noopener,noreferrer');
      } else {
        setPreviewItem({ file, url: res.url });
      }
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const confirmPending = async (file) => {
    setBusyId(file.id);
    setActionError('');
    try {
      await academy.storage.confirm(file.id);
      toast.success(`Файл «${file.filename}» подтверждён.`);
      reload();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setBusyId(pendingDelete.id);
    setActionError('');
    try {
      await academy.storage.remove(pendingDelete.id);
      toast.info(`Файл «${pendingDelete.filename}» удалён из S3.`);
      if (previewItem?.file?.id === pendingDelete.id) setPreviewItem(null);
      setPendingDelete(null);
      reload();
    } catch (err) {
      setActionError(err.message);
      setPendingDelete(null);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="slib" aria-label="Медиатека S3">
      <div className="slib__bar">
        <div className="studio-pills" role="tablist" aria-label="Фильтр по типу файла">
          {[
            ['all', 'Все файлы'],
            ['video', 'Видео'],
            ['image', 'Фото'],
          ].map(([key, text]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={kindFilter === key}
              className={`studio-pill ${kindFilter === key ? 'is-active' : ''}`}
              onClick={() => setKindFilter(key)}
            >
              {text}
            </button>
          ))}
        </div>

        <div className="slib__bar-actions">
          <button
            type="button"
            className={`btn btn--sm ${uploadKind === 'video' ? 'btn--solid' : 'btn--ghost'}`}
            onClick={() => setUploadKind((k) => (k === 'video' ? null : 'video'))}
          >
            <Icon name="video" size={16} />
            <span>Загрузить видео</span>
          </button>
          <button
            type="button"
            className={`btn btn--sm ${uploadKind === 'image' ? 'btn--solid' : 'btn--ghost'}`}
            onClick={() => setUploadKind((k) => (k === 'image' ? null : 'image'))}
          >
            <Icon name="image" size={16} />
            <span>Загрузить фото</span>
          </button>
        </div>
      </div>

      {uploadKind && (
        <div className="panel slib__uploader">
          <FileUploader
            key={uploadKind}
            kind={uploadKind}
            label={uploadKind === 'video' ? 'Новое видео в S3' : 'Новое фото в S3'}
            allowExternalUrl={false}
            onUploaded={() => {
              setUploadKind(null);
              reload();
            }}
          />
        </div>
      )}

      {actionError && <p className="alert" role="alert">{actionError}</p>}

      {previewItem && (
        <div className="panel slib__preview">
          <div className="slib__preview-head">
            <strong>{previewItem.file.filename}</strong>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPreviewItem(null)}>
              <Icon name="close" size={16} />
              <span>Закрыть</span>
            </button>
          </div>
          {previewItem.file.kind === 'image' ? (
            <img src={previewItem.url} alt={previewItem.file.filename} className="slib__preview-media" />
          ) : (
            // eslint-disable-next-line jsx-a11y/media-has-caption
            <video src={previewItem.url} controls autoPlay className="slib__preview-media" />
          )}
        </div>
      )}

      <StateView loading={loading} error={error} onRetry={reload} skeleton={<RowsSkeleton count={4} />}>
        {data?.length ? (
          <ul className="rows">
            {data.map((f) => {
              const rowBusy = busyId === f.id;
              const ready = f.status === 'ready';
              return (
                <li key={f.id} className="row libcard">
                  <div className="row__main">
                    <MediaThumb file={f} />
                    <div className="libcard__info">
                      <strong className="ellipsis" title={f.filename}>{f.filename}</strong>
                      <div className="libcard__meta">
                        <span className="badge">{f.kind === 'video' ? 'Видео' : 'Фото'}</span>
                        <span className={`badge ${ready ? 'badge--ok' : 'badge--warn'}`}>
                          {ready ? 'Готов' : 'Ожидает подтверждения'}
                        </span>
                        <span>{formatBytes(f.size)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="row__actions">
                    {ready ? (
                      <>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          disabled={rowBusy}
                          onClick={() => openFile(f, false)}
                        >
                          <Icon name="eye" size={15} />
                          <span>Открыть</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          disabled={rowBusy}
                          onClick={() => openFile(f, true)}
                        >
                          <Icon name="download" size={15} />
                          <span>Скачать</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--ghost btn--sm"
                        disabled={rowBusy}
                        onClick={() => confirmPending(f)}
                      >
                        <Icon name="check" size={15} />
                        <span>Подтвердить</span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn--danger btn--sm"
                      disabled={rowBusy}
                      onClick={() => setPendingDelete(f)}
                    >
                      <Icon name="trash" size={15} />
                      <span>Удалить</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon="folder"
            title="Файлов в медиатеке пока нет"
            description="Загрузите видео или фото в S3 — их можно будет прикреплять к обложкам курсов и урокам."
          />
        )}
      </StateView>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Удалить файл из S3?"
        message={
          pendingDelete
            ? `Файл «${pendingDelete.filename}» будет удалён из хранилища S3. Если он был привязан к курсу или уроку, ссылка будет очищена.`
            : ''
        }
        confirmLabel="Удалить файл"
        danger
        busy={Boolean(busyId)}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </section>
  );
}
