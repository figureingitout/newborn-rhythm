const keys=['morning','afternoon','evening','overnight'];
const DAY=['morning','afternoon','evening'];
const valid=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0.5&&n<=12;
function period(d){if(!Number.isFinite(+d))throw Error('Invalid date');const h=d.getHours();return h>=5&&h<12?'morning':h>=12&&h<17?'afternoon':h>=17&&h<21?'evening':'overnight';}
function normalize(c={}){const hours=valid(c.hours)?c.hours:3,initialized=c.timeOfDayInitialized===true;return {...c,hours,smart:initialized&&c.smart===true,timeOfDayInitialized:initialized,blocks:Object.fromEntries(keys.map(k=>[k,initialized&&valid(c.blocks?.[k])?c.blocks[k]:hours]))};}
function enable(c){return {...normalize(c),smart:true,timeOfDayInitialized:true};}
function hoursFor(c,d){const n=normalize(c);return n.smart?n.blocks[period(d)]:n.hours;}
function apply(c,proposals,selected){if(!selected.length)throw Error('Choose a period');const n=enable(c),blocks={...n.blocks};for(const k of selected){const p=proposals[k];if(!keys.includes(k)||!p||!Number.isInteger(p.samples)||p.samples<5||!valid(p.hours))throw Error('Insufficient or invalid pattern');blocks[k]=quarter(p.hours);}return {...n,blocks};}

const quarter = (h) => Math.round(h * 4) / 4;
const median = (a) => { const b = [...a].sort((x, y) => x - y), m = Math.floor(b.length / 2); return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
// 4.25 -> "4h 15m"
function fmtHours(h) { const m = Math.round(h * 60), hh = Math.floor(m / 60), mm = m % 60; return !hh ? `${mm}m` : mm ? `${hh}h ${mm}m` : `${hh}h`; }
// One tap of + or -: the next quarter hour, staying inside the allowed range.
function step(h, dir) { return Math.min(12, Math.max(0.5, dir > 0 ? Math.floor(h * 4 + 1) / 4 : Math.ceil(h * 4 - 1) / 4)); }

// What the logs show. Starts under 30 minutes from the last kept one are the same feed (switching sides, topping up).
// Gaps over 8 hours are left out, because a feed was probably not logged. A part of the day needs 5 gaps to count.
function learn(times) {
  const starts = [];
  for (const n of times.map((x) => +new Date(x)).filter(Number.isFinite).sort((a, b) => a - b)) if (!starts.length || n - starts[starts.length - 1] >= 1800000) starts.push(n);
  const gaps = Object.fromEntries(keys.map((k) => [k, []]));
  for (let i = 1; i < starts.length; i++) { const h = (starts[i] - starts[i - 1]) / 3600000; if (h <= 8) gaps[period(new Date(starts[i - 1]))].push(h); }
  return { starts, usual: Object.fromEntries(keys.map((k) => [k, gaps[k].length >= 5 ? { hours: median(gaps[k]), samples: gaps[k].length } : null])) };
}

// One plain sentence, or null while there is not enough to go on.
function summary(usual, name) {
  const day = DAY.filter((k) => usual[k]).map((k) => usual[k].hours);
  const night = usual.overnight ? quarter(usual.overnight.hours) : null;
  if (!day.length) return night == null ? null : `${name} usually eats every ${fmtHours(night)} overnight`;
  const lo = quarter(Math.min(...day)), hi = quarter(Math.max(...day));
  const one = hi - lo < 0.5 ? quarter(day.reduce((a, b) => a + b, 0) / day.length) : null;
  if (night != null && one === night) return `${name} usually eats every ${fmtHours(one)}, day and night`;
  return `${name} usually eats every ${one != null ? fmtHours(one) : `${fmtHours(lo)} to ${fmtHours(hi)}`} by day${night != null ? ` and ${fmtHours(night)} overnight` : ''}`;
}

// Parts of the day where the reminder is half an hour or more away from what usually happens.
// `kept` remembers "Keep" answers, so the same idea is not offered again until the pattern or the reminder moves.
function suggest(usual, c, kept = {}) {
  const n = normalize(c);
  return keys.filter((k) => usual[k]).map((k) => ({ key: k, from: n.smart ? n.blocks[k] : n.hours, to: quarter(usual[k].hours) }))
    .filter((s) => Math.abs(s.to - s.from) >= 0.5)
    .filter((s) => { const p = kept && kept[s.key]; return !(p && p.from === s.from && Math.abs(p.to - s.to) < 0.5); });
}

// The next feeds if each one starts on time. A late feed is marked due, and the rest count from now.
function nextFeeds(c, last, count = 5, now = Date.now()) {
  let at = +new Date(last ?? NaN);
  if (!Number.isFinite(at) || now - at > 12 * 3600000) return [];
  const out = [];
  for (let i = 0; i < count; i++) {
    at += hoursFor(c, new Date(at)) * 3600000;
    const due = at < now;
    out.push({ at, due, night: period(new Date(at)) === 'overnight' });
    if (due) at = now;
  }
  return out;
}

// Rows for the dots, oldest first. Each row runs noon to noon so a night stays in one piece. x goes from 0 to 1.
function week(starts, now = new Date(), rows = 7) {
  const d = new Date(+now), back = d.getHours() < 12 ? 1 : 0;
  return Array.from({ length: rows }, (_, i) => {
    const o = back + rows - 1 - i;
    const from = +new Date(d.getFullYear(), d.getMonth(), d.getDate() - o, 12), to = +new Date(d.getFullYear(), d.getMonth(), d.getDate() - o + 1, 12);
    return { from, dots: starts.filter((s) => s >= from && s < to).map((s) => (s - from) / (to - from)) };
  });
}

module.exports={keys,valid,period,normalize,enable,hoursFor,apply,quarter,fmtHours,step,learn,summary,suggest,nextFeeds,week};
