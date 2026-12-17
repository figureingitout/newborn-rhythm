const fs = require('fs');
const f = 'App.tsx';
let s = fs.readFileSync(f, 'utf8');
const crlf = s.includes('\r\n');
s = s.replace(/\r\n/g, '\n');
if (s.includes('currentAgeNote')) { console.log('Already patched. Nothing to do.'); process.exit(0); }
fs.writeFileSync('App.tsx.bak', fs.readFileSync(f));
function fail(m) { console.log('STOPPED, nothing changed: ' + m); process.exit(1); }

const imp = "import BabyProfile from './screens/BabyProfile';";
if (!s.includes(imp)) fail('import line not found');
s = s.replace(imp, () => imp + "\nimport { currentAgeNote } from './lib/milestones';");

const st = 'const [party, setParty] = useState(false);';
if (!s.includes(st)) fail('party state not found');
s = s.replace(st, () => st + "\n  const [gone, setGone] = useState<string[]>([]);\n  useEffect(() => { AsyncStorage.getItem('gone_ms').then((v) => { if (v) setGone(JSON.parse(v)); }).catch(() => {}); }, []);\n  const dismiss = (k: string) => { const n = [...gone, k]; setGone(n); AsyncStorage.setItem('gone_ms', JSON.stringify(n)).catch(() => {}); };");

const re1 = /const reached = \[[^\]]*\]/;
if (!re1.test(s)) fail('reached list not found');
s = s.replace(re1, () => 'const reached = [100, 150, 250, 400, 500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000]');

const re2 = /\{marks\.map\(\(m\) => \(\n[\s\S]*?\n\s*\)\)\}/;
if (!re2.test(s)) fail('banner block not found');
const block = [
  "{marks.filter((m) => !gone.includes(m.key)).map((m) => {",
  "          const note = m.key.startsWith('age') && baby.birth_date ? currentAgeNote(baby.birth_date + 'T12:00:00')?.body : null;",
  "          return (",
  "            <Card key={m.key} t={t} style={{ backgroundColor: t.accent + '22', flexDirection: 'row', alignItems: 'center' }}>",
  "              <Text style={{ fontSize: 30, marginRight: 12 }}>{m.emoji}</Text>",
  "              <View style={{ flex: 1 }}>",
  "                <Text style={{ color: t.text, fontFamily: F.bold }}>{m.text}</Text>",
  "                {note ? <Text style={{ color: t.sub, fontSize: 13, marginTop: 4 }}>{note}</Text> : null}",
  "              </View>",
  "              <Pressable onPress={() => { tap(); dismiss(m.key); }} hitSlop={12}>",
  "                <Ionicons name=\"close\" size={20} color={t.sub} />",
  "              </Pressable>",
  "            </Card>",
  "          );",
  "        })}",
].join('\n');
s = s.replace(re2, () => block);

if (crlf) s = s.replace(/\n/g, '\r\n');
fs.writeFileSync(f, s, 'utf8');
console.log('Done. App.tsx patched (backup saved as App.tsx.bak).');
