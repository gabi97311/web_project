import { useMemo, useState } from 'react';
import Ring from './Ring';

export const XP_PER_LESSON = 20;
export const XP_PER_LEVEL = 250;

// Уровень / XP / «Крылья» считаются из отметок «пройдено» (progress.js):
// 1 пройденный урок = 20 XP и 1 «крыло» (қанат); каждые 250 XP — новый уровень.
export function LevelCard({ lessonsDone }) {
  const xp = lessonsDone * XP_PER_LESSON;
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  const inLevel = xp % XP_PER_LEVEL;

  return (
    <section className="levelcard" aria-label="Уровень">
      <h2>Уровень</h2>
      <Ring value={(100 * inLevel) / XP_PER_LEVEL} size={92} stroke={7} className="ring--level">
        <span className="levelcard__n">{level}</span>
      </Ring>
      <p className="levelcard__row">Уровень: {level}</p>
      <p className="levelcard__row">Опыт: {inLevel} из {XP_PER_LEVEL}</p>
      <p className="levelcard__row">Крылья (пройдено уроков): {lessonsDone}</p>
    </section>
  );
}

const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

// Календарь активности: сколько уроков пройдено в каждый из последних дней.
export function ActivityCalendar({ progress }) {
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
    <section className="cal" aria-label="Активность">
      <h2>Активность</h2>
      <select className="cal__select" value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Период">
        <option value="week">За неделю</option>
        <option value="month">За 4 недели</option>
      </select>
      <p className="cal__sum">Пройдено уроков: {total}</p>
      <div className="cal__grid">
        {cells.map(({ date, n }) => (
          <span
            key={date.toISOString()}
            className="cal__day"
            title={`${date.toLocaleDateString('ru-RU')}: ${n} ур.`}
          >
            {/* число внутри клетки — активность видна не только по цвету */}
            <span className={`cal__cell cal__cell--${Math.min(n, 3)}`}>{n || ''}</span>
            {mode === 'week' && <span className="cal__wd" aria-hidden="true">{date.toLocaleDateString('ru-RU', { weekday: 'short' })}</span>}
          </span>
        ))}
      </div>
    </section>
  );
}
