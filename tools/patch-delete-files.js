const fs = require('fs');
const f = 'App.tsx';
const raw = fs.readFileSync(f, 'utf8');
const crlf = raw.includes('\r\n');
let s = raw.replace(/\r\n/g, '\n');
if (s.includes('remove(all)')) { console.log('Already patched.'); process.exit(0); }
function fail(m) { console.log('STOPPED, nothing changed: ' + m); process.exit(1); }

const anchor = "const { error } = await supabase.rpc('delete_my_account');";
if (!s.includes(anchor)) fail('delete account call not found');

const cleanup = String.raw`try {
          const { data: mem } = await supabase.from('family_members').select('user_id').eq('family_id', familyId);
          if (mem && mem.length <= 1) {
            const gather = async (p: string): Promise<string[]> => {
              const { data: fl } = await supabase.storage.from('baby-photos').list(p, { limit: 1000 });
              let out: string[] = [];
              for (const x of fl ?? []) { if (x.id) out.push(p + '/' + x.name); else out = out.concat(await gather(p + '/' + x.name)); }
              return out;
            };
            const all = await gather(familyId);
            if (all.length) await supabase.storage.from('baby-photos').remove(all);
          }
        } catch {}
        `;

s = s.replace(anchor, () => cleanup + anchor);

fs.writeFileSync(f + '.del.bak', raw);
fs.writeFileSync(f, crlf ? s.replace(/\n/g, '\r\n') : s, 'utf8');
console.log('Done. Account deletion now removes your family photo files when you are the only member. Backup: App.tsx.del.bak');
