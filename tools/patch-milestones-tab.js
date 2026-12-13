const fs = require('fs');
const f = 'App.tsx';
const raw = fs.readFileSync(f, 'utf8');
const crlf = raw.includes('\r\n');
let s = raw.replace(/\r\n/g, '\n');
if (s.includes('screens/Milestones')) { console.log('Already patched.'); process.exit(0); }
function fail(m) { console.log('STOPPED, nothing changed: ' + m); process.exit(1); }

const a1 = "import BabyProfile from './screens/BabyProfile';";
const a2 = "{ k: 'Reports', on: 'bar-chart', off: 'bar-chart-outline' },";
const a3 = "{tab === 'Reports' && <ReportsTab t={t} familyId={familyId} />}";
const a4 = "const TAB_C: Record<string, string> = { ";
for (const [n, a] of [['import line', a1], ['tab list', a2], ['reports render', a3], ['tab colors', a4]]) { if (!s.includes(a)) fail(n + ' not found'); }

s = s.replace(a1, () => a1 + "\nimport Milestones from './screens/Milestones';");
s = s.replace(a2, () => a2 + "\n  { k: 'Milestones', on: 'trophy', off: 'trophy-outline' },");
s = s.replace(a3, () => a3 + "\n        {tab === 'Milestones' && <Milestones t={t} familyId={familyId} baby={baby} />}");
s = s.replace(a4, () => a4 + "Milestones: '#E5B54B', ");

fs.writeFileSync(f + '.ms.bak', raw);
fs.writeFileSync(f, crlf ? s.replace(/\n/g, '\r\n') : s, 'utf8');
console.log('Done. A Milestones tab now sits between Reports and Settings. Backup: App.tsx.ms.bak');
