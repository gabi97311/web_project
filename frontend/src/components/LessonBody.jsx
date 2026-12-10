import { useEffect, useMemo, useRef, useState } from 'react';
import { academy } from '../api';
import { useStorageUrl } from '../hooks/useStorageUrl';
import { useI18n } from '../i18n';
import GloveStatusCard from './GloveStatusCard';
import Icon from './Icon';

const SPEEDS = [0.5, 0.75, 1, 1.25];

function StorageVideoEmbed({ fileId, fallbackUrl }) {
  const { url, loading } = useStorageUrl(fileId, fallbackUrl || '');
  if (loading && !url) {
    return (
      <div className="vstage">
        <div className="vstage__frame vstage__loading">Загружаем видео…</div>
      </div>
    );
  }
  if (!url) return null;
  return <VideoEmbed url={url} />;
}

function VideoEmbed({ url }) {
  const { t } = useI18n();
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/);
  const videoRef = useRef(null);
  const [mirror, setMirror] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);

  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = speed;
  }, [speed]);

  return (
    <div className="vstage">
      <div className={`vstage__frame ${mirror ? 'is-mirrored' : ''}`}>
        {yt ? (
          <iframe
            className="video"
            src={`https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&cc_load_policy=1&hl=ru`}
            title="Lesson video"
            allowFullScreen
          />
        ) : (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video
            ref={videoRef}
            className="video"
            src={url}
            controls
            loop={loop}
            preload="metadata"
            onLoadedMetadata={() => {
              if (videoRef.current) videoRef.current.playbackRate = speed;
            }}
          />
        )}
      </div>

      <div className="vtoolbar" role="toolbar" aria-label={t('lesson.mirror')}>
        <button
          type="button"
          className={`vtool ${mirror ? 'is-on' : ''}`}
          aria-pressed={mirror}
          onClick={() => setMirror((v) => !v)}
        >
          <Icon name="flip" size={16} />
          <span>{t('lesson.mirror')}</span>
        </button>

        {yt ? (
          <span className="vtoolbar__hint">{t('lesson.ytHint')}</span>
        ) : (
          <>
            <div className="vspeed" role="group" aria-label="Playback speed">
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`vtool vtool--chip ${speed === s ? 'is-on' : ''}`}
                  aria-pressed={speed === s}
                  onClick={() => setSpeed(s)}
                >
                  {s}×
                </button>
              ))}
            </div>
            <button
              type="button"
              className={`vtool ${loop ? 'is-on' : ''}`}
              aria-pressed={loop}
              onClick={() => setLoop((v) => !v)}
            >
              <Icon name="repeat" size={16} />
              <span>{t('lesson.loop')}</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}

const BULLET = /^\s*[-•*–]\s+/;
const NUMBERED = /^\s*\d+[.)]\s+/;

// Текст урока (без HTML — безопасно). Абзацы — по пустой строке; строки с «-», «•» или «1.» превращаются в списки,
// короткая строка без точки между абзацами — в подзаголовок. Так конспект легче просматривать глазами.
function Blocks({ text }) {
  const blocks = text.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return blocks.map((block, i) => {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length && lines.every((l) => BULLET.test(l))) {
      return <ul key={i}>{lines.map((l, j) => <li key={j}>{l.replace(BULLET, '')}</li>)}</ul>;
    }
    if (lines.length && lines.every((l) => NUMBERED.test(l))) {
      return <ol key={i}>{lines.map((l, j) => <li key={j}>{l.replace(NUMBERED, '')}</li>)}</ol>;
    }
    if (blocks.length > 1 && lines.length === 1 && lines[0].length <= 48 && !/[.!?:;,…]$/.test(lines[0])) {
      return <h3 key={i}>{lines[0]}</h3>;
    }
    return <p key={i}>{block}</p>;
  });
}

function ImageLightbox({ images, index, onChange, onClose }) {
  const { t } = useI18n();
  const active = index !== null && images[index];

  useEffect(() => {
    if (!active) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' && images.length > 1) onChange((index + 1) % images.length);
      else if (e.key === 'ArrowLeft' && images.length > 1) onChange((index - 1 + images.length) % images.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, images.length, index, onChange, onClose]);

  if (!active) return null;

  return (
    <div
      className="lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={active.alt}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="lightbox__top">
        <span className="lightbox__counter">{t('lesson.angleOf', { cur: index + 1, total: images.length })}</span>
        <button type="button" className="lightbox__close" onClick={onClose} aria-label="Close">
          <Icon name="close" size={24} />
        </button>
      </div>
      {images.length > 1 && (
        <button
          type="button"
          className="lightbox__nav lightbox__nav--prev"
          onClick={() => onChange((index - 1 + images.length) % images.length)}
          aria-label="Previous"
        >
          <Icon name="chevronLeft" size={26} />
        </button>
      )}
      <img src={active.url} alt={active.alt} className="lightbox__img" />
      {images.length > 1 && (
        <button
          type="button"
          className="lightbox__nav lightbox__nav--next"
          onClick={() => onChange((index + 1) % images.length)}
          aria-label="Next"
        >
          <Icon name="chevronRight" size={26} />
        </button>
      )}
    </div>
  );
}

export default function LessonBody({ lesson }) {
  const { t } = useI18n();
  const [zoomIndex, setZoomIndex] = useState(null);
  const [resolvedMediaUrls, setResolvedMediaUrls] = useState({});

  const mediaList = useMemo(() => lesson.media || [], [lesson.media]);

  useEffect(() => {
    const fileIds = mediaList.map((m) => m.file_id).filter(Boolean);
    if (!fileIds.length) {
      setResolvedMediaUrls({});
      return;
    }
    const ctrl = new AbortController();
    Promise.all(
      fileIds.map((fid) =>
        academy.storage
          .getUrl(fid, { signal: ctrl.signal, silentAuth: true })
          .then((res) => [fid, res?.url || ''])
          .catch(() => [fid, ''])
      )
    ).then((entries) => {
      if (!ctrl.signal.aborted) {
        setResolvedMediaUrls(Object.fromEntries(entries));
      }
    });
    return () => ctrl.abort();
  }, [mediaList]);

  const images = mediaList
    .filter((m) => m.media_type === 'image')
    .map((m, i) => ({
      id: m.id,
      url: (m.file_id && resolvedMediaUrls[m.file_id]) || m.media_url || '',
      alt: `${lesson.title} — ${t('lesson.angle', { n: i + 1 })}`,
    }))
    .filter((img) => Boolean(img.url));

  const videos = mediaList.filter((m) => m.media_type === 'video' && (m.file_id || m.media_url));

  return (
    <>
      {(lesson.video_file_id || lesson.video_url) && (
        <StorageVideoEmbed fileId={lesson.video_file_id} fallbackUrl={lesson.video_url} />
      )}
      {lesson.is_interactive && <GloveStatusCard gesture={lesson.target_gesture} />}
      {videos.map((m) => (
        <StorageVideoEmbed key={m.id} fileId={m.file_id} fallbackUrl={m.media_url} />
      ))}
      {lesson.content && (
        <section className="notes" aria-labelledby="lesson-notes">
          <h2 id="lesson-notes">{t('lesson.notes')}</h2>
          <div className="prose"><Blocks text={lesson.content} /></div>
        </section>
      )}
      {images.length > 0 && (
        <section className="gallery-sec" aria-label={t('lesson.galleryTitle')}>
          <div className="gallery-sec__head">
            <h2>{t('lesson.galleryTitle')}</h2>
            <span>{t('lesson.galleryHint')}</span>
          </div>
          <div className="gallery">
            {images.map((img, i) => (
              <button
                key={img.id}
                type="button"
                className="gallery__item"
                onClick={() => setZoomIndex(i)}
                aria-label={img.alt}
              >
                <img src={img.url} alt={img.alt} loading="lazy" />
                <span className="gallery__cap">{t('lesson.angle', { n: i + 1 })}</span>
                <span className="gallery__zoom" aria-hidden="true"><Icon name="zoomIn" size={18} /></span>
              </button>
            ))}
          </div>
        </section>
      )}
      <ImageLightbox images={images} index={zoomIndex} onChange={setZoomIndex} onClose={() => setZoomIndex(null)} />
    </>
  );
}
