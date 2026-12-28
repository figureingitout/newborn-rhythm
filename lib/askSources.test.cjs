const a = require('node:assert/strict'), { test } = require('node:test');
const { PAGES, SOURCES_PROMPT, takeSources } = require('../supabase/functions/ask-ai/sources.ts');

test('numbers become links and the line is removed', () => {
  const r = takeSources('Every 2 to 3 hours.\n\nCheck with your pediatrician.\nSOURCES: 1, 2');
  a.equal(r.answer, 'Every 2 to 3 hours.\n\nCheck with your pediatrician.');
  a.deepEqual(r.sources.map((x) => x.url), [PAGES[0].url, PAGES[1].url]);
  a.equal('facts' in r.sources[0], false);
});
test('none, unknown, repeated and too many numbers', () => {
  a.deepEqual(takeSources('Hi\nSOURCES: none'), { answer: 'Hi', sources: [] });
  a.deepEqual(takeSources('Hi\n**Sources:** [99]').sources, []);
  a.equal(takeSources('Hi\nSOURCES: 1,1,2,3,4,5').sources.length, 3);
});
test('an answer without the line is left alone', () => a.deepEqual(takeSources('Two bottles. '), { answer: 'Two bottles.', sources: [] }));
test('every page is https and listed in the prompt', () => PAGES.forEach((p, i) => { a.ok(p.url.startsWith('https://')); a.ok(SOURCES_PROMPT.includes(`[${i + 1}] ${p.title}`)); }));
