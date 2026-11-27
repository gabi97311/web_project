import { useMemo, useState } from 'react';
import { useI18n } from '../i18n';
import Ring from './Ring';

export const XP_PER_LESSON = 20;
export const XP_PER_LEVEL = 250;

export function LevelCard({ lessonsDone }) {
  const { t } = useI18n();
  const xp = lessonsDone * XP_PER_LESSON;
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  const inLevel = xp % XP_PER_LEVEL;

  return (
    <section className="levelcard" aria-label={t('courses.levelTitle')}>
      <h2>{t('courses.levelTitle')}</h2>
      <Ring value={(100 * inLevel) / XP_PER_LEVEL} size={92} stroke={7} className="ring--level">
        <span className="levelcard__n">{level}</span>
      </Ring>
      <p className="levelcard__row">{t('courses.levelRow', { n: level })}</p>
      <p className="levelcard__row">{t('courses.xpRow', { cur: inLevel, max: XP_PER_LEVEL })}</p>
      <p className="levelcard__row">{t('courses.wingsRow', { n: lessonsDone })}</p>
    </section>
  );
}

const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export function ActivityCalendar({ progress }) {
  const { t, locale } = useI18n();
  const [mode, setMode] = useState('week');
  const days = mode === 'week' ? 7 : 28;

  const { cells, total } = useMemo(() => {
    const counts = {};
    for (const ts of Object.values(progress)) {
      const k = dayKey(new Date(ts));
      counts[k] = (counts[k] || 0) + 1;
    }
    const today = new Date();
    const list = Array.from({ length: days }, (_, i) => {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1 - i));
      return { date: d, n: counts[dayKey(d)] || 0 };
    });
    return { cells: list, total: list.reduce((sum, c) => sum + c.n, 0) };
  }, [progress, days]);

  return (
    <section className="cal" aria-label={t('courses.activityTitle')}>
      <h2>{t('courses.activityTitle')}</h2>
      <select className="cal__select" value={mode} onChange={(e) => setMode(e.target.value)} aria-label={t('courses.activityTitle')}>
        <option value="week">{t('courses.week')}</option>
        <option value="month">{t('courses.month')}</option>
      </select>
      <p className="cal__sum">{t('courses.lessonsDoneSum', { n: total })}</p>
      <div className="cal__grid">
        {cells.map(({ date, n }) => (
          <span
            key={date.toISOString()}
            className="cal__day"
            title={`${date.toLocaleDateString(locale)}: ${n}`}
          >
            <span className={`cal__cell cal__cell--${Math.min(n, 3)}`}>{n || ''}</span>
            {mode === 'week' && <span className="cal__wd" aria-hidden="true">{date.toLocaleDateString(locale, { weekday: 'short' })}</span>}
          </span>
        ))}
      </div>
    </section>
  );
}
