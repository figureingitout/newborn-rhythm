const fs = require('fs');
const f = 'App.tsx';
const raw = fs.readFileSync(f, 'utf8');
const crlf = raw.includes('\r\n');
let s = raw.replace(/\r\n/g, '\n');
if (s.includes('photo-clean')) { console.log('Already patched.'); process.exit(0); }
function fail(m) { console.log('STOPPED, nothing changed: ' + m); process.exit(1); }

const re = /(\n)([ \t]*)onSave\(\{\n([ \t]*)\.\.\.draft, kind, at: at\.toISOString\(\)/;
const m = s.match(re);
if (!m) fail('save call in the entry sheet not found');
const line = m[2] + "if (draft.photoPath && draft.photoPath !== photo) supabase.storage.from('baby-photos').remove([draft.photoPath]).catch(() => {}); // photo-clean";
s = s.replace(re, (all, nl, ind, ind2) => nl + line + '\n' + ind + 'onSave({\n' + ind2 + '...draft, kind, at: at.toISOString()');

fs.writeFileSync(f + '.clean.bak', raw);
fs.writeFileSync(f, crlf ? s.replace(/\n/g, '\r\n') : s, 'utf8');
console.log('Done. Replaced or removed log photos are now deleted from storage when you save. Backup: App.tsx.clean.bak');
