// Quick amounts for the bottle and pump forms that grow with the baby.
// Looks at the last few logged amounts (newest first) and centres the five
// quick buttons on what baby usually takes, so 30 ml buttons give way to
// 90-210 ml ones as feeds get bigger. With nothing logged yet it falls back
// to the old fixed buttons (30-150 ml, or 1-5 oz).
const ML = 29.5735;
const DAY = 86400000;
const STEP = { ml: 30, oz: 1 };
const ROUND = { ml: 5, oz: 0.5 };
const DEFAULT_CENTER = { ml: 90, oz: 3 };

const inUnit = (oz, unit) => (unit === 'ml' ? oz * ML : oz);
const roundTo = (v, step) => Math.round(Math.round(v / step) * step * 100) / 100;

// entries: newest first, each { kind, at, oz }. now: ms timestamp.
function recentAmounts(entries, kind, now = Date.now(), { days = 7, max = 10 } = {}) {
  const out = [];
  for (const e of entries || []) {
    if (!e || e.kind !== kind || !(e.oz > 0)) continue;
    const t = +new Date(e.at);
    if (!Number.isFinite(t) || t > now + 60000) continue;
    if (now - t > days * DAY) break;
    out.push(e.oz);
    if (out.length >= max) break;
  }
  return out;
}

function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Returns { last, usual, quick } in the given unit. last and usual are null
// when nothing was logged in the last week.
function suggest(entries, kind, unit, now = Date.now()) {
  const u = unit === 'oz' ? 'oz' : 'ml';
  const recent = recentAmounts(entries, kind, now);
  const last = recent.length ? roundTo(inUnit(recent[0], u), ROUND[u]) : null;
  const usual = recent.length ? roundTo(inUnit(median(recent), u), ROUND[u]) : null;
  const step = STEP[u];
  // Centre on the usual amount, snapped to the button grid, and never let the
  // smallest button drop below one step.
  const center = Math.max(3 * step, usual == null ? DEFAULT_CENTER[u] : Math.round(usual / step) * step);
  const quick = [-2, -1, 0, 1, 2].map((k) => center + k * step);
  return { last, usual, quick };
}

module.exports = { ML, recentAmounts, suggest };
