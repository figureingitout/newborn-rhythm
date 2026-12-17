export type AgeNote = { fromDay: number; title: string; nick: string; body: string };

export const AGE_NOTES: AgeNote[] = [
  { fromDay: 0, title: 'Week 1', nick: 'Survived it!', body: 'Newborns sleep about 14 to 17 hours in a day and wake every few hours to eat. Very sleepy days early on are common. Many babies lose a little weight in the first days, and most are back to birth weight by about two weeks.' },
  { fromDay: 7, title: 'Week 2', nick: 'Back to birth weight', body: 'Breastfed babies often feed about every 2 to 3 hours, and bottle-fed babies often every 3 to 4 hours. Many babies are back to birth weight around now. Your pediatrician checks this at visits.' },
  { fromDay: 14, title: 'Week 3', nick: 'Growing an ounce a day', body: 'After the first two weeks, many babies gain around an ounce a day. Fussy stretches and gas are common.' },
  { fromDay: 21, title: 'Week 4', nick: 'First coos', body: 'Around weeks 3 and 4, many babies start soft cooing sounds and briefly lift their chin during tummy time.' },
  { fromDay: 56, title: '2 months', nick: 'First smiles', body: 'Many babies calm when picked up or spoken to, look at your face, smile at you, make sounds other than crying, and hold their head up for a moment on their tummy.' },
  { fromDay: 112, title: '4 months', nick: 'Head up high', body: 'Many babies smile to get your attention, hold their head steady, push up onto their elbows on their tummy, bring hands to their mouth, and swing at toys.' },
  { fromDay: 168, title: '6 months', nick: 'Rolling over', body: 'Many babies roll from tummy to back and take turns making sounds with you.' },
  { fromDay: 252, title: '9 months', nick: 'Sitting tall', body: 'Many babies sit without support and lift their arms to be picked up.' },
  { fromDay: 365, title: '1 year', nick: 'First steps', body: 'Many babies pull up to stand, walk while holding furniture, wave bye-bye, and call a parent mama or dada.' },
];

export const AGE_NOTE_FOOTER = 'These are general notes from public pediatric sources, not targets. Every baby is different. Talk to your pediatrician about any concern.';

export function ageInDays(birthIso: string, now: number = Date.now()) {
  return Math.max(0, Math.floor((now - +new Date(birthIso)) / 86400000));
}

export function currentAgeNote(birthIso: string | null | undefined, now: number = Date.now()): AgeNote | null {
  if (!birthIso) return null;
  const d = ageInDays(birthIso, now);
  let pick: AgeNote | null = null;
  for (const n of AGE_NOTES) if (d >= n.fromDay) pick = n;
  return pick;
}

// Badge art for each feed milestone, from small to big.
const FEED_BADGES = ['🍼', '🌟', '🥉', '🥈', '🥇', '🏅', '🎖️', '🏆', '💎', '👑', '🦄', '🌈', '🚀', '🪐', '🌠', '🎆'];
export const feedBadge = (m: number) => FEED_BADGES[Math.max(0, FEED_MILESTONES.indexOf(m))] ?? '🏅';

// How far along the current stage the baby is, from 0 to 1, and the next stage.
export function stageProgress(days: number) {
  let i = -1;
  for (let k = 0; k < AGE_NOTES.length; k++) if (days >= AGE_NOTES[k].fromDay) i = k;
  const next = AGE_NOTES[i + 1] ?? null;
  const from = i >= 0 ? AGE_NOTES[i].fromDay : 0;
  const frac = next ? Math.min(1, Math.max(0, (days - from) / (next.fromDay - from))) : 1;
  return { reached: i + 1, next, frac, left: next ? next.fromDay - days : 0 };
}

// Days until the next feed badge at the current pace, or null if there is no pace yet.
export function daysToGo(total: number, days: number, target: number) {
  if (total <= 0 || days <= 0) return null;
  const perDay = total / days;
  return Math.max(1, Math.ceil((target - total) / perDay));
}

export const FEED_MILESTONES = [10, 25, 50, 100, 150, 250, 400, 500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000];

export function feedMilestone(totalFeeds: number): number | null {
  let hit: number | null = null;
  for (const m of FEED_MILESTONES) if (totalFeeds >= m) hit = m;
  return hit;
}

export function feedMilestoneText(m: number) {
  return `${m} feeds logged. Nice work, one feed at a time.`;
}
