/**
 * Course progress store. Saved in this browser only (localStorage); nothing is
 * sent to a server. If storage is unavailable (private mode, blocked
 * cookies), progress is kept in memory for the current page view.
 *
 * Shape: { [courseId]: { completed: { [lessonId]: true }, last: lessonId,
 *                        quizzes: { [quizId]: { score, total, passed } } } }
 */
const KEY = 'ascendtials:progress:v1';
let memory = {};

function readAll() {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return memory;
  }
}

function writeAll(data) {
  memory = data;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* Storage full or blocked: keep the in-memory copy. */
  }
  window.dispatchEvent(new CustomEvent('progress-change', { detail: data }));
}

const empty = () => ({ completed: {}, last: null, quizzes: {} });

export function getCourse(courseId) {
  return { ...empty(), ...readAll()[courseId] };
}

function update(courseId, fn) {
  const all = readAll();
  const course = { ...empty(), ...all[courseId] };
  fn(course);
  all[courseId] = course;
  writeAll(all);
  return course;
}

export const setComplete = (courseId, lessonId, done = true) => update(courseId, (c) => {
  if (done) c.completed[lessonId] = true;
  else delete c.completed[lessonId];
});

export const setLast = (courseId, lessonId) => update(courseId, (c) => { c.last = lessonId; });

export const saveQuiz = (courseId, quizId, result) => update(courseId, (c) => { c.quizzes[quizId] = result; });

export function resetCourse(courseId) {
  const all = readAll();
  delete all[courseId];
  writeAll(all);
}

export const completedCount = (courseId) => Object.keys(getCourse(courseId).completed).length;
