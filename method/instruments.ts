/**
 * Gli strumenti con cui il metodo giudica, ognuno con la sua risposta banale e con ciò che succede se vince o perde.
 * L'elenco delle risposte banali e le asticelle sono l'esame: non li cambia l'autodiagnosi, ma una decisione scritta (ADR-033).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { levelHash, playtest, replayPlay, type Level, type PlayRecord } from '@dreamforge/engine-web';
import { orderBet, placesBet, rateBet, Watch, type Verdict } from './evidence.ts';

interface Register {
  plays: ({ play: string; label: string; places: number[] } | { play: string; file: string })[];
  sessions: { session: string; levels: { label: string; vote: number; predicted: number; score: number }[] }[];
  claims: { kind: 'che cosa' | 'perché'; said: string; right: boolean }[];
}
export interface Reading {
  id: string;
  name: string;
  /** La risposta banale da battere. */
  against: string;
  state: Verdict;
  /** Quanti dati ci sono, di che tipo, e quanti altri ne servono se va avanti così. */
  data: number;
  /** Singolare e plurale. */
  unit: [one: string, many: string];
  left: number | null;
  capital: number;
  rival: number;
  /** Che cosa ne segue, adesso. */
  then: string;
}
export interface DiagnoseOptions { trials?: number; /** Partite scaricate dall'archivio della pagina. */ plays?: PlayRecord[] }

const THEN: Record<string, Partial<Record<Verdict, string>>> = {
  'simulato-dove': {
    'in prova': 'Le sue percentuali non giustificano da sole una modifica.',
    convalidato: 'Le sue percentuali si possono usare per decidere dove intervenire.',
    smentito: 'Dimostra solo che un livello si può finire. Va ritarato sulle partite vere, poi ricomincia come versione nuova.',
    peggiorato: 'Non descrive più chi gioca adesso: si torna a non fidarsi e si ritara.',
  },
  'voto-ordine': {
    'in prova': 'Guida il ciclo, ma tra i livelli finali sceglie una persona.',
    convalidato: 'Può scegliere da solo tra i livelli finali.',
    smentito: 'Il ciclo insegue la cosa sbagliata: si rivedono gli aspetti prima di progettare altro.',
    peggiorato: 'Il ciclo ha imparato ad accontentare il voto e non chi gioca: si rivedono gli aspetti.',
  },
  'modello-ordine': {
    'in prova': 'Resta consultivo.', convalidato: 'Può scartare da solo i livelli peggiori prima di mostrarli.',
    smentito: 'Non si ascolta su questo.', peggiorato: 'Torna consultivo.',
  },
  'nostri-che-cosa': {
    'in prova': 'Le previsioni restano da verificare una per una.', convalidato: 'Si può contare su che cosa succederà.',
    smentito: 'Le previsioni non valgono il tempo di scriverle: si cambia modo di farle.', peggiorato: 'Si torna a verificarle una per una.',
  },
  'nostri-perche': {
    'in prova': 'Una lezione si usa solo dopo una conferma.', convalidato: 'Le lezioni si possono usare subito.',
    smentito: 'Una lezione si usa solo dopo una conferma, e davanti a un difetto si provano due spiegazioni diverse, non una.', peggiorato: 'Si torna alla conferma.',
  },
};

export function diagnose(game: string, { trials = 60, plays: extra = [] }: DiagnoseOptions = {}): Reading[] {
  const read = <T>(path: string): T => JSON.parse(readFileSync(join(game, path), 'utf8')) as T;
  const versions = read<{ label: string; level: Level }[]>('levels/versions.json');
  const trial = read<{ levels: { label: string; level: Level }[] } | null>('levels/trial.json')?.levels ?? [];
  const levels = new Map([...trial, ...versions].map(({ label, level }) => [label, level]));
  const byHash = new Map([...levels.values()].map((level) => [levelHash(level), level]));
  const register = read<Register>('playtests/register.json');

  const claims = new Map<Level, number[]>();
  /** Quante volte ci si aspetta di cadere a ogni passaggio, prima di riuscire. */
  const claimOf = (level: Level): number[] => {
    if (!claims.has(level)) claims.set(level, playtest(level, { seed: 99, trials }).edges.map(({ success_rate }) => ((1 - success_rate) * trials + 0.5) / (success_rate * trials + 0.5)));
    return claims.get(level)!;
  };

  const where = new Watch();
  let [replayed, broken, seen] = [0, 0, new Set<string>()];
  const watchPlay = (level: Level, places: number[]) => {
    const claim = claimOf(level);
    const bet = placesBet(claim, places.filter((place) => place < claim.length));
    where.add(bet, 1 / bet);
  };
  const watchRecord = (record: PlayRecord) => {
    if (seen.has(record.record_id)) return;
    seen.add(record.record_id);
    const level = byHash.get(record.level_hash);
    if (!level) return;
    replayed++;
    const { problem, falls } = replayPlay(level, record);
    if (problem) { broken++; return; }
    watchPlay(level, [...new Set(falls.map(({ after }) => after).filter((after) => after?.startsWith('platform_')).map((after) => Number(after!.split('_')[1])))]);
  };
  for (const play of register.plays) {
    if ('file' in play) watchRecord(read<{ record: PlayRecord }>(join('playtests', play.file)).record);
    else watchPlay(levels.get(play.label)!, play.places);
  }
  extra.forEach(watchRecord);

  const [score, model] = [new Watch(), new Watch()];
  for (const { levels: list } of register.sessions) {
    const votes = list.map(({ vote }) => vote);
    const [byScore, byModel] = [orderBet(list.map((one) => one.score), votes), orderBet(list.map(({ predicted }) => predicted), votes)];
    score.add(byScore, 1 / byScore);
    model.add(byModel, 1 / byModel);
  }

  const [what, why] = [new Watch(), new Watch()];
  for (const { kind, right } of register.claims) (kind === 'perché' ? why : what).add(rateBet(right, 0.75, 'sopra'), rateBet(right, 0.75, 'sotto'));

  const reading = (id: string, name: string, against: string, unit: Reading['unit'], watch: Watch): Reading =>
    ({ id, name, against, unit, state: watch.state, data: watch.count, left: watch.left, capital: watch.capital, rival: watch.rival, then: THEN[id]![watch.state]! });
  return [
    reading('simulato-dove', 'Il giocatore simulato sa dove si cade', 'si cade ugualmente dappertutto', ['partita', 'partite'], where),
    reading('voto-ordine', 'Il voto automatico ordina i livelli come chi gioca', 'un ordine a caso', ['prova', 'prove'], score),
    reading('modello-ordine', 'Il modello prevede quale livello piacerà di più', 'un ordine a caso', ['prova', 'prove'], model),
    reading('nostri-che-cosa', 'Prevediamo che cosa succederà', 'giusto tre volte su quattro', ['previsione', 'previsioni'], what),
    reading('nostri-perche', 'Indoviniamo il perché', 'giusto tre volte su quattro', ['spiegazione', 'spiegazioni'], why),
    {
      id: 'partite-ripetibili', name: 'Una partita rigiocata dà lo stesso risultato', against: 'nessuna eccezione ammessa', unit: ['partita', 'partite'], data: replayed, left: null, capital: 1, rival: 1,
      state: broken > 0 ? 'smentito' : replayed > 0 ? 'convalidato' : 'in prova',
      then: broken > 0 ? 'Il motore non è più ripetibile: ci si ferma e si cerca la causa, perché tutto il resto si appoggia qui.' : 'Le registrazioni si possono usare come prove.',
    },
  ];
}
