/**
 * Registrazione di una partita: i comandi, non i risultati. Rigiocandoli si ritrova tutto il resto,
 * e si scopre se il file è stato modificato. Gira anche nel browser: niente moduli di Node.
 */
import { RULES_VERSION, type GameState, type Input } from './simulation.ts';

export interface PlayRecord {
  schema_version: '0.1';
  record_id: string;
  level_id: string;
  level_hash: string;
  /** Regole di gioco con cui si è giocato: con altre la partita andrebbe diversamente. */
  rules_version: string;
  /** Direzione x e z, salto (0 o 1), per quanti passi. */
  inputs: [x: number, z: number, jump: number, ticks: number][];
  outcome: { status: 'completed' | 'abandoned'; ticks: number; deaths: number; collected: string[] };
}

const hundredths = (value: number): number => Math.round(value * 100) / 100 + 0;

export class PlayRecorder {
  private readonly inputs: PlayRecord['inputs'] = [];
  private readonly levelId: string;
  private readonly levelHash: string;

  constructor(levelId: string, levelHash: string) {
    this.levelId = levelId;
    this.levelHash = levelHash;
  }

  /** Registra un comando e restituisce quello da eseguire, arrotondato allo stesso modo. */
  push({ x, z, jump }: Input): Input {
    const input = { x: hundredths(x), z: hundredths(z), jump };
    const last = this.inputs.at(-1);
    if (last && last[0] === input.x && last[1] === input.z && last[2] === Number(jump)) last[3]++;
    else this.inputs.push([input.x, input.z, Number(jump), 1]);
    return input;
  }

  finish(recordId: string, { status, tick, deaths, collected }: GameState): PlayRecord {
    return {
      schema_version: '0.1', record_id: recordId, level_id: this.levelId, level_hash: this.levelHash, rules_version: RULES_VERSION, inputs: this.inputs,
      outcome: { status: status === 'completed' ? 'completed' : 'abandoned', ticks: tick, deaths, collected: [...collected] },
    };
  }
}
