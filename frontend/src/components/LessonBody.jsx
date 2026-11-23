import Icon from './Icon';

function VideoEmbed({ url }) {
  const yt = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/);
  if (yt) {
    // cc_load_policy=1 — субтитры включены по умолчанию (если они есть у видео); rel=0 — без чужих рекомендаций в конце.
    return (
      <iframe
        className="video"
        src={`https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&cc_load_policy=1&hl=ru`}
        title="Видео урока"
        allowFullScreen
      />
    );
  }
  // eslint-disable-next-line jsx-a11y/media-has-caption
  return <video className="video" src={url} controls preload="metadata" />;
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

export default function LessonBody({ lesson }) {
  const images = (lesson.media || []).filter((m) => m.media_type === 'image');
  const videos = (lesson.media || []).filter((m) => m.media_type === 'video');

  return (
    <>
      {lesson.video_url && <VideoEmbed url={lesson.video_url} />}
      {lesson.is_interactive && (
        <aside className="glove" aria-label="Практика с перчаткой">
          <span className="badge badge--accent"><Icon name="flag" size={16} /> Практика</span>
          <h3>Практика с умной перчаткой</h3>
          <p>
            Покажите жест{lesson.target_gesture && <> <strong className="glove__gesture">«{lesson.target_gesture}»</strong></>}.
          </p>
          <p className="glove__status">
            Проверка жеста перчаткой скоро появится. А пока повторите жест вместе с видео.
          </p>
        </aside>
      )}
      {videos.map((m) => <VideoEmbed key={m.id} url={m.media_url} />)}
      {lesson.content && (
        <section className="notes" aria-labelledby="lesson-notes">
          <h2 id="lesson-notes">Конспект</h2>
          <div className="prose"><Blocks text={lesson.content} /></div>
        </section>
      )}
      {images.length > 0 && (
        <div className="gallery">
          {images.map((m) => <img key={m.id} src={m.media_url} alt="" loading="lazy" />)}
        </div>
      )}
    </>
  );
}
