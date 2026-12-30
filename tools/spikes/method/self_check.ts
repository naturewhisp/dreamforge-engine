/**
 * Collaudo dell'autodiagnosi (prove D1-D4): si guasta di proposito uno strumento e si guarda se se ne accorge, e quando.
 * Uso: `node tools/spikes/method/self_check.ts`.
 */
import { Comparison, DECISIVE, placesBet, Watch } from '../../../method/evidence.ts';

let seed = 20261230;
const random = (): number => { seed = (seed + 0x6d2b79f5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
const normal = (sd: number): number => sd * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const median = (values: number[]): number => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
const percent = (value: number): string => `${Math.round(value * 100)}%`;

/** Pesi veri del simulatore su «Da sola»: insuccessi diviso riusciti, per ognuno dei 15 passaggi. */
const CLAIM = [0, 0, 5, 5, 18, 7, 35, 32, 28, 33, 40, 63, 27, 63, 32].map((f) => Math.max(0.0025, f / 100)).map((f) => f / (1 - f));
const FLAT = CLAIM.map(() => 1);
const WRONG = [...CLAIM].reverse();
/** Una partita: da uno a tre posti diversi, come nelle cinque vere. */
const play = (truth: number[]): number[] => {
  const left = new Set(truth.keys());
  return Array.from({ length: 1 + Math.floor(random() * 3) }, () => {
    let pick = random() * [...left].reduce((sum, i) => sum + truth[i]!, 0);
    const place = [...left].find((i) => (pick -= truth[i]!) <= 0) ?? [...left].at(-1)!;
    left.delete(place);
    return place;
  });
};
const RUNS = 4000;
const PLAYS = 60;

/** La statistica solita: quante cadute stanno sui cinque passaggi creduti più difficili, contro uno su tre. */
const top = [...CLAIM.keys()].sort((a, b) => CLAIM[b]! - CLAIM[a]!).slice(0, 5);
const usual = (hits: number, total: number): boolean => total >= 5 && (hits / total - 1 / 3) / Math.sqrt((1 / 3) * (2 / 3) / total) > 1.645;

const follow = (truth: (at: number) => number[], plays = PLAYS) => {
  const watch = new Watch();
  let [hits, total] = [0, 0];
  let peeked: number | null = null;
  const seen: { at: number; state: string }[] = [];
  for (let at = 1; at <= plays; at++) {
    const places = play(truth(at));
    hits += places.filter((place) => top.includes(place)).length;
    total += places.length;
    if (peeked === null && usual(hits, total)) peeked = at;
    const bet = placesBet(CLAIM, places);
    const before = watch.state;
    watch.add(bet, 1 / bet);
    if (watch.state !== before) seen.push({ at, state: watch.state });
  }
  return { peeked, seen, atEnd: usual(hits, total) };
};

console.log(`D1. Strumento inutile: le cadute sono a caso. Creduto a torto entro ${PLAYS} partite`);
const useless = Array.from({ length: RUNS }, () => follow(() => FLAT));
console.log(`  statistica solita, un solo sguardo alla fine ${percent(mean(useless.map(({ atEnd }) => Number(atEnd))))}; guardando dopo ogni partita ${percent(mean(useless.map(({ peeked }) => Number(peeked !== null))))}`);
console.log(`  scommesse, guardando dopo ogni partita ${percent(mean(useless.map(({ seen }) => Number(seen.some(({ state }) => state === 'convalidato')))))}; smentito ${percent(mean(useless.map(({ seen }) => Number(seen[0]?.state === 'smentito'))))}, di solito dopo ${median(useless.flatMap(({ seen }) => (seen[0]?.state === 'smentito' ? [seen[0].at] : [])))} partite`);

console.log('D2. Quante partite per decidere');
for (const [name, truth] of [['il simulatore ha ragione', CLAIM], ['indica i posti sbagliati', WRONG], ['ha ragione a metà', CLAIM.map((w, i) => w / CLAIM.reduce((a, b) => a + b) + WRONG[i]! / CLAIM.reduce((a, b) => a + b))]] as const) {
  const runs = Array.from({ length: RUNS }, () => follow(() => truth as number[]));
  const first = runs.map(({ seen }) => seen[0]);
  const verdict = (state: string) => first.filter((one) => one?.state === state);
  console.log(`  ${name}: convalidato ${percent(verdict('convalidato').length / RUNS)}${verdict('convalidato').length > 40 ? ` (dopo ${median(verdict('convalidato').map((one) => one!.at))} partite)` : ''}, smentito ${percent(verdict('smentito').length / RUNS)}${verdict('smentito').length > 40 ? ` (dopo ${median(verdict('smentito').map((one) => one!.at))})` : ''}, indeciso ${percent(first.filter((one) => !one).length / RUNS)}`);
}

console.log('D3. Buono per 40 partite, poi indica i posti sbagliati');
{
  const runs = Array.from({ length: RUNS }, () => {
    const watch = new Watch();
    let whole = 1;
    let [alarm, slow, early]: [number | null, number | null, boolean] = [null, null, false];
    for (let at = 1; at <= 400 && (alarm === null || slow === null); at++) {
      const bet = placesBet(CLAIM, play(at <= 40 ? CLAIM : WRONG));
      whole *= bet;
      watch.add(bet, 1 / bet);
      if (watch.state === 'peggiorato' && alarm === null) { if (at <= 40) { early = true; break; } alarm = at - 40; }
      if (at > 40 && slow === null && whole <= 1 / DECISIVE) slow = at - 40;
    }
    return { alarm, slow, early };
  });
  const caught = runs.filter(({ alarm }) => alarm !== null);
  console.log(`  falso allarme nelle 40 buone ${percent(mean(runs.map(({ early }) => Number(early))))}; ripartendo se ne accorge dopo ${median(caught.map(({ alarm }) => alarm!))} partite, contando tutta la storia dopo ${median(runs.flatMap(({ slow }) => (slow === null ? [] : [slow])))}`);
}

console.log('D4. Gara continua: ogni partenza fa correre regola attuale e sfidante. 300 partenze, voto medio guadagnato rispetto a non cambiare mai');
/** Spargimento della differenza sulla stessa partenza: misurato in E1 tra «oggi» e «Q3 a 0,10». */
const NOISE = 0.036;
type Policy = { name: string; after?: number; stake?: number; patience?: number };
function race(policy: Policy, draw: () => number, starts = 300) {
  let [current, wrong, changes, sum] = [0, 0, 0, 0];
  let challenger = draw();
  let differences: number[] = [];
  let [watch, comparison] = [new Watch(), new Comparison()];
  const next = () => { challenger = draw(); differences = []; [watch, comparison] = [new Watch(), new Comparison()]; };
  for (let start = 0; start < starts; start++) {
    // Chi consegna usa sempre la regola attuale: la sfidante corre accanto.
    sum += current;
    const difference = challenger - current + normal(NOISE);
    differences.push(difference);
    const { bet, against } = comparison.add(difference);
    watch.add(bet, against);
    const { after, stake = DECISIVE } = policy;
    const enough = after ? differences.length >= after : watch.capital >= stake || watch.rival >= stake;
    const better = after ? mean(differences) > 0 : watch.capital >= stake;
    if (enough && better) { changes++; if (challenger < current) wrong++; current = challenger; }
    // Senza verdetto dopo un po', la differenza è troppo piccola per interessare.
    if (enough || differences.length >= (policy.patience ?? 60)) next();
  }
  return { gain: sum / starts, final: current, wrong, changes };
}
for (const [name, average, spread] of [['sfidanti quasi sempre peggiori', -0.03, 0.02], ['sfidanti un po\' peggiori in media', -0.01, 0.02], ['sfidanti alla pari in media', 0, 0.02]] as const) {
  console.log(`  ${name}:`);
  for (const policy of [{ name: 'cambia dopo 5 partenze', after: 5 }, { name: 'cambia dopo 20 partenze', after: 20 }, ...[2, 3, 5, 10, 20].flatMap((stake) => [15, 60].map((patience) => ({ name: `scommesse a ${stake}, pazienza ${patience}`, stake, patience })))] as Policy[]) {
    // Il valore di ogni sfidante è rispetto alla regola di partenza: migliorarla due volte è più difficile.
    const runs = Array.from({ length: 1500 }, () => race(policy, () => average + normal(spread)));
    console.log(`    ${policy.name.padEnd(28)} in media ${(mean(runs.map(({ gain }) => gain)) * 100).toFixed(1).padStart(5)} punti, alla fine ${(mean(runs.map(({ final }) => final)) * 100).toFixed(1).padStart(5)}; cambi ${mean(runs.map(({ changes }) => changes)).toFixed(1)}, di cui in peggio ${percent(mean(runs.map(({ wrong }) => wrong)) / Math.max(1e-9, mean(runs.map(({ changes }) => changes))))}; peggio di prima nel ${percent(mean(runs.map(({ final }) => Number(final < 0))))} dei casi`);
  }
}
{
  // La gara vera, con la differenza misurata in E1.
  for (const truth of [0.024, 0.01, 0, -0.05]) {
    const runs = Array.from({ length: 3000 }, () => { const [watch, comparison] = [new Watch(), new Comparison()]; let at = 0; while (watch.state === 'in prova' && at < 60) { const { bet, against } = comparison.add(truth + normal(NOISE)); watch.add(bet, against); at++; } return { state: watch.state, at }; });
    const yes = runs.filter(({ state }) => state === 'convalidato');
    const no = runs.filter(({ state }) => state === 'smentito');
    console.log(`  una sfidante che vale ${truth >= 0 ? '+' : ''}${truth}: promossa ${percent(yes.length / 3000)}${yes.length > 30 ? ` (dopo ${median(yes.map(({ at }) => at))} partenze)` : ''}, scartata ${percent(no.length / 3000)}${no.length > 30 ? ` (dopo ${median(no.map(({ at }) => at))})` : ''}, indecisa dopo 60 ${percent(1 - (yes.length + no.length) / 3000)}`);
  }
}
