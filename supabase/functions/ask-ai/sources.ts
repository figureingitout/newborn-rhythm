// Pages the assistant may base an answer on. Each fact was checked against its page on 2026-12-28.
// The AI only picks numbers from this list, so it can never make up a link.
const AAP = "American Academy of Pediatrics (HealthyChildren.org)";
const HC = "https://www.healthychildren.org/English/";
export type Page = { title: string; name: string; url: string; facts: string };

export const PAGES: Page[] = [
  { title: "How often and how much to feed", name: AAP, url: HC + "ages-stages/baby/feeding-nutrition/Pages/how-often-and-how-much-should-your-baby-eat.aspx", facts: "Breastfed newborns usually nurse 10 to 12 times in 24 hours. Most bottle-fed newborns eat every 2 to 3 hours, with 8 feeds in 24 hours recommended as the minimum. By the end of the first month most take 3 to 4 ounces about every 3 to 4 hours. After the first 4 to 5 days expect at least 5 to 6 wet diapers a day." },
  { title: "Formula amounts and schedule", name: AAP, url: "https://www.healthychildren.org/english/ages-stages/baby/formula-feeding/pages/amount-and-schedule-of-formula-feedings.aspx", facts: "In the first week, no more than about 1 to 2 ounces (30 to 60 ml) per feed. By the end of the first month, at least 3 to 4 ounces (up to 120 ml) per feed." },
  { title: "Newborn pee and poop", name: AAP, url: HC + "ages-stages/baby/Pages/Babys-First-Days-Bowel-Movements-and-Urination.aspx", facts: "A baby may pee as often as every 1 to 3 hours or as little as 4 to 6 times a day." },
  { title: "Safe sleep", name: AAP, url: HC + "ages-stages/baby/sleep/Pages/A-Parents-Guide-to-Safe-Sleep.aspx", facts: "Put baby on their back for all naps and at night, on a firm, flat surface. Share a room but never a bed." },
  { title: "How much newborns sleep", name: AAP, url: HC + "ages-stages/baby/sleep/Pages/getting-your-baby-to-sleep.aspx", facts: "Newborns sleep about 16 to 17 hours a day, but may only sleep 1 or 2 hours at a time." },
  { title: "Tummy time", name: AAP, url: HC + "ages-stages/baby/sleep/Pages/back-to-sleep-tummy-to-play.aspx", facts: "While baby is awake and watched, do tummy time 2 to 3 times a day for 3 to 5 minutes, and work up to 15 to 30 minutes a day by 7 weeks." },
  { title: "Calming a fussy baby", name: AAP, url: HC + "ages-stages/baby/crying-colic/Pages/Calming-A-Fussy-Baby.aspx", facts: "Swaddling, white noise, rocking or walking, and a pacifier can help. Call the doctor for a fever, or if baby is fussy after feeding with a lot of spitting up or vomiting." },
  { title: "Fever in a baby", name: AAP, url: HC + "health-issues/conditions/fever/Pages/Fever-and-Your-Baby.aspx", facts: "If a baby 3 months or younger has a rectal temperature of 100.4F (38C) or higher, call the pediatrician immediately." },
  { title: "Umbilical cord care", name: AAP, url: HC + "ages-stages/baby/bathing-skin-care/Pages/Umbilical-Cord-Care.aspx", facts: "Keep the stump clean and dry and fold the diaper below it. Alcohol is not needed. It should fall off by 3 weeks. Call the doctor for bad-smelling yellowish discharge, red skin around the base, crying when it is touched, or active bleeding." },
  { title: "Bathing a newborn", name: AAP, url: HC + "ages-stages/baby/bathing-skin-care/Pages/Bathing-Your-Newborn.aspx", facts: "Newborns do not need a bath every day; three a week may be enough. Give only sponge baths until the cord stump falls off." },
  { title: "Storing breast milk", name: "CDC", url: "https://www.cdc.gov/breastfeeding/breast-milk-preparation-and-storage/handling-breastmilk.html", facts: "Freshly pumped milk keeps up to 4 hours at room temperature (77F or colder), up to 4 days in the fridge, and about 6 months in the freezer is best." },
  { title: "Preparing and storing formula", name: "CDC", url: "https://www.cdc.gov/infant-toddler-nutrition/formula-feeding/preparation-and-storage.html", facts: "Use prepared formula within 2 hours of making it and within 1 hour of starting the feed. If not started within 2 hours, put it in the fridge and use it within 24 hours." },
];

export const SOURCES_PROMPT = `\n\nSOURCES: These pages are your reference:\n${PAGES.map((p, i) => `[${i + 1}] ${p.title}: ${p.facts}`).join("\n")}\nWhen one covers the question, base the answer on it and do not contradict it. Do not write links, page names or numbers in brackets in the answer. After a plain-text answer add one last line: "SOURCES: " followed by the numbers of the pages you used, separated by commas, at most 3, or "SOURCES: none" if the answer came from the family's logs or from anything not listed here. Never add this line to a JSON reply.`;

export type Source = { title: string; name: string; url: string };

// Takes the SOURCES line off the answer and turns its numbers into links.
export function takeSources(answer: string): { answer: string; sources: Source[] } {
  const lines = answer.trimEnd().split("\n");
  const at = lines.findLastIndex((l) => /^[\s*_]*sources?[\s*_]*:/i.test(l));
  if (at < 0) return { answer: answer.trim(), sources: [] };
  const nums = [...new Set((lines[at].match(/\d+/g) ?? []).map(Number))];
  const sources = nums.map((n) => PAGES[n - 1]).filter(Boolean).slice(0, 3).map(({ title, name, url }) => ({ title, name, url }));
  return { answer: lines.filter((_, i) => i !== at).join("\n").trim(), sources };
}
