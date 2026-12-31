/**
 * Traduce le prove di un gioco di livelli nel diario del metodo: partite, prove di confronto, previsioni.
 * Uso: `node adapters/levels/collect.ts <cartella del gioco> [archivio delle partite]...`. Rifarlo non fa danni.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { levelHash, playtest, replayPlay, type Level, type PlayRecord } from '@dreamforge/engine-web';
import { appendEvidence, knownEvidence, type Evidence } from '../../method/project.ts';
import { readPlays } from '../../tools/play_files.ts';

interface Register {
  plays: ({ play: string; label: string; places: number[] } | { play: string; file: string })[];
  sessions: { session: string; levels: { label: string; vote: number; predicted: number; score: number }[] }[];
  claims: { kind: 'che cosa' | 'perché'; said: string; right: boolean }[];
}
const TRIALS = 60;

/** `known` dice se una prova è già nel diario: rigiocarla e simularla da capo darebbe la stessa riga. */
export function gather(game: string, archives: string[] = [], trials = TRIALS, known: (instrument: string, source: string) => boolean = () => false): Evidence[] {
  const read = <T>(path: string): T => JSON.parse(readFileSync(join(game, path), 'utf8')) as T;
  const versions = read<{ label: string; level: Level }[]>('levels/versions.json');
  const trial = existsSync(join(game, 'levels/trial.json')) ? read<{ levels: { label: string; level: Level }[] }>('levels/trial.json').levels : [];
  const levels = new Map([...trial, ...versions].map(({ label, level }) => [label, level]));
  const byHash = new Map([...levels.values()].map((level) => [levelHash(level), level]));
  const { plays, sessions, claims } = read<Register>('playtests/register.json');

  const simulated = new Map<Level, Record<string, number>>();
  /** Quante volte il giocatore simulato si aspetta di cadere a ogni passaggio, prima di riuscire. */
  const expected = (level: Level): Record<string, number> => {
    if (!simulated.has(level)) {
      const odds = (success: number) => Math.round((((1 - success) * trials + 0.5) / (success * trials + 0.5)) * 1000) / 1000;
      simulated.set(level, Object.fromEntries(playtest(level, { seed: 99, trials }).edges.map(({ from, success_rate }) => [from, odds(success_rate)])));
    }
    return simulated.get(level)!;
  };
  const roof = (index: number) => `platform_${String(index).padStart(2, '0')}`;
  const evidence: Evidence[] = [];
  const replayed = (record: PlayRecord) => {
    const level = byHash.get(record.level_hash);
    if (!level || (known('ripetibile', record.record_id) && known('simulato-dove', record.record_id))) return;
    const { problem, falls } = replayPlay(level, record);
    evidence.push({ instrument: 'ripetibile', source: record.record_id, ok: problem === null });
    const happened = [...new Set(falls.map(({ after }) => after))].filter((after): after is string => after !== null);
    if (problem === null) evidence.push({ instrument: 'simulato-dove', source: record.record_id, places: expected(level), happened });
  };
  for (const play of plays) {
    if ('file' in play) replayed(read<{ record: PlayRecord }>(join('playtests', play.file)).record);
    else if (!known('simulato-dove', play.play)) evidence.push({ instrument: 'simulato-dove', source: play.play, places: expected(levels.get(play.label)!), happened: play.places.map(roof) });
  }
  for (const file of archives) readPlays(readFileSync(file, 'utf8')).records.forEach(replayed);
  for (const { session, levels: list } of sessions) {
    const pick = (field: 'vote' | 'predicted' | 'score') => Object.fromEntries(list.map((one) => [one.label, one[field]]));
    evidence.push({ instrument: 'voto-ordine', source: session, guess: pick('score'), truth: pick('vote') }, { instrument: 'modello-ordine', source: session, guess: pick('predicted'), truth: pick('vote') });
  }
  for (const { kind, said, right } of claims) evidence.push({ instrument: kind === 'perché' ? 'perche' : 'che-cosa', source: said, right });
  return evidence;
}

if (process.argv[1]?.endsWith('collect.ts') && process.argv[2]) {
  const [, , game, ...archives] = process.argv;
  console.log(`${appendEvidence(game!, gather(game!, archives, TRIALS, knownEvidence(game!)))} prove nuove nel diario di ${game}`);
}
