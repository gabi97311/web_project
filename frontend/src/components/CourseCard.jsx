import { Link } from 'react-router-dom';
import { LESSONS, MODULES, plural } from '../format';
import Icon from './Icon';

function hash(text) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 100000;
  return h;
}

// Все пары тёмные: белый заголовок на любом из них читается с контрастом не ниже 4.5:1.
const GRADIENTS = [
  ['#14246b', '#1558c8'],
  ['#0f4c81', '#1565c0'],
  ['#2a2f9e', '#5b4bd6'],
  ['#0e5a8a', '#1b6fc0'],
  ['#3a2f9e', '#1558c8'],
  ['#1a3fa8', '#1b6fc0'],
];

export function gradientFor(title) {
  const [a, b] = GRADIENTS[hash(title) % GRADIENTS.length];
  return `linear-gradient(135deg, ${a}, ${b})`;
}

// Обложка для страницы курса (и как запасной вариант).
export function Cover({ course, className = '' }) {
  return (
    <div className={`cover ${className}`} style={course.cover_url ? undefined : { background: gradientFor(course.title) }}>
      {course.cover_url ? (
        <img src={course.cover_url} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = 'none')} />
      ) : (
        <span aria-hidden="true">{course.title.slice(0, 1).toUpperCase()}</span>
      )}
    </div>
  );
}

// Карточка курса: название, сколько модулей и уроков, прогресс текстом и полоской и явное действие.
// pct не передан (гость) — прогресс не показываем.
export default function CourseCard({ course, stats, pct, to = `/courses/${course.id}` }) {
  const hasProgress = typeof pct === 'number';
  const started = hasProgress && pct > 0;
  const bg = course.cover_url
    ? `linear-gradient(135deg, rgba(20,36,107,.9), rgba(21,88,200,.85)), url("${course.cover_url}") center/cover`
    : gradientFor(course.title);

  return (
    <Link to={to} className="lcard">
      <div className="lcard__top" style={{ background: bg }}>
        <h3 className="lcard__title">{course.title}</h3>
      </div>
      <div className="lcard__body">
        <p className="lcard__stats">
          {stats ? `${plural(stats.modules, MODULES)} · ${plural(stats.lessonIds.length, LESSONS)}` : 'Загрузка…'}
        </p>
        {hasProgress && (
          <div className="lcard__progress">
            <p>{started ? `Пройдено: ${pct}%` : 'Ещё не начат'}</p>
            <div className="progress" aria-hidden="true"><div className="progress__bar" style={{ width: `${pct}%` }} /></div>
          </div>
        )}
        <span className="lcard__cta">
          {started ? 'Продолжить' : 'Открыть курс'} <Icon name="arrowRight" size={20} />
        </span>
      </div>
    </Link>
  );
}
