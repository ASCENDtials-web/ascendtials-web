/**
 * Event calendar for /event-calendar. Mount on [data-calendar].
 * - Month view: a 7-column table (Sun–Sat) whose event chips jump to the
 *   matching event card in the list below.
 * - List view: the month's events grouped by day.
 * - Program filter, month navigation, .ics download per event.
 * - Past events (already ended, by the visitor's clock) are hidden.
 */
import {
  events, upcomingEvents, renderEventCard, PROGRAM_LABELS,
  startOf, toDate, formatTimeRange, volunteerLink,
} from './events.js';
import { escapeHtml as esc } from './include.js';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const monthFmt = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });
const dayHeadingFmt = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const sameMonth = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();

/** Each calendar day an event covers (multi-day events appear on every day). */
function eventDays(e) {
  const days = [];
  const last = toDate(e.endDate ?? e.date);
  for (let d = toDate(e.date); d <= last; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) days.push(iso(d));
  return days;
}

export function mountCalendar(root) {
  const now = new Date();
  const thisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const future = upcomingEvents(events, now);
  const lastEvent = future.at(-1);
  const lastMonth = lastEvent ? new Date(startOf(lastEvent).getFullYear(), startOf(lastEvent).getMonth(), 1) : thisMonth;
  const firstMonth = future[0] ? new Date(startOf(future[0]).getFullYear(), startOf(future[0]).getMonth(), 1) : thisMonth;

  const state = {
    view: window.matchMedia('(min-width: 48em)').matches ? 'month' : 'list',
    program: 'all',
    month: firstMonth > thisMonth ? firstMonth : thisMonth,
  };

  root.innerHTML = `
    <div class="cal-toolbar">
      <div class="cal-views" role="group" aria-label="Calendar view">
        <button type="button" class="cal-view-btn" data-view="month">Month</button>
        <button type="button" class="cal-view-btn" data-view="list">List</button>
      </div>
      <label class="cal-filter">
        <span>Program</span>
        <select data-filter>
          <option value="all">All programs</option>
          ${Object.entries(PROGRAM_LABELS).map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}
        </select>
      </label>
    </div>
    <div class="cal-month-nav">
      <button type="button" class="cal-step" data-step="-1"><span aria-hidden="true">&lsaquo;</span><span class="visually-hidden">Previous month</span></button>
      <h2 class="cal-month-title" data-title></h2>
      <button type="button" class="cal-step" data-step="1"><span aria-hidden="true">&rsaquo;</span><span class="visually-hidden">Next month</span></button>
    </div>
    <p class="visually-hidden" aria-live="polite" data-status></p>
    <div class="cal-grid-wrap" data-grid></div>
    <div class="cal-list" data-list></div>`;

  const $ = (sel) => root.querySelector(sel);
  const filter = $('[data-filter]');

  function visibleEvents() {
    return upcomingEvents(events, new Date())
      .filter((e) => state.program === 'all' || e.program === state.program)
      .filter((e) => eventDays(e).some((day) => sameMonth(toDate(day), state.month)));
  }

  function renderGrid(list) {
    const byDay = new Map();
    for (const e of list) for (const day of eventDays(e)) {
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day).push(e);
    }
    const year = state.month.getFullYear();
    const month = state.month.getMonth();
    const start = new Date(year, month, 1 - state.month.getDay());
    const todayIso = iso(new Date());
    let rows = '';
    for (let week = 0; week < 6; week++) {
      let cells = '';
      for (let i = 0; i < 7; i++) {
        const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + week * 7 + i);
        const key = iso(d);
        const inMonth = d.getMonth() === month;
        const dayEvents = inMonth ? byDay.get(key) ?? [] : [];
        const classes = [!inMonth && 'is-outside', key < todayIso && 'is-past', key === todayIso && 'is-today', dayEvents.length && 'has-events']
          .filter(Boolean).join(' ');
        const chips = dayEvents.map((e) => {
          const time = e.date === key ? formatTimeRange(e) : null;
          const postponed = e.status === 'postponed' ? ' <span class="cal-chip__flag">Postponed</span>' : '';
          return `<li><a class="cal-chip" data-program="${esc(e.program)}" href="#event-${esc(e.id)}">`
            + `${time ? `<span class="cal-chip__time">${esc(time)}</span> ` : ''}${esc(e.title)}${postponed}</a></li>`;
        }).join('');
        cells += `<td class="${classes}">${inMonth ? `<div class="cal-day">
          <span class="cal-date"><span aria-hidden="true">${d.getDate()}</span><span class="visually-hidden">${esc(dayHeadingFmt.format(d))}${key === todayIso ? ' (today)' : ''}</span></span>
          ${chips ? `<ul class="cal-chips">${chips}</ul>` : ''}</div>` : ''}</td>`;
      }
      rows += `<tr>${cells}</tr>`;
      // Stop after the week containing the month's last day.
      if (new Date(start.getFullYear(), start.getMonth(), start.getDate() + week * 7 + 7).getMonth() !== month) break;
    }
    return `<table class="cal-grid">
      <caption class="visually-hidden">${esc(monthFmt.format(state.month))}</caption>
      <thead><tr>${WEEKDAYS.map((w) => `<th scope="col"><abbr title="${w}">${w.slice(0, 3)}</abbr></th>`).join('')}</tr></thead>
      <tbody>${rows}</tbody></table>`;
  }

  function renderList(list) {
    if (!list.length) {
      const label = state.program === 'all' ? 'events' : `${PROGRAM_LABELS[state.program]} events`;
      return `<p class="events-empty">No upcoming ${esc(label)} in ${esc(monthFmt.format(state.month))}.</p>`;
    }
    const groups = new Map();
    for (const e of list) {
      if (!groups.has(e.date)) groups.set(e.date, []);
      groups.get(e.date).push(e);
    }
    return [...groups].map(([date, dayEvents]) => `
      <section class="cal-list__day" aria-labelledby="day-${date}">
        <h3 class="cal-list__heading" id="day-${date}">${esc(dayHeadingFmt.format(toDate(date)))}</h3>
        <ul class="event-list">${dayEvents.map((e) => `<li>${renderEventCard(e, { headingLevel: 4, anchor: true, ics: true })}</li>`).join('')}</ul>
      </section>`).join('');
  }

  function render() {
    const list = visibleEvents();
    root.dataset.calView = state.view;
    root.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === state.view)));
    $('[data-title]').textContent = monthFmt.format(state.month);
    $('[data-step="-1"]').disabled = state.month <= thisMonth;
    $('[data-step="1"]').disabled = state.month >= lastMonth;
    $('[data-grid]').hidden = state.view !== 'month';
    $('[data-grid]').innerHTML = state.view === 'month' ? renderGrid(list) : '';
    $('[data-list]').innerHTML = renderList(list);
    $('[data-status]').textContent = `${monthFmt.format(state.month)}: ${list.length} event${list.length === 1 ? '' : 's'} shown.`;
  }

  root.addEventListener('click', (event) => {
    const viewBtn = event.target.closest('[data-view]');
    const step = event.target.closest('[data-step]');
    const icsBtn = event.target.closest('[data-ics]');
    const chip = event.target.closest('.cal-chip');
    if (viewBtn) { state.view = viewBtn.dataset.view; render(); }
    if (step) {
      state.month = new Date(state.month.getFullYear(), state.month.getMonth() + Number(step.dataset.step), 1);
      render();
    }
    if (icsBtn) downloadIcs(events.find((e) => e.id === icsBtn.dataset.ics));
    if (chip) {
      const card = document.getElementById(chip.hash.slice(1));
      if (card) {
        event.preventDefault();
        card.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
        card.focus({ preventScroll: true });
      }
    }
  });
  filter.addEventListener('change', () => { state.program = filter.value; render(); });

  render();
}

/* ---------- .ics export ---------- */

const VTIMEZONE = [
  'BEGIN:VTIMEZONE', 'TZID:America/Los_Angeles',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:-0800', 'TZOFFSETTO:-0700', 'TZNAME:PDT',
  'DTSTART:19700308T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:-0700', 'TZOFFSETTO:-0800', 'TZNAME:PST',
  'DTSTART:19701101T020000', 'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU', 'END:STANDARD',
  'END:VTIMEZONE',
];

const icsText = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsDate = (date) => date.replaceAll('-', '');
const icsDateTime = (date, time) => `${icsDate(date)}T${time.replace(':', '')}00`;

/** Folds lines longer than 75 octets (RFC 5545 §3.1). */
function fold(line) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out = [];
  let current = '';
  for (const ch of line) {
    if (new TextEncoder().encode(current + ch).length > (out.length ? 74 : 75)) { out.push(current); current = ''; }
    current += ch;
  }
  out.push(current);
  return out.join('\r\n ');
}

export function buildIcs(e) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ASCENDtials//Event Calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  if (e.start) lines.push(...VTIMEZONE);
  lines.push('BEGIN:VEVENT', `UID:${e.id}@ascendtials.org`, `DTSTAMP:${stamp}`);

  if (e.start) {
    const endTime = e.end ?? `${String(Number(e.start.slice(0, 2)) + 1).padStart(2, '0')}${e.start.slice(2)}`; // 1 hour if no end time
    lines.push(`DTSTART;TZID=America/Los_Angeles:${icsDateTime(e.date, e.start)}`);
    lines.push(`DTEND;TZID=America/Los_Angeles:${icsDateTime(e.endDate ?? e.date, endTime)}`);
  } else {
    const last = toDate(e.endDate ?? e.date);
    lines.push(`DTSTART;VALUE=DATE:${icsDate(e.date)}`);
    lines.push(`DTEND;VALUE=DATE:${icsDate(iso(new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1)))}`);
  }

  lines.push(`SUMMARY:${icsText(e.title)}`);
  const where = [e.location, e.address].filter(Boolean).join(', ');
  if (where) lines.push(`LOCATION:${icsText(where)}`);
  const description = [e.notes, e.link && `Details: ${e.link}`, `Volunteer sign-up: ${volunteerLink}`].filter(Boolean).join('\n');
  lines.push(`DESCRIPTION:${icsText(description)}`);
  if (e.link) lines.push(`URL:${e.link}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

export function downloadIcs(e) {
  if (!e) return;
  const url = URL.createObjectURL(new Blob([buildIcs(e)], { type: 'text/calendar;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `${e.id}.ics` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
