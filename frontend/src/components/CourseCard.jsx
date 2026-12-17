import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStorageUrl } from '../hooks/useStorageUrl';
import { useI18n } from '../i18n';
import { PlayIcon } from './Icon';
import Ring from './Ring';

function hash(text) {
  let h = 0;
  for (const ch of text) h = (h * 31 + ch.charCodeAt(0)) % 100000;
  return h;
}

// 4 фирменных градиента карточек из референса (синий→циан, фиолетовый→индиго, индиго→бирюза, глубокий синий→небесный).
const GRADIENTS = [
  ['#2563EB', '#00C2FF'],
  ['#6D4CFF', '#4361EE'],
  ['#1E3A8A', '#2563EB'],
  ['#4F46E5', '#14B8A6'],
  ['#2B59FF', '#38BDF8'],
  ['#3730A3', '#3B82F6'],
];

export function gradientFor(title) {
  const [a, b] = GRADIENTS[hash(title) % GRADIENTS.length];
  return `linear-gradient(135deg, ${a}, ${b})`;
}

export function Cover({ course, className = '' }) {
  const { url: coverUrl } = useStorageUrl(course.cover_file_id, course.cover_url || '');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [coverUrl]);

  const showImg = Boolean(coverUrl && !failed);

  return (
    <div className={`cover ${className}`} style={showImg ? undefined : { background: gradientFor(course.title) }}>
      {showImg ? (
        <img src={coverUrl} alt={course.title} loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <span aria-hidden="true">{course.title.slice(0, 1).toUpperCase()}</span>
      )}
    </div>
  );
}

/**
 * Карточка курса в стиле референса:
 *  - градиентная верхняя часть с круговым кольцом прогресса (%) слева и белым заголовком;
 *  - плавающая круглая белая кнопка Play (▶) на стыке с нижней белой полосой;
 *  - чистая белая нижняя полоса со статистикой модулей и уроков.
 */
export default function CourseCard({ course, stats, pct, to = `/courses/${course.id}` }) {
  const { t, countModules, countLessons } = useI18n();
  const { url: coverUrl } = useStorageUrl(course.cover_file_id, course.cover_url || '');
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [coverUrl]);

  const hasProgress = typeof pct === 'number' && !stats?.unavailable;
  const showImg = Boolean(coverUrl && !imgFailed);

  const statsLabel = !stats
    ? t('courses.loadingProgram')
    : stats.unavailable
      ? t('courses.courseProgram')
      : `${countModules(stats.modules)} · ${countLessons(stats.lessonIds.length)}`;

  return (
    <Link to={to} className="lcard">
      <div className="lcard__top" style={{ background: gradientFor(course.title) }}>
        {showImg && (
          <img
            src={coverUrl}
            alt=""
            className="lcard__bg"
            loading="lazy"
            onError={() => setImgFailed(true)}
          />
        )}
        <div className="lcard__scrim" aria-hidden="true" />
        <div className="lcard__top-row">
          {hasProgress && (
            <Ring value={pct} size={56} stroke={5} className="ring--card">
              <span>{pct}%</span>
            </Ring>
          )}
          <h3 className="lcard__title">{course.title}</h3>
        </div>
        <span className="lcard__play" aria-hidden="true">
          <PlayIcon size={16} />
        </span>
      </div>
      <div className="lcard__body">
        <div className="lcard__meta-row">
          <span className="lcard__cat">{t(`categories.${course.category || 'basics'}`)}</span>
          <p className="lcard__stats">{statsLabel}</p>
        </div>
        <span className="lcard__cta">
          {hasProgress && pct > 0 ? t('courses.continueCourse') : t('courses.openCourse')}
        </span>
      </div>
    </Link>
  );
}
