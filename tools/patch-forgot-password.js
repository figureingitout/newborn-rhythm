const fs = require('fs');
const f = 'App.tsx';
const raw = fs.readFileSync(f, 'utf8');
const crlf = raw.includes('\r\n');
let s = raw.replace(/\r\n/g, '\n');
if (s.includes('screens/AuthWithReset')) { console.log('Already patched.'); process.exit(0); }
function fail(m) { console.log('STOPPED, nothing changed: ' + m); process.exit(1); }

const imp = "import BabyProfile from './screens/BabyProfile';";
const a = 'if (!session) return <Auth t={t} />;';
if (!s.includes(imp)) fail('import line not found');
if (!s.includes(a)) fail('login screen line not found');

s = s.replace(imp, () => imp + "\nimport AuthWithReset from './screens/AuthWithReset';");
s = s.replace(a, () => 'if (!session) return <AuthWithReset t={t}><Auth t={t} /></AuthWithReset>;');

fs.writeFileSync(f + '.fp.bak', raw);
fs.writeFileSync(f, crlf ? s.replace(/\n/g, '\r\n') : s, 'utf8');
console.log('Done. The login screen now has a Forgot password? link. Backup: App.tsx.fp.bak');
