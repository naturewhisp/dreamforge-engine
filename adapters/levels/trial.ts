/**
 * Il verdetto di una prova con scaletta: due modi di vedere lo stesso livello, giocati a turno da una persona.
 * Uso: `node adapters/levels/trial.ts <cartella del gioco> <archivio delle partite>`.
 *
 * L'unità è la **coppia** di partite vicine, non la fila di spuntoni: chi gioca una partita con più attenzione migliora su
 * tutte le file insieme, e contarle una per una darebbe la vittoria a caso fino al 29% delle volte invece del 6%
 * (simulato con la dispersione delle prime sette partite). A, B, B, A… toglie l'effetto di imparare il livello giocando.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { levelHash, replayPlay } from '@dreamforge/engine-web';
import { Comparison } from '../../method/evidence.ts';
import { openGame } from '../../tools/game.ts';
import { readPlays } from '../../tools/play_files.ts';
import { crossings, type Crossing } from './margin.ts';

export interface Turn { turn: number; label: string; crossings: Crossing[] }
/** L'inclinazione si cambia e si rimette come prima in un attimo: basta 5 a 1, poi serve la rivincita (ADR-038). */
const ENOUGH = 5;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

export function compareTurns(order: string[], turns: Turn[], [first, second]: [string, string]) {
  const byTurn = new Map<number, Turn>();
  for (const turn of turns) if (!byTurn.has(turn.turn)) byTurn.set(turn.turn, turn);
  const counted = order.flatMap((label, index) => (label === first || label === second ? [index + 1] : []));
  const comparison = new Comparison();
  const differences: number[] = [];
  const odds: Record<string, number> = { [first]: 1, [second]: 1 };
  let winner: string | null = null;
  for (let index = 0; index + 1 < counted.length; index += 2) {
    const pair = [byTurn.get(counted[index]!), byTurn.get(counted[index + 1]!)];
    const [a, b] = [first, second].map((label) => pair.find((turn) => turn?.label === label)?.crossings);
    if (!a || !b) break;
    const same = a.flatMap(({ row, margin }) => { const other = b.find((one) => one.row === row); return other ? [other.margin - margin] : []; });
    if (same.length === 0) break;
    const difference = Math.round(mean(same) * 1000) / 1000;
    differences.push(difference);
    if (winner) continue;
    const { bet, against } = comparison.add(difference);
    odds[second]! *= bet;
    odds[first]! *= against;
    winner = odds[second]! >= ENOUGH ? second : odds[first]! >= ENOUGH ? first : null;
  }
  const ends = (label: string, end: Crossing['end']) => [...byTurn.values()].filter((turn) => turn.label === label).flatMap((turn) => turn.crossings).filter((crossing) => crossing.end === end).length;
  const toll = Object.fromEntries([first, second].map((label) => [label, { spuntoni: ends(label, 'spuntoni'), oltre: ends(label, 'oltre') }]));
  return { differences, odds, winner, toll, played: [...byTurn.keys()].filter((turn) => counted.includes(turn)).length, wanted: counted.length };
}

if (process.argv[1]?.endsWith('trial.ts') && process.argv[2]) {
  const [, , folder, archive] = process.argv as [string, string, string, string];
  const { trial } = openGame(folder);
  if (!trial?.order) throw new Error('questo gioco non ha una prova con una scaletta');
  const levels = new Map(trial.levels.map((entry) => [entry.label, entry]));
  const turns = readPlays(readFileSync(archive, 'utf8')).plays.flatMap((play): Turn[] => {
    if (play.trial?.trial_id !== trial.trial_id || play.record.outcome.status !== 'completed') return [];
    const entry = levels.get(play.label)!;
    const { problem } = replayPlay(entry.level, play.record);
    if (problem || levelHash(entry.level) !== play.record.level_hash) throw new Error(`${play.record.record_id}: ${problem ?? 'è un altro livello'}`);
    return [{ turn: play.trial.turn, label: play.label, crossings: crossings(entry.level, play.record) }];
  });
  const pair = [...new Set(trial.order.filter((label, index, all) => all.indexOf(label) !== all.lastIndexOf(label)))].sort() as [string, string];
  const degrees = (label: string) => `${label} (${Math.round(levels.get(label)!.tilt! * 180 / Math.PI)}°)`;
  const { differences, odds, winner, toll, played, wanted } = compareTurns(trial.order, turns, pair);
  console.log(`${trial.trial_id}: ${played} partite su ${wanted}`);
  console.log(`${degrees(pair[1])} contro ${degrees(pair[0])}, metri in più oltre gli spuntoni, coppia per coppia: ${differences.map((value) => value.toFixed(2)).join('  ') || 'ancora nessuna'}`);
  for (const label of pair) console.log(`${degrees(label)}: ${odds[label]!.toFixed(1)} a 1; presi ${toll[label]!.spuntoni}, oltre il bordo ${toll[label]!.oltre}`);
  console.log(winner ? `Più margine con ${degrees(winner)}. È un'ipotesi: serve la rivincita, e si guarda che non aumentino le cadute oltre il bordo.` : played === wanted ? 'Nessuna differenza chiara: resta la vista di oggi.' : 'Non si può ancora dire.');
}
