const fs = require('fs');
const f = 'App.tsx';
const raw = fs.readFileSync(f, 'utf8');
const crlf = raw.includes('\r\n');
let s = raw.replace(/\r\n/g, '\n');
if (s.includes('screens/ChangePassword')) { console.log('Already patched.'); process.exit(0); }
function fail(m) { console.log('STOPPED, nothing changed: ' + m); process.exit(1); }

const imp = "import BabyProfile from './screens/BabyProfile';";
if (!s.includes(imp)) fail('import line not found');
const re = /\n([ \t]*)<FamilyCard\b/;
const m = s.match(re);
if (!m) fail('FamilyCard spot in Settings not found');
const count = (s.match(/<FamilyCard\b/g) || []).length;
if (count !== 1) fail('FamilyCard appears ' + count + ' times, expected 1');

s = s.replace(imp, () => imp + "\nimport ChangePassword from './screens/ChangePassword';");
s = s.replace(re, (all, ind) => '\n' + ind + '<ChangePassword t={t} />' + '\n' + ind + '<FamilyCard');

fs.writeFileSync(f + '.pw.bak', raw);
fs.writeFileSync(f, crlf ? s.replace(/\n/g, '\r\n') : s, 'utf8');
console.log('Done. Settings now has a Change password card above the family card. Backup: App.tsx.pw.bak');
