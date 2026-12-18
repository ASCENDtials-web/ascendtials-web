/**
 * ASCENDtials course completions → Course Tracker spreadsheet.
 *
 * A Google Apps Script web app. The website's "Report completion" button POSTs
 * one completion as JSON; this appends one row to the "Web Completions" tab of
 * the Course Tracker. It never reads or writes any other tab.
 *
 * Setup (see apps-script/README.md):
 *   Project Settings → Script Properties → SPREADSHEET_ID = the Course Tracker's ID
 *   Deploy → Web app → Execute as: Me, Who has access: Anyone
 *
 * Responses are JSON: {"ok":true} or {"ok":false,"error":"…"}.
 */

var SHEET_NAME = 'Web Completions';
var HEADERS = [
  'Submitted at', 'Name', 'Email', 'Course ID', 'Course title', 'Completed at',
  'Overall score', 'Passed', 'Per-quiz scores', 'Completion assignment response', 'Page URL',
];

var MAX_BODY = 20000;              // characters in the whole request
var RATE_LIMIT = 5;                // submissions…
var RATE_WINDOW_SECONDS = 60 * 60; // …per email address per hour

var LIMITS = {
  name: 100,
  email: 254,
  courseId: 80,
  courseTitle: 200,
  completedAt: 40,
  quizLabel: 60,
  quizzes: 30,
  assignment: 5000,
  pageUrl: 500,
};

var SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Visiting the web app URL in a browser shows this: a quick "is it deployed?" check. */
function doGet() {
  return json_({ ok: true, service: 'ascendtials-course-completions' });
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents;
    if (!raw) return fail_('Empty request.');
    if (raw.length > MAX_BODY) return fail_('Request is too large.');

    var data;
    try {
      data = JSON.parse(raw);
    } catch (err) {
      return fail_('Request is not valid JSON.');
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return fail_('Request is not valid JSON.');

    // Honeypot: a hidden field people never see. Bots that fill it get a
    // normal-looking answer and nothing is saved.
    if (data.website) return json_({ ok: true });

    var row = validate_(data);
    if (typeof row === 'string') return fail_(row);

    if (!allowRate_(row.email)) return fail_('Too many reports from this email address. Please try again in an hour.');

    var lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) return fail_('The tracker is busy. Please try again.');
    try {
      var sheet = completionsSheet_();
      sheet.appendRow([
        new Date(),
        row.name,
        row.email,
        row.courseId,
        row.courseTitle,
        new Date(row.completedAt),
        row.overallScore == null ? '' : row.overallScore,
        row.passed ? 'yes' : 'no',
        row.quizScores,
        row.assignment,
        row.pageUrl,
      ].map(cell_));
    } finally {
      lock.releaseLock();
    }
    return json_({ ok: true });
  } catch (err) {
    console.error(err);
    return fail_('Could not save the report.');
  }
}

/** Returns a clean row object, or an error message string. */
function validate_(d) {
  var name = text_(d.name);
  var email = text_(d.email).toLowerCase();
  var courseId = text_(d.courseId);
  var courseTitle = text_(d.courseTitle);
  var completedAt = text_(d.completedAt);
  var assignment = text_(d.assignment);
  var pageUrl = text_(d.pageUrl);

  if (!name) return 'Name is required.';
  if (name.length > LIMITS.name) return 'Name is too long.';
  if (!email) return 'Email is required.';
  if (email.length > LIMITS.email || !EMAIL.test(email)) return 'Email does not look valid.';
  if (!courseId) return 'Course ID is required.';
  if (courseId.length > LIMITS.courseId || !SLUG.test(courseId)) return 'Course ID is not valid.';
  if (!courseTitle) return 'Course title is required.';
  if (courseTitle.length > LIMITS.courseTitle) return 'Course title is too long.';
  if (!completedAt) return 'Completion date is required.';
  if (completedAt.length > LIMITS.completedAt || isNaN(Date.parse(completedAt))) return 'Completion date is not valid.';
  if (assignment.length > LIMITS.assignment) return 'Completion assignment response is too long.';
  if (pageUrl.length > LIMITS.pageUrl || (pageUrl && !/^https?:\/\//.test(pageUrl))) return 'Page URL is not valid.';

  var overallScore = null;
  if (d.overallScore != null && d.overallScore !== '') {
    overallScore = Number(d.overallScore);
    if (!isScore_(overallScore)) return 'Overall score is not valid.';
  }
  if (typeof d.passed !== 'boolean') return 'Passed must be true or false.';

  var quizzes = d.quizzes == null ? [] : d.quizzes;
  if (!Array.isArray(quizzes) || quizzes.length > LIMITS.quizzes) return 'Quiz scores are not valid.';
  var parts = [];
  for (var i = 0; i < quizzes.length; i++) {
    var q = quizzes[i] || {};
    var label = text_(q.label);
    if (!label || label.length > LIMITS.quizLabel) return 'Quiz scores are not valid.';
    if (q.best == null) {
      parts.push(label + ': not taken');
    } else if (isScore_(Number(q.best))) {
      parts.push(label + ': ' + Number(q.best) + '%');
    } else {
      return 'Quiz scores are not valid.';
    }
  }

  return {
    name: name,
    email: email,
    courseId: courseId,
    courseTitle: courseTitle,
    completedAt: completedAt,
    overallScore: overallScore,
    passed: d.passed,
    quizScores: parts.join('; '),
    assignment: assignment,
    pageUrl: pageUrl,
  };
}

/** At most RATE_LIMIT reports per email address per RATE_WINDOW_SECONDS. */
function allowRate_(email) {
  var cache = CacheService.getScriptCache();
  var key = 'rate:' + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, email));
  var now = Date.now();
  var entry = null;
  try {
    entry = JSON.parse(cache.get(key) || 'null');
  } catch (err) {
    entry = null;
  }
  if (!entry || now - entry.start >= RATE_WINDOW_SECONDS * 1000) entry = { start: now, count: 0 };
  if (entry.count >= RATE_LIMIT) return false;
  entry.count += 1;
  var remaining = Math.max(1, Math.ceil((entry.start + RATE_WINDOW_SECONDS * 1000 - now) / 1000));
  cache.put(key, JSON.stringify(entry), remaining);
  return true;
}

/** The "Web Completions" tab, created with a header row if it doesn't exist yet. */
function completionsSheet_() {
  var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('Script Property SPREADSHEET_ID is not set.');
  var book = SpreadsheetApp.openById(id);
  var sheet = book.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = book.insertSheet(SHEET_NAME);
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function text_(v) {
  return v == null ? '' : String(v).trim();
}

function isScore_(n) {
  return typeof n === 'number' && isFinite(n) && n >= 0 && n <= 100;
}

/** Stops typed text from being read as a spreadsheet formula (=, +, -, @). */
function cell_(v) {
  return typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function fail_(message) {
  return json_({ ok: false, error: message });
}
