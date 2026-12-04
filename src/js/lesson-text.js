/**
 * Parses a course's written lesson text (e.g. public/courses/operational-
 * ecosystem-foundations/lesson-text.txt) into one entry per lesson, in order.
 *
 * Lesson bodies start at the first line "Lesson 1: <title>". "MODULE n — ..."
 * lines separate modules; every following "Lesson n:" line starts a lesson.
 * The Nth lesson in the file belongs to the Nth slide of the course.
 */
import { escapeHtml as esc } from './include.js';

export function parseLessonText(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  const start = lines.findIndex((l) => /^Lesson \d+:/.test(l.trim()));
  if (start === -1) return [];
  const lessons = [];
  let current = null;
  for (const raw of lines.slice(start)) {
    const line = raw.trim();
    if (/^MODULE \d+/i.test(line)) { current = null; continue; }
    const heading = line.match(/^Lesson \d+:\s*(.+)$/);
    if (heading) { current = { title: heading[1], lines: [] }; lessons.push(current); continue; }
    if (current && line) current.lines.push(line);
  }
  return lessons;
}

/**
 * Lines become paragraphs. After a line ending in ":", following short lines
 * without end punctuation are treated as list items (the source file lost its
 * bullet markers). No words are changed.
 */
export function lessonToHtml(lines) {
  const isItem = (l) => l.length <= 80 && !/[.!?:]$/.test(l);
  let html = '';
  let list = null;
  const flush = () => {
    if (list) html += `<ul>${list.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
    list = null;
  };
  lines.forEach((line, i) => {
    if (isItem(line) && (list || /:$/.test(lines[i - 1] ?? ''))) {
      (list ??= []).push(line);
      return;
    }
    flush();
    html += `<p>${esc(line)}</p>`;
  });
  flush();
  return html;
}
