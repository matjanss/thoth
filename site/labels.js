// Finds a category and tags for a meeting from what was said, on this computer and without a language model. Three
// things count: the words that belong to each category, meetings that the user put in a category before, and an earlier
// meeting with the same title. A language model can improve on it afterwards; see labelRequest().
import { later } from './i18n.js';
import { mainLanguage } from './format.js';

export const plain = (text) => String(text).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// The user can change these. The words are in English and Dutch, and match the start of a word.
export const CATEGORIES = [
  { name: later('Project'), words: 'project, sprint, milestone, deliverable, deadline, scope, backlog, roadmap, planning, mijlpaal, oplevering, projectplan, stuurgroep' },
  { name: later('Team'), words: 'team meeting, teamoverleg, werkoverleg, afdelingsoverleg, stand-up, standup, weekstart, rooster, bezetting, vakantie, holiday, ziekmelding, team day, teamdag' },
  { name: later('One-to-one'), words: 'one-to-one, one on one, bila, 1-op-1, een-op-een, functioneringsgesprek, beoordelingsgesprek, performance review, loopbaan, career, personal development, persoonlijke ontwikkeling' },
  { name: later('Customer'), words: 'customer, client, klant, offerte, quotation, proposal, contract, bestelling, delivery, levering, pricing, prijsafspraak' },
  { name: later('Management'), words: 'board, directie, management team, managementteam, bestuur, strategy, strategie, kpi, reorganisat, jaarplan, annual plan, shareholder, aandeelhouder' },
  { name: later('Finance'), words: 'budget, begroting, invoice, factuur, facturen, costs, kosten, forecast, revenue, omzet, margin, marge, investering, investment, boekjaar, fiscal' },
  { name: later('Technical'), words: 'server, database, software, architect, api, deployment, bug, incident, storing, network, netwerk, migrati, release, firewall, integrati, testomgeving' },
  { name: later('Hiring'), words: 'candidate, kandidaat, sollicita, vacature, vacancy, job interview, hiring, salaris, salary, recruit, werving, proeftijd' },
  { name: later('Training'), words: 'training, workshop, cursus, course, onboarding, oefening, exercise, lesmateriaal, deelnemers, participants' },
];

// Words that say nothing about the subject, also not when they are said often.
const EMPTY = new Set(plain(`
a about above actually after again agree all already also although always am an and another any anybody anyone anything are around as ask at away back
basically be because been before being believe below best better between bit both but by call came can cannot case come could course day days definitely did different do does doing done
down during each either else end enough even ever every everybody everyone everything exactly example far few fine first for from further get gets getting give given go goes
going gone good got great guess guys had happen happens hard has have having he hello help her here hers him his how however i idea if important in indeed instead into is it its just keep
kind know last later least less let lets like little long look looking lot made make makes making many may maybe me mean meeting might mine more morning most move much must my need needs
never new next nice no nobody none nor not nothing now of off often okay on once one only open or other our out over own part people per perhaps place please point possible probably
problem put question quite rather ready really right said same saw say says second see seem seen send set several shall she should show since so some somebody someone something sometimes
soon sorry start still such sure take taken talk tell than thank thanks that the their them then there these they thing things think this those though thought three through time times to
today together tomorrow too try trying two under until up us use used using very wait want wants was way we week weeks well went were what when where whether which while who whole why
will wish with within without work working works would yeah year years yes yesterday yet you your yours
aan aangeven achter af afgelopen afspraak afspreken al alle alleen alles als altijd ander andere anders anderhalf antwoord beetje beginnen begint bedoel bedoelen behalve beide bekijken belangrijk bent
bepaalde best beter bij bijna bijvoorbeeld binnen blijft blijven boven bovendien buiten daar daarbij daarna daarom daarmee daarvan dag dagen dan dank dat de deel denk denken dergelijke deze die dingen dit doe doen doet
door doorgaan druk dus echt een eens eentje eerder eerst eerste eigen eigenlijk elk elke elkaar en enige enkel er erbij ergens eruit even eventueel gaan gaat gaf gang geef geen geeft gegaan gegeven gehad
geheel gekomen geleden gelijk gemaakt genoeg gesprek geval geven gewoon gezegd gezien ging goed goede goeie graag groot grote haar had hadden halen heb hebben hebt heeft heel heen helaas helder hele helemaal helpen
hem hen het hetzelfde hier hierbij hij hoe hoeft hoeveel hoeven hoi hoor horen houden hun iedereen ieder iedere iemand iets ik in ineens inderdaad is ja jaar jammer jawel je jij jou jouw jullie juist kan
kant kijk kijken klaar klein kleine klinkt klopt komen komende komt kon konden kort krijg krijgen krijgt kun kunnen kunt kwam laat laatste laten later leuk lijkt lang langer liever maak maakt maand maandag maar maken man
manier me mee meer meest meestal meeste meeting men mensen met mij mijn min minder misschien moet moeten mogelijk mogen moment morgen na naar naast natuurlijk nee neem nemen net niemand niet niets nieuw nieuwe nodig nog
nogal nooit nou nu of ofzo om omdat onder ongeveer ons onze ook oke op open over overleg paar pas per plaats precies prima probleem proberen punt punten rest samen staan staat steeds stuk stukje stuur sturen straks te tegen
terug tijd tijdens toch toe toen tot tussen twee tweede uit uiteindelijk uur vaak van vanaf vandaag vandaan vanuit vast veel ver verder verschillende vind vinden vindt volgend volgende volgens volledig voor vooral voorbeeld
vraag vragen vrij waar waarbij waarom waarschijnlijk wachten wanneer want ware waren was wat we week weken weer weet wel welk welke werd werk werken werkt weten wie wil willen wij wilde wordt worden word zal zaken zat ze zeg zeggen zegt zei zeker zelf
zelfde zetten zich zie zien ziet zij zijn zin zitten zit zo zoals zodat zoiets zonder zorgen zou zouden zullen
maandag dinsdag woensdag donderdag vrijdag zaterdag zondag monday tuesday wednesday thursday friday saturday sunday januari februari maart april mei juni juli augustus september oktober november december
january february march may june july august october drie vier vijf zes zeven acht negen tien twintig honderd duizend four five six seven eight nine ten twenty hundred thousand
`).split(/\s+/).filter(Boolean));

export const isCommon = (word) => EMPTY.has(plain(word));

const WORD = /\p{L}[\p{L}\p{N}]*(?:[-’'][\p{L}\p{N}]+)*/gu;

// How often the telling words occur: [[word, count, how it is written]], most telling first. Only for Dutch and English.
export function termsOf({ segments, names = {} }) {
  if (!['nl', 'en', undefined].includes(mainLanguage(segments))) return [];
  const people = new Set(Object.values(names).flatMap((name) => plain(name).split(/\s+/)));
  const found = new Map();
  segments.forEach(({ text }, index) => {
    for (const { 0: word, index: at } of text.matchAll(WORD)) {
      const key = plain(word);
      const acronym = /^\p{Lu}[\p{Lu}\p{N}]{1,5}$/u.test(word);
      if (EMPTY.has(key) || people.has(key) || (key.length < 5 && !acronym) || key.length > 30) continue;
      const entry = found.get(key) ?? { count: 0, places: new Set(), lower: 0, name: 0, word: acronym ? word : key };
      entry.count++;
      entry.places.add(index);
      if (acronym) entry.word = word;
      // A capital in the middle of a sentence: a name, of a person perhaps.
      else if (/^\p{Lu}/u.test(word)) entry.name += /[\p{L}\p{N},;:]\s*$/u.test(text.slice(0, at)) ? 1 : 0;
      else entry.lower++;
      found.set(key, entry);
    }
  });
  return [...found.values()]
    .filter(({ count, places, name, lower }) => count >= 2 && places.size >= 2 && !(name > lower))
    .sort((a, b) => b.count - a.count)
    .slice(0, 60)
    .map(({ word, count }) => [word, count]);
}

const splitWords = (words) => plain(words).split(/[,\n]/).map((word) => word.trim()).filter(Boolean);

function matcher(word) {
  const safe = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  // Short words have to match as a whole: "api" isn't the start of "apin".
  return new RegExp(`(?<![\\p{L}\\p{N}])${safe}${word.length < 5 ? '(?![\\p{L}\\p{N}])' : ''}`, 'gu');
}
const countOf = (text, word) => [...text.matchAll(matcher(word))].length;

const cosine = (a, b) => {
  let dot = 0;
  for (const [word, weight] of a) dot += weight * (b.get(word) ?? 0);
  const size = (vector) => Math.hypot(...vector.values()) || 1;
  return dot / (size(a) * size(b));
};

// The title without dates and numbers, so that the meetings of a series are the same.
export const seriesOf = (title) => plain(title ?? '').replace(/\p{N}+|\b(jan|feb|mar|maart|apr|mei|may|jun|jul|aug|sep|okt|oct|nov|dec)\p{L}*/gu, ' ').replace(/[^\p{L}]+/gu, ' ').trim();

// `about` is text that counts more than what was said: the title and the agenda. `others` are the other meetings.
// Gives { category, tags }, of which the category can be missing: none is better than a wrong one.
export function suggestLabels({ segments, names, title, about = '' }, others = [], categories = CATEGORIES) {
  const terms = termsOf({ segments, names });
  const series = seriesOf(title);
  const same = series.length > 3 && others.find((other) => other.title && other.categoryBy === 'user' && seriesOf(other.title) === series);

  const spoken = plain(segments.map(({ text }) => text).join('\n'));
  const written = plain(`${title ?? ''}\n${about}`);
  const learnt = others.filter((other) => other.categoryBy === 'user' && other.category && other.terms?.length);
  const df = new Map();
  for (const other of others) for (const [word] of other.terms ?? []) df.set(plain(word), (df.get(plain(word)) ?? 0) + 1);
  const rarity = (word) => Math.log((others.length + 2) / ((df.get(plain(word)) ?? 0) + 1));
  const vector = (list) => new Map(list.map(([word, count]) => [plain(word), Math.log2(1 + count) * rarity(word)]));
  const own = vector(terms);

  const scores = categories.map(({ name, words }) => {
    let score = 0;
    for (const word of splitWords(`${words}, ${name}`)) score += Math.min(3, Math.log2(1 + countOf(spoken, word))) + 3 * Math.min(1, countOf(written, word));
    const near = learnt.filter((other) => other.category === name).map((other) => cosine(own, vector(other.terms))).sort((a, b) => b - a).slice(0, 3);
    if (near.length) score += (12 * near.reduce((sum, value) => sum + value, 0)) / near.length;
    return { name, score };
  }).sort((a, b) => b.score - a.score);
  const [best, next] = scores;
  const category = same?.category ?? (best?.score >= 3 && best.score >= 1.25 * (next?.score ?? 0) ? best.name : undefined);

  // Tags that the user has made come first, because those can be searched for.
  const known = new Map();
  for (const other of others) for (const { name, auto } of other.tags ?? []) if (!auto) known.set(plain(name), name);
  const tags = new Set((same?.tags ?? []).filter(({ auto }) => !auto).map(({ name }) => name));
  for (const [key, name] of known) if (countOf(spoken, key) >= 2 || countOf(written, key)) tags.add(name);
  const enough = Math.max(3, spoken.length / 12000);
  const fresh = terms
    .filter(([word, count]) => count >= enough && !tags.has(word))
    .map(([word, count]) => [word, Math.log2(1 + count) * rarity(word) * (word.length > 8 || /^\p{Lu}/u.test(word) ? 1.3 : 1)])
    .sort((a, b) => b[1] - a[1]);
  for (const [word] of fresh.slice(0, 3)) if (tags.size < 6) tags.add(word);
  return { category, tags: [...tags].slice(0, 6), terms };
}

// For a language model on this computer. It reads the summary, because that is short.
export const labelRequest = (summary, categories, language) => [
  'Below is the summary of a meeting. Give the meeting a title, a category and tags.',
  '',
  `- title: at most seven words, in ${language === 'nl' ? 'Dutch' : 'the language of the summary'}, without a date and without names of people`,
  `- category: exactly one of: ${categories.map(({ name }) => name).join(', ')}, or "none" if none fits`,
  '- tags: two to four subjects, each one or two words, without names of people',
  '',
  'Answer with only this JSON: {"title": "", "category": "", "tags": []}',
  '',
  '# Summary',
  '',
  summary,
].join('\n');

export function readLabels(answer, categories) {
  try {
    const { title, category, tags } = JSON.parse(/\{[\s\S]*\}/.exec(answer)[0]);
    const clean = (text) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : '');
    return {
      title: clean(title).slice(0, 80) || undefined,
      category: categories.find(({ name }) => plain(name) === plain(clean(category)))?.name,
      tags: Array.isArray(tags) ? tags.map(clean).filter((tag) => tag && tag.length <= 30).slice(0, 4) : [],
    };
  } catch {
    return undefined;
  }
}
