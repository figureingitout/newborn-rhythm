// Banners on Today for appointments in the next few days.
export type Appt = { id: string; title: string; starts_at: string };
export type ApptBanner = { key: string; stage: 'soon' | 'tomorrow' | 'today'; doctor: boolean; emoji: string; text: string; note: string };

export const APPT_DAYS = 3;
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export const isDoctor = (title: string) => /doctor|dr\.?\s|pediatric|checkup|check-up|well.?(baby|child|visit)|clinic/i.test(title + ' ');
export const isShot = (title: string) => /shot|vaccin|immuni/i.test(title);

function inText(min: number) {
  if (min < 60) return `${Math.max(1, min)}m`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function apptBanner(a: Appt, now: Date = new Date()): ApptBanner | null {
  const at = new Date(a.starts_at);
  if (isNaN(+at) || +at <= +now) return null;
  const days = Math.round((midnight(at) - midnight(now)) / 86400000);
  if (days > APPT_DAYS) return null;
  const time = at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const shot = isShot(a.title), doctor = shot || isDoctor(a.title);
  const emoji = days === 0 ? '⏰' : shot ? '💉' : doctor ? '🩺' : '📅';
  const stage = days === 0 ? 'today' : days === 1 ? 'tomorrow' : 'soon';
  const title = a.title.trim() || 'Appointment';
  const key = `appt:${a.id}:${dayKey(now)}`;
  if (stage === 'soon') {
    const day = at.toLocaleDateString([], { weekday: 'long' });
    return { key, stage, doctor, emoji, text: `${title} on ${day}`, note: `${at.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${time}` };
  }
  if (stage === 'tomorrow') {
    const note = doctor ? 'Pack the diaper bag tonight and jot down any questions.' + (shot ? ' Shots can make babies sleepy or fussy, so plan a quiet afternoon.' : '') : '';
    return { key, stage, doctor, emoji, text: `${title} tomorrow at ${time}`, note };
  }
  const min = Math.round((+at - +now) / 60000);
  return { key, stage, doctor, emoji, text: `${title} today at ${time}`, note: `In ${inText(min)}.` + (doctor ? ' Leave a little early for the car seat and check-in.' : '') };
}

export function apptBanners(items: Appt[], now: Date = new Date()) {
  return items.map((a) => apptBanner(a, now)).filter((b): b is ApptBanner => !!b);
}
