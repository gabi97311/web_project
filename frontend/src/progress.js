// У academy-service пока нет записи на курс и прогресса, поэтому
// отметки «пройдено» хранятся в localStorage для каждого пользователя.
const key = (userId) => `academy:progress:${userId}`;

function read(userId) {
  try {
    return JSON.parse(localStorage.getItem(key(userId))) || {};
  } catch {
    return {};
  }
}

export function getDone(userId) {
  return new Set(Object.keys(read(userId)));
}

export function setLessonDone(userId, lessonId, done) {
  const data = read(userId);
  if (done) data[lessonId] = Date.now();
  else delete data[lessonId];
  try {
    localStorage.setItem(key(userId), JSON.stringify(data));
  } catch {
    /* хранилище недоступно — прогресс просто не сохранится */
  }
}

// { [lessonId]: timestamp } — для уровня, XP и календаря активности.
export function getProgress(userId) {
  return read(userId);
}
