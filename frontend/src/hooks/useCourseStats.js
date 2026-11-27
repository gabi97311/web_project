import { useEffect, useState } from 'react';
import { academy } from '../api';

// У academy-service нет «сводки по курсу», поэтому считаем из дерева
// курс → модули → уроки. Кэшируем на минуту, чтобы не дёргать API повторно.
const TTL = 60_000;
const cache = new Map();

export function getStats(courseId) {
  const hit = cache.get(courseId);
  if (hit && Date.now() - hit.t < TTL) return hit.p;
  const p = academy.tree(courseId).then(({ modules }) => ({
    modules: modules.length,
    lessonIds: modules.flatMap((m) => m.lessons.map((l) => l.id)),
  }));
  cache.set(courseId, { t: Date.now(), p });
  p.catch(() => cache.delete(courseId));
  return p;
}

// Возвращает { [courseId]: { modules, lessonIds } | { unavailable: true } } — заполняется по мере загрузки.
export function useCourseStats(courses) {
  const [stats, setStats] = useState({});
  useEffect(() => {
    let off = false;
    (courses || []).forEach((c) => {
      getStats(c.id)
        .then((s) => !off && setStats((prev) => ({ ...prev, [c.id]: s })))
        .catch(() => !off && setStats((prev) => ({ ...prev, [c.id]: { unavailable: true, modules: 0, lessonIds: [] } })));
    });
    return () => { off = true; };
  }, [courses]);
  return stats;
}

export function percentDone(stats, done) {
  if (!stats || stats.unavailable || !stats.lessonIds?.length) return 0;
  const n = stats.lessonIds.filter((id) => done.has(id)).length;
  return Math.round((100 * n) / stats.lessonIds.length);
}
