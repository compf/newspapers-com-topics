// Picks random topics and random date windows, and builds newspapers.com search URLs.
// No page code in here, so it also runs under Node.
(function (root) {
  "use strict";

  const DAY = 86400000;
  const FIRST_YEAR = 1750;
  const MIN_DAYS = 62; // two calendar months are never longer than this

  // Few early papers survive, so a two-month window in 1760 would mostly come back empty.
  // Windows get at least this long where the topic and the chosen maximum allow it.
  const ERA_MIN_DAYS = [
    { before: 1800, days: 365 },
    { before: 1850, days: 183 },
  ];

  const utc = (y, m, d) => Date.UTC(y, m, d);
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const yearOf = (t) => new Date(t).getUTCFullYear();

  // "1912", "1912-04" or "1912-04-15". A bare year or month means all of it.
  function parseDate(value, isEnd) {
    const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(value).trim());
    if (!m) return NaN;
    const y = +m[1];
    if (m[2] === undefined) return isEnd ? utc(y, 11, 31) : utc(y, 0, 1);
    const mo = +m[2] - 1;
    if (mo < 0 || mo > 11) return NaN;
    if (m[3] === undefined) return isEnd ? utc(y, mo + 1, 0) : utc(y, mo, 1);
    const t = utc(y, mo, +m[3]);
    return new Date(t).getUTCMonth() === mo ? t : NaN;
  }

  // Turns the JSON entries into topics with real dates, and reports entries that can't be used.
  function readTopics(list, today) {
    const topics = [];
    const problems = [];
    list.forEach((raw, i) => {
      const bad = (why) =>
        problems.push(`Topic ${i + 1} (${(raw && raw.term) || "no term"}): ${why}`);
      if (!raw || typeof raw.term !== "string" || !raw.term.trim()) return bad('needs a "term"');
      const open = raw.end === undefined || raw.end === null || raw.end === "";
      const start = parseDate(raw.start, false);
      const end = open ? today : Math.min(parseDate(raw.end, true), today);
      if (isNaN(start)) return bad('"start" must look like 1912, 1912-04 or 1912-04-15');
      if (isNaN(end)) return bad('"end" must look like 1912, 1912-04 or 1912-04-15');
      if (end < start) return bad("ends before it starts");
      topics.push({
        term: raw.term.trim(),
        start,
        end,
        open,
        category: raw.category || "other",
        region: raw.region || "WORLD",
      });
    });
    return { topics, problems };
  }

  const between = (lo, hi, rnd) => lo + Math.floor(rnd() * ((hi - lo) / DAY + 1)) * DAY;

  // A random window inside the topic's range (and the chosen period) that contains `anchor`.
  function pickWindow(topic, opts, anchor, rnd) {
    let lo = Math.max(topic.start, opts.from);
    let hi = Math.min(topic.end, opts.to);
    const minSpan = (MIN_DAYS - 1) * DAY;

    if (hi - lo < minSpan) {
      // Shorter than two months: widen, but never past today.
      hi = Math.min(lo + minSpan, opts.today);
      return { start: hi - minSpan, end: hi };
    }

    const era = ERA_MIN_DAYS.find((e) => yearOf(anchor) < e.before);
    const maxDays = Math.max(MIN_DAYS, opts.maxDays);
    const minDays = Math.min(maxDays, era ? era.days : MIN_DAYS);
    // Log scale, so short windows come up as often as long ones.
    const days = Math.round(minDays * Math.pow(maxDays / minDays, rnd()));
    const span = Math.min((days - 1) * DAY, hi - lo);

    const start = between(Math.max(lo, anchor - span), Math.min(anchor, hi - span), rnd);
    return { start, end: start + span };
  }

  // Picks a random day first and then a topic that was current on it, so every decade gets its
  // share however many topics it has. Short-lived topics get extra weight, otherwise the
  // evergreen ones would crowd them out.
  function pickOne(pool, opts, rnd) {
    let anchor = between(opts.from, opts.to, rnd);
    let current = pool.filter((t) => t.start <= anchor && t.end >= anchor);
    if (!current.length) current = pool;

    const weights = current.map((t) => 1 / ((t.end - t.start) / DAY / 365 + 1));
    let r = rnd() * weights.reduce((a, b) => a + b, 0);
    let i = 0;
    while (i < current.length - 1 && (r -= weights[i]) > 0) i++;
    const topic = current[i];

    if (topic.start > anchor || topic.end < anchor) anchor = randomDay(topic, opts, rnd);
    return makeResult(topic, opts, anchor, rnd);
  }

  const randomDay = (topic, opts, rnd) =>
    between(Math.max(topic.start, opts.from), Math.min(topic.end, opts.to), rnd);

  function makeResult(topic, opts, anchor, rnd) {
    const w = pickWindow(topic, opts, anchor, rnd);
    return { topic, start: w.start, end: w.end, url: searchUrl(topic.term, w.start, w.end) };
  }

  function redate(topic, opts, rnd = Math.random) {
    return makeResult(topic, opts, randomDay(topic, opts, rnd), rnd);
  }

  function eligible(topics, opts) {
    const text = (opts.text || "").trim().toLowerCase();
    return topics.filter(
      (t) =>
        t.start <= opts.to &&
        t.end >= opts.from &&
        (!opts.categories || opts.categories.has(t.category)) &&
        (!opts.region || t.region === opts.region) &&
        (!text || t.term.toLowerCase().includes(text))
    );
  }

  function generate(topics, opts, rnd = Math.random) {
    let pool = eligible(topics, opts);
    const out = [];
    while (out.length < opts.count && pool.length) {
      const pick = pickOne(pool, opts, rnd);
      out.push(pick);
      // A term can be listed twice with different years; show it once per list.
      const term = pick.topic.term.toLowerCase();
      pool = pool.filter((t) => t.term.toLowerCase() !== term);
    }
    return out.sort((a, b) => a.start - b.start);
  }

  function searchUrl(term, start, end) {
    const q = new URLSearchParams({
      "date-end": iso(end),
      "date-start": iso(start),
      keyword: `"${term}"`,
    });
    return "https://www.newspapers.com/search/results/?" + q;
  }

  const api = { DAY, FIRST_YEAR, MIN_DAYS, readTopics, eligible, generate, redate, searchUrl, parseDate, yearOf, iso };
  if (typeof module !== "undefined") module.exports = api;
  else root.Generator = api;
})(this);
