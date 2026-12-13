const fs = require('fs');
const f = 'App.tsx';
const raw = fs.readFileSync(f, 'utf8');
const crlf = raw.includes('\r\n');
let s = raw.replace(/\r\n/g, '\n');
if (s.includes('LogPhoto')) { console.log('Already patched.'); process.exit(0); }
function fail(m) { console.log('STOPPED, nothing changed: ' + m); process.exit(1); }
function swap(a, b) { if (!s.includes(a)) fail('not found: ' + a.slice(0, 60)); s = s.replace(a, () => b); }
function slice(from, to, fn) {
  const i = s.indexOf(from);
  const j = i < 0 ? -1 : s.indexOf(to, i);
  if (i < 0 || j < 0) fail('section ' + from);
  s = s.slice(0, i) + fn(s.slice(i, j)) + s.slice(j);
}

swap("import { currentAgeNote } from './lib/milestones';", "import { currentAgeNote } from './lib/milestones';\nimport { LogPhoto, LogThumb } from './lib/logPhoto';");
swap('peeAmt?: string | null };', 'peeAmt?: string | null; photoPath?: string | null };');

slice('function toRow(', 'function useLogs(', (b) => b
  .replace('const n = x.notes && x.notes.trim() ? x.notes.trim() : null;', () => 'const n = x.notes && x.notes.trim() ? x.notes.trim() : null;\n  const ph = x.photoPath ?? null;')
  .replace(/notes: n(?=[,\s}])/g, 'notes: n, photo_path: ph'));

slice('function useLogs(', 'async function ensurePermission', (b) => b.replace(/notes: x\.notes \?\? null/g, 'notes: x.notes ?? null, photoPath: x.photo_path ?? null'));

slice('function EntryModal(', 'function Today(', (b) => {
  const m = b.match(/const \[note, setNote\] = useState[^;]*;/);
  if (!m) fail('note state not found');
  b = b.replace(m[0], () => m[0] + '\n  const [photo, setPhoto] = useState<string | null>(null);');
  const a1 = "setNote(draft.notes ?? '');";
  if (!b.includes(a1)) fail('note reset not found');
  b = b.replace(a1, () => a1 + ' setPhoto(draft.photoPath ?? null);');
  const a2 = 'notes: note.trim() ? note.trim() : null,';
  if (!b.includes(a2)) fail('save line not found');
  b = b.replace(a2, () => a2 + ' photoPath: photo,');
  b = b.replace('function EntryModal({ t, draft,', () => 'function EntryModal({ familyId, t, draft,');
  b = b.replace('}: { t: T; draft: Draft | null;', () => '}: { familyId: string; t: T; draft: Draft | null;');
  const L = b.split('\n');
  const k = L.findIndex((x) => x.includes('onChangeText={setNote}'));
  if (k < 0) fail('note box not found');
  let e = -1;
  for (let q = k; q < Math.min(k + 8, L.length); q++) { if (L[q].trim().endsWith('/>')) { e = q; break; } }
  if (e < 0) fail('end of note box not found');
  const ind = L[k].match(/^\s*/)[0];
  L.splice(e + 1, 0, ind + '<LogPhoto t={t} familyId={familyId} path={photo} onChange={setPhoto} />');
  return L.join('\n');
});

swap('<EntryModal t={t} draft={modal}', '<EntryModal familyId={familyId} t={t} draft={modal}');

const out = [];
let n = 0;
for (const line of s.split('\n')) {
  out.push(line);
  if (line.includes('{e.notes ? <Text') && line.trim().endsWith(': null}')) {
    const ind = line.match(/^\s*/)[0];
    out.push(ind + "{e.photoPath ? <View style={{ marginTop: 4, alignSelf: 'flex-start' }}><LogThumb path={e.photoPath} size={56} /></View> : null}");
    n++;
  }
}
if (n === 0) fail('entry rows not found');
s = out.join('\n');

fs.writeFileSync(f + '.photo.bak', raw);
fs.writeFileSync(f, crlf ? s.replace(/\n/g, '\r\n') : s, 'utf8');
console.log('Done. App.tsx patched (' + n + ' entry rows). Backup: App.tsx.photo.bak');
