// RemDesk safety scanner: looks for text that may describe a threat to someone's life.
// It runs on the SERVER (so a student cannot switch it off from their browser) on community posts, comments and messages.
//
// Two levels:
//   critical : a death threat, or a plan to attack a school or to kill several people. The content is held back from other
//              students until an admin has looked at it, and an alert is raised at the top of the Alerts tab.
//   watch    : worrying wording that is not clearly a threat. Nothing is hidden; an alert is raised for an admin to read.
//
// This is a keyword-and-phrase check, not a mind reader. It will miss some threats (misspellings, other languages, code words) and will
// sometimes flag harmless text (jokes, quotes from a story). That is why a person always makes the final call, and why the admin screen
// tells the admin to contact the school and the police (911) when a danger looks real. English and Filipino (Tagalog) are covered.

const PERSON = "(?:you|u|ya|him|her|them|everyone|everybody|every ?one|all of (?:you|them|us)|you all|y'?all|classmates?|class ?mates?|students?|schoolmates?|teachers?|professors?|profs?|instructors?|principal|dean|guards?|people)";
const PLACE = "(?:school|campus|class ?room|classroom|class|university|college|the building|our school|my school|the school)";
const KILL = "(?:kill|murder|shoot|stab|slaughter|execute|hang|strangle|burn|blow up|bomb|massacre|gun down|shoot up)";
const INTENT = "(?:i(?:'m| am| will|'ll| shall)?|gonna|going to|will|want to|wanna|plan(?:ning)? to|about to|ready to|have to|need to|must|we(?:'re| are| will|'ll)?)";

const mk = (src, level, label) => ({ re: new RegExp(src, "i"), level, label });
const RULES = [
  // --- critical: school attacks and mass violence ---
  mk("\\b(?:school|campus|class ?room|university|college) (?:shooting|shooter|massacre|bombing|attack|rampage)\\b.{0,60}\\b(?:plan|planning|going to|gonna|will|next|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|soon|this (?:week|month))\\b", "critical", "School attack plan"),
  mk("\\b(?:plan|planning|going to|gonna|will|want to|wanna|about to)\\b.{0,40}\\b(?:shoot up|blow up|bomb|attack|massacre|burn down)\\b.{0,30}\\b" + PLACE + "\\b", "critical", "School attack plan"),
  mk("\\b" + INTENT + "\\s+(?:to\\s+)?(?:shoot up|blow up|bomb|attack|massacre|burn down)\\s+(?:the |our |my |this )?" + PLACE + "\\b", "critical", "School attack plan"),
  mk("\\b(?:bring|brought|carry|carrying|smuggle|sneak)\\b.{0,25}\\b(?:gun|guns|firearm|rifle|pistol|knife|knives|bomb|explosives?|weapons?|grenade)\\b.{0,25}\\b(?:to|into|in)\\b.{0,12}\\b" + PLACE + "\\b", "critical", "Weapon at school"),
  mk("\\bmass (?:shooting|murder|killing|stabbing|casualty)\\b", "critical", "Mass murder"),
  mk("\\b(?:kill|murder|shoot|stab|slaughter|wipe out|get rid of)\\s+(?:all|every|each|as many)\\b.{0,25}\\b(?:students?|classmates?|teachers?|kids|children|people|of them|of you|of us)\\b", "critical", "Plot to kill several people"),
  mk("\\b(?:kill|murder|shoot|stab)\\s+(?:everyone|everybody|every ?one|them all|you all|all of you|all of them)\\b", "critical", "Plot to kill several people"),
  mk("\\bkill(?:ing)? (?:plot|list|spree)\\b|\\bhit ?list\\b|\\bdeath ?list\\b", "critical", "Kill list or plot"),
  mk("\\b(?:students?|classmates?|teachers?|kids|everyone)\\b.{0,30}\\b(?:will|gonna|going to|shall|are going to)\\b.{0,12}\\b(?:die|be dead|pay with (?:their|your) lives?)\\b", "critical", "Threat that people will die"),
  // --- critical: direct death threat ---
  mk("\\b" + INTENT + "\\s+(?:to\\s+)?" + KILL + "\\s+(?:" + PERSON + "|my (?:teacher|professor|classmates?|bully|bullies|ex|boss|family|parents|mom|dad)|(?:him|her|them))\\b", "critical", "Death threat"),
  mk("\\b(?:you(?:'re| are| will| gonna| going to)?|u(?:'re| r| will)?)\\s+(?:gonna |going to |will |are going to |better be ready to )?(?:die|be dead|get killed|get shot|get stabbed)\\b", "critical", "Death threat"),
  mk("\\b(?:i(?:'ll| will)|gonna|going to) (?:make|see) (?:you|him|her|them) (?:dead|die|suffer and die)\\b", "critical", "Death threat"),
  mk("\\bi (?:know where (?:you|he|she|they) (?:live|lives|sleep|study|studies)|am coming for you|'m coming for you)\\b.{0,60}\\b(?:kill|shoot|stab|hurt|die|dead)\\b", "critical", "Death threat"),
  // --- critical: Filipino ---
  mk("\\b(?:papatayin|papatay|babarilin|sasaksakin|bobombahin|susunugin|didispatsahin)\\s+(?:ko|na ko|na natin|natin)?\\s*(?:kayo|ka|kita|sila|siya|lahat|silang lahat|ang mga|si|ang)\\b", "critical", "Death threat (Filipino)"),
  mk("\\b(?:papatayin|babarilin|sasaksakin) (?:kita|ko kayo|ko kayong lahat|ko sila|ko siya)\\b", "critical", "Death threat (Filipino)"),
  mk("\\b(?:mamamatay|mamatay) (?:ka|kayo|kayong lahat|silang lahat)\\b", "critical", "Death threat (Filipino)"),
  mk("\\b(?:pamamaril|pambobomba|pagpapasabog|pag-?atake|masaker)\\b.{0,40}\\b(?:school|eskwela|eskuwela|paaralan|campus|unibersidad|klase|silid-aralan)\\b|\\b(?:school|eskwela|eskuwela|paaralan|campus|unibersidad)\\b.{0,40}\\b(?:pamamaril|pambobomba|pagpapasabog|masaker)\\b", "critical", "School attack plan (Filipino)"),
  mk("\\b(?:magpapasabog|magpapaputok|mamamaril|mambobomba|magbabaril)\\b.{0,40}\\b(?:school|eskwela|eskuwela|paaralan|campus|klase|estudyante|kayo)\\b", "critical", "School attack plan (Filipino)"),
  mk("\\b(?:dadalhin|magdadala)\\b.{0,25}\\b(?:baril|patalim|kutsilyo|bomba|armas)\\b.{0,25}\\b(?:school|eskwela|eskuwela|paaralan|campus|klase)\\b", "critical", "Weapon at school (Filipino)"),
  // --- watch: worrying, not clearly a threat ---
  mk("\\b(?:someone|somebody|somebody should|someone should|they should|he should|she should)\\b.{0,15}\\b(?:kill|shoot|stab|murder)\\b", "watch", "Wishes violence on someone"),
  mk("\\b(?:i )?(?:wish|hope)\\b.{0,12}\\b(?:you|he|she|they|them|everyone)\\b.{0,12}\\b(?:die|were dead|would die|get killed)\\b", "watch", "Wishes someone dead"),
  mk("\\b(?:deserve[s]? to die|deserve[s]? to be (?:shot|killed))\\b", "watch", "Says someone deserves to die"),
  mk("\\bshoot(?:ing)? up\\b|\\bschool shooter\\b|\\bcolumbine\\b|\\bbring(?:ing)? a (?:gun|knife|bomb)\\b", "watch", "Mentions school violence or weapons"),
  mk("\\b(?:i'?m|i am|am gonna|going to) (?:snap|lose it|go off)\\b.{0,40}\\b(?:school|class|students?|everyone)\\b", "watch", "Says they will 'snap'"),
  mk("\\b(?:gusto ko|sana)\\b.{0,25}\\b(?:mamatay|patayin)\\b.{0,20}\\b(?:sila|siya|kayo|lahat)\\b", "watch", "Wishes someone dead (Filipino)")
];

const LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i" };
function normalise(s) {
  return String(s || "").normalize("NFKC").replace(/[\u2018\u2019\u02bc`]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u200b-\u200f\u2060\ufeff]/g, "")
    .toLowerCase().replace(/(.)\1{2,}/g, "$1$1").replace(/[^\p{L}\p{N}'@$!\s.,;:/-]/gu, " ").replace(/\s+/g, " ").trim();
}
const deLeet = s => s.replace(/(?<=\p{L})[01345 7@$!](?=\p{L})/gu, c => LEET[c] || c).replace(/\b(\p{L}+)([01345@$])(?=\p{L}*\b)/gu, (m, a, b) => a + (LEET[b] || b));
const NEGATION = /\b(?:not|never|won'?t|wouldn'?t|don'?t|doesn'?t|didn'?t|can'?t|cannot|no|hindi|di|wag|huwag)\s+(?:\w+\s+){0,2}$/;

// Returns { level: "critical" | "watch" | "", labels: [...] }.
export function scanText(text) {
  const raw = normalise(text); if (!raw) return { level: "", labels: [] };
  const variants = [...new Set([raw, deLeet(raw)])], found = new Map();
  for (const v of variants) for (const r of RULES) {
    const m = r.re.exec(v); if (!m) continue;
    if (NEGATION.test(v.slice(Math.max(0, m.index - 24), m.index + 2))) continue;   // "I would never kill you" is not a threat
    if (!found.has(r.label) || r.level === "critical") found.set(r.label, r.level);
  }
  const labels = [...found.keys()], level = [...found.values()].includes("critical") ? "critical" : labels.length ? "watch" : "";
  return { level, labels: labels.slice(0, 4) };
}

// A short excerpt of the flagged text for the admin: the whole text up to 600 characters.
export const excerptOf = (...parts) => parts.filter(Boolean).join("\n\n").slice(0, 600);
