const fs = require('fs');
const f = 'App.tsx';
const raw = fs.readFileSync(f, 'utf8');
const crlf = raw.includes('\r\n');
let s = raw.replace(/\r\n/g, '\n');
if (s.includes('ageDays <= d + 2')) { console.log('Already patched.'); process.exit(0); }
function fail(m) { console.log('STOPPED, nothing changed: ' + m); process.exit(1); }
function swap(a, b) { if (!s.includes(a)) fail('not found: ' + a); s = s.replace(a, () => b); }

swap('if (ageDays === d)', 'if (ageDays >= d && ageDays <= d + 2)');
swap("'One week old today!'", "'One week old!'");
swap('`${d} days old today!`', '`${d} days old!`');

fs.writeFileSync(f + '.age.bak', raw);
fs.writeFileSync(f, crlf ? s.replace(/\n/g, '\r\n') : s, 'utf8');
console.log('Done. Age banners now stay for 3 days. Backup: App.tsx.age.bak');
