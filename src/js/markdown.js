/**
 * Small, safe markdown renderer for course text (lesson bodies, module and
 * course overviews). Pure function with no DOM access: it runs in the browser
 * and at build time. Every character of the source is HTML-escaped before any
 * markup is added, so course text can never inject HTML.
 *
 * The text was extracted from PDFs, so:
 * - A single line break inside a paragraph is just wrapping: lines are joined with a space.
 * - A blank line starts a new paragraph.
 * - "- " starts a bullet; "1. " or "1) " starts a numbered item. A following
 *   line that starts in lower case continues the item (wrapped text).
 * - A line ending in ":" ("Learning Objectives:") is a small subheading.
 * - A paragraph that is one short line with no closing punctuation
 *   ("What You'll Learn") is a heading. So is a line starting with "#".
 * - **bold** is supported. A line ending in two spaces or "\" keeps its line break.
 */
import { escapeHtml } from './include.js';

const BULLET = /^\s*[-•]\s+(.*)$/;
const NUMBERED = /^\s*(\d{1,3})[.)]\s+(.*)$/;
const HASH_HEADING = /^\s*#{1,6}\s+(.*)$/;
const HARD_BREAK = /( {2,}|\\)$/;
const SHORT_HEADING_MAX = 70;

/** Escapes a run of text, then adds <strong> for **bold**. */
function inline(text) {
  return escapeHtml(text).replace(/\*\*(?=\S)(.+?)\*\*/g, '<strong>$1</strong>');
}

/** Joins wrapped lines with a space, keeping explicit hard breaks as <br>. */
function joinLines(lines) {
  return lines
    .map((line, i) => {
      const last = i === lines.length - 1;
      const hard = !last && HARD_BREAK.test(line);
      const text = inline(line.replace(HARD_BREAK, '').trim());
      return hard ? `${text}<br>` : text;
    })
    .reduce((out, part) => (out === '' ? part : out.endsWith('<br>') ? out + part : `${out} ${part}`), '');
}

const isShortHeading = (text) => text.length <= SHORT_HEADING_MAX
  && !/[.!?,;:"”)]$/.test(text)
  && /^[A-Z0-9“"‘']/.test(text);

/**
 * @param {string} source  markdown text
 * @param {{ headingLevel?: number }} [options]  heading level for heading lines (default 3)
 * @returns {string} HTML
 */
export function renderMarkdown(source, { headingLevel = 3 } = {}) {
  if (typeof source !== 'string' || !source.trim()) return '';
  const h = Math.min(Math.max(headingLevel, 2), 6);
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const out = [];

  let para = [];
  let list = null; // { tag, start, items: string[][] }

  const flushPara = () => {
    if (!para.length) return;
    const text = para.map((l) => l.trim()).join(' ');
    if (para.length === 1 && isShortHeading(text)) {
      out.push(`<h${h} class="md-heading">${inline(text)}</h${h}>`);
    } else {
      out.push(`<p>${joinLines(para)}</p>`);
    }
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    const start = list.tag === 'ol' && list.start !== 1 ? ` start="${list.start}"` : '';
    const items = list.items.map((item) => `<li>${joinLines(item)}</li>`).join('');
    out.push(`<${list.tag}${start}>${items}</${list.tag}>`);
    list = null;
  };
  const addItem = (tag, text, start = 1) => {
    flushPara();
    if (list && list.tag !== tag) flushList();
    if (!list) list = { tag, start, items: [] };
    list.items.push([text]);
  };

  for (const raw of lines) {
    const line = raw;
    if (!line.trim()) { flushPara(); flushList(); continue; }

    let m;
    if ((m = line.match(BULLET))) { addItem('ul', m[1]); continue; }
    if ((m = line.match(NUMBERED))) { addItem('ol', m[2], Number(m[1])); continue; }

    // Wrapped continuation of the previous list item.
    if (list && /^\s*[a-z(]/.test(line)) { list.items.at(-1).push(line.trim()); continue; }
    flushList();

    if ((m = line.match(HASH_HEADING))) {
      flushPara();
      out.push(`<h${h} class="md-heading">${inline(m[1].trim())}</h${h}>`);
      continue;
    }

    // "Learning Objectives:" style label: a line ending in ":" that starts a block.
    if (/:$/.test(line.trim()) && !para.length) {
      out.push(`<p class="md-label">${inline(line.trim())}</p>`);
      continue;
    }
    para.push(line);
  }
  flushPara();
  flushList();
  return out.join('\n');
}

/** Plain text of a markdown string, for search and meta descriptions. */
export function markdownToText(source) {
  return String(source ?? '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/^\s*(#{1,6}|[-•]|\d{1,3}[.)])\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}
