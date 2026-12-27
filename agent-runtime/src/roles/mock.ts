/** Ruoli simulati: regole e scelte ripetibili al posto del modello. Non ricordano nulla tra una chiamata e l'altra. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@dreamforge/engine-web/render';
import { ASPECTS, levelHash, type Aspect, type CritiqueReport, type LevelDelta } from '@dreamforge/engine-web';
import { compile, decompile } from '../blueprint.ts';
import { diffLevels } from '../diff.ts';
import { MockDesigner } from '../mock_designer.ts';
import type { ArchitectRequest, Critic, CriticRequest, Director } from './types.ts';

const LABELS: Record<Aspect, string> = { difficulty: 'la curva di difficoltà', variety: 'la varietà', pacing: 'il ritmo', exploration: 'le deviazioni', readability: 'la leggibilità' };

export function mockArchitect({ level, concept, focus, boldness, playtest, seed, serial }: ArchitectRequest): LevelDelta {
  const designer = new MockDesigner(concept, mix(seed, serial));
  let blueprint = decompile(level);
  for (let change = 0; change < boldness; change++) blueprint = designer.propose(blueprint, focus, { playtest });
  const target = compile(blueprint, concept, level.level_id, level.scene.bounds);
  return {
    schema_version: '0.1', delta_id: `delta_${serial}`, level_id: level.level_id, base_state_hash: levelHash(level), extends_attempt_id: null,
    author: { role: 'architect', model_profile_id: 'mock', prompt_version_id: 'architect_mock' }, intent: `Migliorare ${LABELS[focus]}`, ...diffLevels(level, target),
  };
}

/** Un numero ben distribuito da seme e contatore: semi vicini non devono dare scelte simili. */
function mix(seed: number, serial: number): number {
  let value = (seed * 0x9e3779b1 + serial * 0x85ebca6b) >>> 0;
  value = Math.imul(value ^ (value >>> 15), 0x2c1b3c6d) >>> 0;
  value = Math.imul(value ^ (value >>> 12), 0x297a2d39) >>> 0;
  return (value ^ (value >>> 15)) >>> 0;
}

export type Verdict = 'approve' | 'low' | 'medium' | 'high';

export const critique = (request: CriticRequest, verdict: Verdict): CritiqueReport => ({
  schema_version: '0.1', critique_id: `crit_${request.attempt_id}`, snapshot_id: `snap_${request.attempt_id}`,
  author: { role: 'critic', model_profile_id: 'mock', prompt_version_id: 'critic_mock' }, verdict: verdict === 'approve' ? 'approve' : 'reject',
  findings: verdict === 'approve' ? [] : [{ aspect: 'intent_match', severity: verdict, entity_ids: [], view: 'cam_main', observation: 'Rilievo simulato', suggestion: 'Nessuna, è una prova' }],
});

/** Apre ogni immagine dello snapshot e si accerta che non sia vuota. Restituisce quante ne ha aperte. */
export function openedImages({ snapshot, directory }: Pick<CriticRequest, 'snapshot' | 'directory'>): number {
  const files = snapshot?.views.flatMap(({ files: { rgb, depth, entity_id } }) => [rgb, depth, entity_id]) ?? [];
  for (const file of files) {
    const { data } = decodePng(readFileSync(join(directory!, file)));
    if (data.every((value) => value === data[0])) throw new Error(`immagine vuota: ${file}`);
  }
  return files.length;
}

/** Critic simulato: risponde ciò che gli si dice. Senza istruzioni approva sempre, perché non sa giudicare. */
export const mockCritic = (decide: (request: CriticRequest) => Verdict = () => 'approve'): Critic => (request) => critique(request, decide(request));

const STRATEGIES: Record<string, { boldness: number; about: string }> = {
  weakest: { boldness: 1, about: 'Una modifica piccola all’aspetto più debole' },
  bold: { boldness: 3, about: 'Tre modifiche insieme, per uscire da un massimo locale' },
  rotate: { boldness: 2, about: 'Un aspetto a turno, qualunque sia il voto' },
};
const ORDER = Object.keys(STRATEGIES);

export const mockDirector: Director = {
  nextTask({ current, strategy, tasks_opened, parked_in_row }) {
    const ranking = [...ASPECTS].sort((a, b) => current.aspects[a] - current.aspects[b]).filter((aspect, index) => index === 0 || current.aspects[aspect] < 1);
    const focus = strategy === 'rotate' ? ASPECTS[tasks_opened % ASPECTS.length]! : ranking[parked_in_row % ranking.length]!;
    return { goal: `Migliorare ${LABELS[focus]}`, focus, boldness: STRATEGIES[strategy]?.boldness ?? 1 };
  },
  changeStrategy({ strategy }) {
    const next = ORDER[(ORDER.indexOf(strategy) + 1) % ORDER.length]!;
    return { strategy: next, discarded: ORDER.filter((name) => name !== next).map((name) => STRATEGIES[name]!.about), rationale: STRATEGIES[next]!.about };
  },
};
