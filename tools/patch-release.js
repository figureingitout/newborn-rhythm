const fs = require('fs');
function edit(f, fn) {
  const raw = fs.readFileSync(f, 'utf8');
  const crlf = raw.includes('\r\n');
  const s = raw.replace(/\r\n/g, '\n');
  const out = fn(s);
  if (out == null || out === s) { console.log('Skipped ' + f); return; }
  fs.writeFileSync(f + '.bak', raw);
  fs.writeFileSync(f, crlf ? out.replace(/\n/g, '\r\n') : out, 'utf8');
  console.log('Patched ' + f);
}

edit('app.json', (s) => {
  if (s.includes('"version": "0.9.27"')) return null;
  if (!s.includes('"version": "0.9.26"')) { console.log('version line not found'); return null; }
  return s.replace('"version": "0.9.26"', '"version": "0.9.27"');
});

edit('lib/changelog.ts', (s) => {
  if (s.includes("v: '0.9.27'")) return null;
  const head = 'export const CHANGELOG: { v: string; notes: string[] }[] = [\n';
  if (!s.includes(head)) { console.log('changelog header not found'); return null; }
  const entry = "  { v: '0.9.27', notes: ['Reports: the bottle total shows the average per day in Week and Month, and in the shared summary.', 'Doctor visits: tap a saved visit to edit its weight, length and head size.', 'Milestone banners can be dismissed, show a short what-to-expect note, and keep going past 100 feeds.', 'The Community name setting is hidden for now.'] },\n";
  return s.replace(head, () => head + entry);
});

edit('App.tsx', (s) => {
  if (s.includes('community-hidden')) return null;
  const L = s.split('\n');
  let i = -1;
  let j = -1;
  for (let a = 0; a < L.length && i < 0; a++) {
    if (L[a].includes('Community name') && L[a].trim().startsWith('<')) {
      for (let b = a + 1; b < Math.min(a + 80, L.length); b++) {
        if (L[b].includes('Feeding reminder') && L[b].trim().startsWith('<')) { i = a; j = b; break; }
      }
    }
  }
  if (i < 0) { console.log('Community block not found'); return null; }
  L.splice(j, 0, '        </View>)}');
  L.splice(i, 0, '        {/* community-hidden */}', '        {false && (<View>');
  return L.join('\n');
});
