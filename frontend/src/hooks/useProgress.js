import { useCallback, useEffect, useMemo, useState } from 'react';
import { academy } from '../api';
import { useAuth } from '../AuthContext';

export const COURSE_CATEGORIES = ['basics', 'dactyl', 'everyday', 'glove', 'pedagogy'];

// Shared in-memory store synced with PostgreSQL (academy-service /progress)
let storeUserId = null;
let storeEntries = [];
let storeLoaded = false;
let inflight = null;
const listeners = new Set();

function notify() {
  for (const fn of listeners) fn(storeEntries, storeLoaded);
}

function resetStore(userId) {
  storeUserId = userId;
  storeEntries = [];
  storeLoaded = false;
  inflight = null;
  notify();
}

async function fetchProgressFor(userId, force = false) {
  if (!userId) {
    resetStore(null);
    return [];
  }
  if (storeUserId !== userId) {
    resetStore(userId);
  }
  if (storeLoaded && !force) return storeEntries;
  if (inflight && !force) return inflight;

  inflight = academy.progress
    .list()
    .then((rows) => {
      if (storeUserId === userId) {
        storeEntries = Array.isArray(rows) ? rows : [];
        storeLoaded = true;
        notify();
      }
      return storeEntries;
    })
    .catch(() => {
      if (storeUserId === userId) {
        storeLoaded = true;
        notify();
      }
      return storeEntries;
    })
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

/**
 * Loads and mutates the authenticated user's lesson progress directly in PostgreSQL.
 * Returns:
 * - entries: [{ lesson_id, course_id, course_category, completed_at }]
 * - progress: { [lessonId]: timestampMs } (compatible with ActivityCalendar & LevelCard)
 * - done: Set<lessonId>
 * - setLessonDone(lessonId, completed, courseMeta?) -> Promise<void>
 */
export function useProgress() {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [entries, setEntries] = useState(() => (storeUserId === userId ? storeEntries : []));
  const [loaded, setLoaded] = useState(() => (userId ? storeUserId === userId && storeLoaded : true));

  useEffect(() => {
    const onChange = (nextEntries, nextLoaded) => {
      setEntries(nextEntries);
      setLoaded(nextLoaded);
    };
    listeners.add(onChange);

    if (!userId) {
      resetStore(null);
      setEntries([]);
      setLoaded(true);
    } else {
      fetchProgressFor(userId);
    }

    return () => {
      listeners.delete(onChange);
    };
  }, [userId]);

  const progress = useMemo(() => {
    const map = {};
    for (const row of entries) {
      const ts = new Date(row.completed_at).getTime();
      map[row.lesson_id] = Number.isNaN(ts) ? Date.now() : ts;
    }
    return map;
  }, [entries]);

  const done = useMemo(() => new Set(entries.map((r) => r.lesson_id)), [entries]);

  const setLessonDone = useCallback(
    async (lessonId, completed, meta = {}) => {
      if (!userId) return;
      if (completed) {
        const saved = await academy.progress.complete(lessonId);
        const exists = storeEntries.some((r) => r.lesson_id === lessonId);
        if (!exists) {
          storeEntries = [
            {
              lesson_id: lessonId,
              course_id: meta.courseId || null,
              course_category: meta.courseCategory || 'basics',
              completed_at: saved?.completed_at || new Date().toISOString(),
            },
            ...storeEntries,
          ];
          notify();
        }
      } else {
        await academy.progress.uncomplete(lessonId);
        storeEntries = storeEntries.filter((r) => r.lesson_id !== lessonId);
        notify();
      }
    },
    [userId]
  );

  const reload = useCallback(() => fetchProgressFor(userId, true), [userId]);

  return { entries, progress, done, loaded, setLessonDone, reload };
}
