const fs = require('fs');
const [v, ...notes] = process.argv.slice(2);
if (!v || !/^\d+\.\d+\.\d+$/.test(v) || !notes.length) {
  console.log('Use: node tools/release.js 0.9.28 "First note" "Second note"');
  process.exit(1);
}
function edit(f, fn) {
  const raw = fs.readFileSync(f, 'utf8');
  const crlf = raw.includes('\r\n');
  const s = raw.replace(/\r\n/g, '\n');
  const out = fn(s);
  if (out == null || out === s) { console.log('Skipped ' + f); return; }
  fs.writeFileSync(f, crlf ? out.replace(/\n/g, '\r\n') : out, 'utf8');
  console.log('Patched ' + f);
}
edit('app.json', (s) => {
  if (!/"version": "\d+\.\d+\.\d+"/.test(s)) { console.log('version line not found'); return null; }
  return s.replace(/"version": "\d+\.\d+\.\d+"/, () => '"version": "' + v + '"');
});
edit('lib/changelog.ts', (s) => {
  if (s.includes("v: '" + v + "'")) return null;
  const head = 'export const CHANGELOG: { v: string; notes: string[] }[] = [\n';
  if (!s.includes(head)) { console.log('changelog header not found'); return null; }
  const q = notes.map((n) => "'" + n.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'").join(', ');
  return s.replace(head, () => head + "  { v: '" + v + "', notes: [" + q + "] },\n");
});
