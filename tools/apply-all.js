const { spawnSync } = require('child_process');

const steps = [
  ['patch-age.js', '0.9.29', 'Age milestone banners now stay for three days instead of one.'],
  ['patch-delete-files.js', '0.9.30', "Deleting your account now also removes your family's photos when you are the only member."],
  ['patch-photo-clean.js', '0.9.31', 'Replacing or removing a log photo now deletes the old file when you save.'],
  ['patch-milestones-tab.js', '0.9.32', 'New Milestones tab: see every age milestone and your feed milestones in one place.'],
  ['patch-change-password.js', '0.9.33', 'You can now change your password in Settings.'],
  ['patch-forgot-password.js', '0.9.34', 'Forgot your password? You can now reset it from the sign-in screen with an emailed code.'],
];

for (const [file, version, note] of steps) {
  console.log('\n== ' + file + ' ==');
  const r = spawnSync('node', ['tools/' + file], { encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  console.log(out.trim());
  if (r.status !== 0) {
    console.log('\nSTOPPED at ' + file + '. Nothing after this step was run. Send this output to your assistant.');
    process.exit(1);
  }
  if (out.includes('Already patched')) { console.log('Skipping version bump.'); continue; }
  const v = spawnSync('node', ['tools/release.js', version, note], { encoding: 'utf8' });
  console.log(((v.stdout || '') + (v.stderr || '')).trim());
  if (v.status !== 0) {
    console.log('\nSTOPPED: version bump ' + version + ' failed. Send this output to your assistant.');
    process.exit(1);
  }
}
console.log('\nAll done. Reload the app and test, then commit and push.');
