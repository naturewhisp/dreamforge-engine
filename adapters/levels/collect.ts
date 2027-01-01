/**
 * Traduce le prove di un gioco di livelli nel diario del metodo: partite, prove di confronto, previsioni.
 * Uso: `node adapters/levels/collect.ts <cartella del gioco> [archivio delle partite]...`. Rifarlo non fa danni.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { levelHash, play, replayPlay, type Level, type PlayRecord } from '@dreamforge/engine-web';
import { appendEvidence, knownEvidence, type Evidence } from '../../method/project.ts';
import { profileOf } from '../../tools/play_alone.ts';
import { readPlays } from '../../tools/play_files.ts';

interface Register {
  plays: ({ play: string; label: string; places: number[] } | { play: string; file: string })[];
  sessions: { session: string; levels: { label: string; vote: number; predicted: number; score: number }[] }[];
  claims: { kind: 'che cosa' | 'perché'; said: string; right: boolean }[];
}
/** La versione dello strumento «dove si cade» che gioca con limiti umani. La prima, senza vista, è stata smentita. */
const PLAYER = 2;
/** Quante partite gioca il giocatore con limiti umani per dire dove si cade. */
const ALONE = 30;

/** `known` dice se una prova è già nel diario: rigiocarla e simularla da capo darebbe la stessa riga. */
export function gather(game: string, archives: string[] = [], alone = ALONE, known: (instrument: string, source: string) => boolean = () => false): Evidence[] {
  const read = <T>(path: string): T => JSON.parse(readFileSync(join(game, path), 'utf8')) as T;
  const versions = read<{ label: string; level: Level }[]>('levels/versions.json');
  const trial = existsSync(join(game, 'levels/trial.json')) ? read<{ levels: { label: string; level: Level }[] }>('levels/trial.json').levels : [];
  const levels = new Map([...trial, ...versions].map(({ label, level }) => [label, level]));
  const byHash = new Map([...levels.values()].map((level) => [levelHash(level), level]));
  const { plays, sessions, claims } = read<Register>('playtests/register.json');

  const simulated = new Map<string, Record<string, number>>();
  // Le partite usate per tarare il giocatore non possono anche giudicarlo.
  const own = join(game, 'player.json');
  const calibration = existsSync(own) ? read<{ calibrated_on: string }>('player.json').calibrated_on : null;
  const taught = new Set(calibration ? readPlays(readFileSync(join(game, calibration), 'utf8')).records.map(({ record_id }) => record_id) : []);
  /** Quante volte per partita il giocatore con limiti umani cade da ogni superficie. Mezza caduta sparsa ovunque: nessuno può dire «mai». */
  const expected = (level: Level, tilt?: number): Record<string, number> => {
    const view = `${levelHash(level)} ${tilt ?? 'di oggi'}`;
    if (!simulated.has(view)) {
      const profile = profileOf(game, 'gioco');
      const falls = Array.from({ length: alone }, (_, index) => play(level, { ...profile, seed: 5001 + index, ...(tilt === undefined ? {} : { tilt }) }).falls).flat();
      const places = level.scene.entities.filter(({ semantic_class }) => semantic_class === 'platform').map(({ id }) => id);
      simulated.set(view, Object.fromEntries(places.map((place) => [place, Math.round(((falls.filter((fall) => fall === place).length + 0.5) / alone) * 1000) / 1000])));
    }
    return simulated.get(view)!;
  };
  const evidence: Evidence[] = [];
  const replayed = (record: PlayRecord, tilt?: number) => {
    const level = byHash.get(record.level_hash);
    const judges = calibration !== null && !taught.has(record.record_id) && !known('simulato-dove', record.record_id);
    if (!level || (known('ripetibile', record.record_id) && !judges)) return;
    const { problem, falls } = replayPlay(level, record);
    evidence.push({ instrument: 'ripetibile', source: record.record_id, ok: problem === null });
    const happened = [...new Set(falls.map(({ after }) => after))].filter((after): after is string => after !== null);
    if (problem === null && judges) evidence.push({ instrument: 'simulato-dove', source: record.record_id, version: PLAYER, places: expected(level, tilt), happened });
  };
  // Le partite raccontate a voce e quelle dei piloti sono di prima della taratura: provano solo che si rigiocano.
  for (const one of plays) if ('file' in one) { const { record } = read<{ record: PlayRecord }>(join('playtests', one.file)); taught.add(record.record_id); replayed(record); }
  for (const file of archives) {
    const { records, plays: archived } = readPlays(readFileSync(file, 'utf8'));
    // Dove si cade dipende da quanto si guarda dall'alto: si prevede con la vista che aveva chi giocava.
    const tilts = new Map(archived.map(({ record, gaze }) => [record.record_id, gaze?.tilt]));
    for (const record of records) replayed(record, tilts.get(record.record_id));
  }
  for (const { session, levels: list } of sessions) {
    const pick = (field: 'vote' | 'predicted' | 'score') => Object.fromEntries(list.map((one) => [one.label, one[field]]));
    evidence.push({ instrument: 'voto-ordine', source: session, guess: pick('score'), truth: pick('vote') }, { instrument: 'modello-ordine', source: session, guess: pick('predicted'), truth: pick('vote') });
  }
  for (const { kind, said, right } of claims) evidence.push({ instrument: kind === 'perché' ? 'perche' : 'che-cosa', source: said, right });
  return evidence;
}

if (process.argv[1]?.endsWith('collect.ts') && process.argv[2]) {
  const [, , game, ...archives] = process.argv;
  console.log(`${appendEvidence(game!, gather(game!, archives, ALONE, knownEvidence(game!)))} prove nuove nel diario di ${game}`);
}
