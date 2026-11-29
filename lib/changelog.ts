export const CHANGELOG: { v: string; notes: string[] }[] = [
  { v: '0.7.2', notes: ['Fixed: choosing a date or time in the Add sheet could save an entry with a 1969 date, which threw off times. The Add sheet now has a separate date picker and time picker, and dates before 2000 are ignored. Doctor visits and the birth date use the same safeguard.', 'New look: the Add sheet has a colored header and sections in cards, and the bottom tab bar floats with a highlighted active tab.'] },
  { v: '0.7.0', notes: ['Schedule is now a month calendar. Days with reminders show a dot, tap a day to see and add reminders for it. The date picker that got stuck at 1969 is gone.'] },
  { v: '0.6.2', notes: ['Feeding alarm: the feed-time reminder can repeat every 2 minutes until you open the app, and has a Snooze button.', 'Choose your snooze length (5, 10 or 15 minutes) in Settings.', 'Version history added at the bottom of Settings.'] },
  { v: '0.6.1', notes: ['Feedback bubble moved to the bottom right, within thumb reach.', 'Swipe to delete is smoother: the row follows your finger, and a long swipe or flick deletes it (Undo still appears).', 'Every tile now opens its options first, then you tap Save. Timers show Start timer.'] },
  { v: '0.6.0', notes: ['Feeding patterns (More): the usual time between feeds from your own logs, overall and by time of day. Timing only, no targets.'] },
  { v: '0.5.1', notes: ['Today\'s tip now lives at the top of Ask, with a button to browse all tips. The separate Tips screen is gone.', 'Add a photo of your baby in Settings. It shows on the Today screen and is stored privately for your family.'] },
  { v: '0.5.0', notes: ['Behind-the-scenes groundwork for the daily tip and baby photo.'] },
  { v: '0.4.5', notes: ['New More tab with Doctor visits, Supplies, Tips and Settings.'] },
  { v: '0.4.4', notes: ['Doctor visits and Supplies screens built.'] },
  { v: '0.4.3', notes: ['Diaper details: poop color, consistency, amount and blood or mucus flag; pee amount.', 'Bottle type: formula, breast milk or mixed.', 'Heads-up reminder before the next feed (Off, 10, 15 or 30 minutes).', 'Cleaner Add screen.'] },
  { v: '0.4.2', notes: ['Swipe left on a recent entry to delete, with Undo.', 'Feedback bubble on every screen.', 'Daily goal ring removed.', 'Finished feedback items show a green check.'] },
  { v: '0.1.0 to 0.4.1', notes: ['The early builds: logging feeds, diapers, sleep and pumping, schedule reminders, Ask, Community, Girl/Boy/Neutral themes, feedback, notes on entries, ounce totals with ml, and a first visual redesign. Notes for each of these early versions are grouped here.'] },
];
