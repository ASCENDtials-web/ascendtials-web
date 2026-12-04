#!/usr/bin/env node
/**
 * Convert an LMS tracker CSV export into quiz JSON files for the course player.
 *
 *   node scripts/csv-to-quiz.js <export.csv> [outDir=src/data/quizzes]
 *
 * One row per question. Columns (header row required, order doesn't matter):
 *   quiz_id        slug used for the file name and in course JSON ({ "type": "quiz", "quiz": "<quiz_id>" })
 *   quiz_title     shown above the quiz (taken from the first row of each quiz)
 *   passing_score  percent needed to pass, 0–100 (first row of each quiz; default 70)
 *   question_id    optional; defaults to q1, q2, ...
 *   prompt         the question text
 *   option_a … option_f   answer choices; leave unused ones blank (at least 2 required)
 *   correct        letter of the right answer (a–f)
 *   explanation    optional; shown after the learner checks their answer
 *
 * Writes <outDir>/<quiz_id>.json in the shape src/js/quiz.js expects:
 *   { id, title, passingScore, questions: [{ id, prompt, options, answerIndex, explanation }] }
 * Exits with code 1 and lists every problem if any row is invalid; nothing is written then.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f'];

/** RFC 4180 CSV parser: quoted fields, escaped quotes (""), commas and newlines inside quotes. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

export function csvToQuizzes(text) {
  const [header, ...rows] = parseCsv(text);
  if (!header) throw new Error('The CSV is empty.');
  const cols = header.map((h) => h.trim().toLowerCase());
  const errors = [];
  for (const need of ['quiz_id', 'prompt', 'option_a', 'option_b', 'correct']) {
    if (!cols.includes(need)) errors.push(`Missing column "${need}".`);
  }
  if (errors.length) throw new Error(errors.join('\n'));

  const quizzes = new Map();
  rows.forEach((cells, r) => {
    const line = r + 2;
    const get = (name) => (cells[cols.indexOf(name)] ?? '').trim();
    const quizId = get('quiz_id');
    if (!/^[a-z0-9][a-z0-9-]*$/.test(quizId)) { errors.push(`Row ${line}: quiz_id "${quizId}" must be lowercase letters, numbers and hyphens.`); return; }

    if (!quizzes.has(quizId)) {
      const pass = get('passing_score');
      const passingScore = pass === '' ? 70 : Number(pass.replace('%', ''));
      if (!(passingScore >= 0 && passingScore <= 100)) errors.push(`Row ${line}: passing_score "${pass}" must be 0–100.`);
      quizzes.set(quizId, { id: quizId, title: get('quiz_title') || quizId, passingScore, questions: [] });
    }
    const quiz = quizzes.get(quizId);

    // Keep each option's letter so "correct" still points at the right one after blanks are dropped.
    const filled = LETTERS.map((l) => ({ l, text: get(`option_${l}`) })).filter((o) => o.text);
    const letter = get('correct').toLowerCase();
    const answerIndex = filled.findIndex((o) => o.l === letter);
    const prompt = get('prompt');
    if (!prompt) errors.push(`Row ${line}: prompt is empty.`);
    if (filled.length < 2) errors.push(`Row ${line}: needs at least two options.`);
    if (answerIndex === -1) errors.push(`Row ${line}: correct "${letter}" doesn't match a filled-in option.`);

    quiz.questions.push({
      id: get('question_id') || `q${quiz.questions.length + 1}`,
      prompt,
      options: filled.map((o) => o.text),
      answerIndex,
      ...(get('explanation') ? { explanation: get('explanation') } : {}),
    });
  });
  if (errors.length) throw new Error(errors.join('\n'));
  return [...quizzes.values()];
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [input, outDir = 'src/data/quizzes'] = process.argv.slice(2);
  if (!input) {
    console.error('Usage: node scripts/csv-to-quiz.js <export.csv> [outDir]');
    process.exit(1);
  }
  try {
    const quizzes = csvToQuizzes(readFileSync(input, 'utf8'));
    mkdirSync(outDir, { recursive: true });
    for (const quiz of quizzes) {
      const file = join(outDir, `${quiz.id}.json`);
      writeFileSync(file, `${JSON.stringify(quiz, null, 2)}\n`);
      console.log(`Wrote ${file} (${quiz.questions.length} questions, pass at ${quiz.passingScore}%)`);
    }
  } catch (error) {
    console.error(`Could not convert ${input}:\n${error.message}`);
    process.exit(1);
  }
}
