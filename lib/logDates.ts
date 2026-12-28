// Logs are about things that already happened. No React here, so this can be tested with node.
// Two phones can be a few minutes apart, so a little ahead is fine.
const SLACK = 5 * 60000;

export const notAhead = (e: { at: string | number }, now = Date.now()) => +new Date(e.at) <= now + SLACK;

// The picked time on the picked day. If that has not happened yet it was the day before:
// at 1 AM, "11:13 PM" means last night, not tonight.
export function latestPast(day: Date, hours: number, minutes: number, now = Date.now()): Date {
  const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hours, minutes);
  return +d <= now + SLACK ? d : new Date(day.getFullYear(), day.getMonth(), day.getDate() - 1, hours, minutes);
}
