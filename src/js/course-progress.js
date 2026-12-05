/**
 * Course progress, saved in this browser only (localStorage), one key per course:
 *
 *   ascendtials:course:<id> = {
 *     lessons:   { "<lesson or module id>": "<ISO date>" },   // marked complete
 *     quizzes:   { "<quiz id>": { best: 0–100, passed: true|false } },
 *     assignment: "<completion assignment text>",
 *     completedAt: "<ISO date>" | null
 *   }
 *
 * Every storage call is wrapped in try/catch: if storage is blocked (some
 * private-browsing modes) progress lasts until the page is closed.
 */
const PREFIX = 'ascendtials:course:';
const memory = new Map();

const empty = () => ({ lessons: {}, quizzes: {}, assignment: '', completedAt: null });

export const storageKey = (courseId) => `${PREFIX}${courseId}`;

export function loadProgress(courseId) {
  const key = storageKey(courseId);
  let raw = memory.get(key) ?? null;
  try {
    raw = localStorage.getItem(key) ?? raw;
  } catch { /* storage blocked: use the in-memory copy */ }
  if (!raw) return empty();
  try {
    const data = JSON.parse(raw);
    return {
      ...empty(),
      ...data,
      lessons: { ...data.lessons },
      quizzes: { ...data.quizzes },
    };
  } catch {
    return empty();
  }
}

export function saveProgress(courseId, progress) {
  const key = storageKey(courseId);
  const raw = JSON.stringify(progress);
  memory.set(key, raw);
  try {
    localStorage.setItem(key, raw);
  } catch { /* storage blocked or full: kept in memory for this page */ }
}

export function resetProgress(courseId) {
  const key = storageKey(courseId);
  memory.delete(key);
  try {
    localStorage.removeItem(key);
  } catch { /* nothing to remove */ }
}

/** Steps done: lessons marked complete plus quizzes passed. */
export const stepsDone = (progress) => Object.keys(progress.lessons).length
  + Object.values(progress.quizzes).filter((q) => q?.passed).length;
