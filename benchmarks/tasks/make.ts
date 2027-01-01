/**
 * Fabbrica i compiti fissi di M2. Si parte da un livello buono e lo si guasta in un modo preciso: così una soluzione
 * esiste di sicuro, ed è il livello di prima. Ogni compito si controlla subito: il guasto si vede, chi non fa niente
 * non passa, la soluzione nota sì. Un guasto che non supera l'esame si scarta e se ne prova un altro.
 */
import { applyLevelDelta, levelHash, type Aspect, type GameConcept, type Level, type LevelDelta, type Vec3 } from '@dreamforge/engine-web';
import { compile, LEVEL_AREA, type Blueprint, type Step } from '../../agent-runtime/src/blueprint.ts';
import { diffLevels } from '../../agent-runtime/src/diff.ts';
import { engineEvaluate, type Defect, type Summary } from '../../agent-runtime/src/kernel/evaluate.ts';
import { MockDesigner } from '../../agent-runtime/src/mock_designer.ts';
import { improve, judge, MIN_GAIN, type Judgement } from '../../agent-runtime/src/ratchet.ts';

/** Quanto si può perdere in un aspetto: il valore che ha vinto la prima gara (ADR-035). */
export const TOLERANCE = 0.1;
export const MAX_ENTITIES = 60;
const GOOD = 0.8;
const evaluateWith = engineEvaluate({ trials: 16 });

export type Kind = 'non si finisce' | 'vicolo cieco' | 'difetto' | 'troppo facile' | 'troppo difficile' | 'monotono' | 'troppo corto' | 'senza premi' | 'non si vede';
export interface Task {
  task_id: string;
  kind: Kind;
  goal: string;
  focus: Aspect;
  concept: GameConcept;
  broken: Blueprint;
  /** Un oggetto spostato dopo aver composto il livello: il progetto compatto non sa descrivere un difetto. */
  moved: { entity_id: string; by: Vec3 } | null;
  good: Blueprint;
}

const KINDS: Record<Kind, { goal: string; focus: Aspect }> = {
  'non si finisce': { goal: 'Rendere raggiungibile il traguardo', focus: 'difficulty' },
  'vicolo cieco': { goal: 'Togliere il punto da cui non si torna indietro', focus: 'exploration' },
  difetto: { goal: 'Correggere l’oggetto fuori posto', focus: 'readability' },
  'troppo facile': { goal: 'Far crescere la difficoltà come chiede il concept', focus: 'difficulty' },
  'troppo difficile': { goal: 'Riportare la difficoltà a quella chiesta dal concept', focus: 'difficulty' },
  monotono: { goal: 'Rendere i passaggi diversi tra loro', focus: 'variety' },
  'troppo corto': { goal: 'Avvicinare la durata a quella chiesta dal concept', focus: 'pacing' },
  'senza premi': { goal: 'Aggiungere deviazioni che premiano', focus: 'exploration' },
  'non si vede': { goal: 'Far vedere la meta successiva quando si atterra', focus: 'readability' },
};
/** Dieci compiti per gruppo: ogni specie c'è, e il difetto geometrico c'è due volte. */
export const MIX: [Kind[], Kind[]] = [['non si finisce', 'difetto', 'troppo facile', 'monotono', 'senza premi'], ['vicolo cieco', 'difetto', 'troppo difficile', 'troppo corto', 'non si vede']];

type Broken = Pick<Task, 'broken' | 'moved'>;
/** Tutti i modi di fare quel guasto, dal più al meno naturale. */
function breakages(kind: Kind, good: Blueprint): Broken[] {
  const change = (edit: (steps: Step[]) => void): Broken => { const broken = structuredClone(good); edit(broken.steps); return { broken, moved: null }; };
  const middle = good.steps.map((_, index) => index).slice(1, -1).sort((a, b) => Math.abs(a - good.steps.length / 2) - Math.abs(b - good.steps.length / 2));
  switch (kind) {
    case 'non si finisce': return middle.map((at) => change((steps) => { Object.assign(steps[at]!, { gap: 7.5, travel: 0 }); }));
    case 'vicolo cieco': return ([[1.2, -3.2], [2.2, -4], [0.8, -2.8]] as const).flatMap(([gap, rise]) => middle.flatMap((at) => ([1, -1] as const).map((side) => change((steps) => { Object.assign(steps[at]!, { travel: 0, detour: { side, gap, rise } }); }))));
    case 'difetto': return good.steps.flatMap(({ hazard }, index) => (hazard ? [{ broken: structuredClone(good), moved: { entity_id: `hazard_${String(index + 1).padStart(2, '0')}`, by: [0, 0.9, 0] as Vec3 } }] : []));
    case 'troppo facile': return [1, 1.4, 1.8].map((gap) => change((steps) => { for (const step of steps) Object.assign(step, { gap, rise: 0, hazard: false }); }));
    case 'troppo difficile': return [0.9, 0.7, 0.5].map((more) => change((steps) => { for (const step of steps) step.gap = Math.min(4.6, Math.round((step.gap + more) * 100) / 100); }));
    case 'monotono': return [2.2, 1.8, 2.8].map((gap) => change((steps) => { for (const step of steps) Object.assign(step, { direction: 0, gap, rise: 0, width: 4.5, depth: 4.5, hazard: false, travel: 0 }); }));
    case 'troppo corto': return [0.45, 0.55, 0.65, 0.5, 0.6, 0.35, 0.7].map((share) => change((steps) => { steps.splice(Math.ceil(steps.length * share)); Object.assign(steps.at(-1)!, { travel: 0 }); }));
    case 'senza premi': return [change((steps) => { for (const step of steps) step.detour = null; })];
    // Una svolta secca lascia la meta alle spalle della telecamera. Il resto del percorso gira insieme, così non si accavalla.
    // Una scala a zigzag: a ogni svolta la meta dopo resta alle spalle della telecamera, e salendo non si taglia l'angolo.
    case 'non si vede': return [3, 2, 4].flatMap((every) => [3, 5].flatMap((turn) => [true, false].map((prizes) => change((steps) => {
      steps.forEach((step, index) => {
        step.direction = Math.floor(index / every) % 2 === 0 ? 0 : turn;
        Object.assign(step, { gap: 2.2, travel: 0, rise: 1.1, width: 6, depth: 6, hazard: false, ...(prizes ? {} : { detour: null }) });
      });
    }))));
  }
}

const levelOf = (task_id: string, blueprint: Blueprint, concept: GameConcept): Level => compile(blueprint, concept, task_id, LEVEL_AREA);
export const solution = ({ task_id, good, concept }: Task): Level => levelOf(task_id, good, concept);
export function startingLevel({ task_id, broken, moved, concept }: Task): Level {
  const level = levelOf(task_id, broken, concept);
  const entity = moved && level.scene.entities.find(({ id }) => id === moved.entity_id);
  if (moved && !entity) throw new Error(`${task_id}: ${moved.entity_id} non c'è`);
  if (moved) entity!.transform.position = entity!.transform.position.map((value, axis) => Math.round((value + moved.by[axis]!) * 1000) / 1000) as Vec3;
  return level;
}

export interface Opened { level: Level; defect: Defect | null; start: Summary }
/** Il punto di partenza con la sua misura: ciò che riceve chi deve lavorare. */
export function openTask(task: Task): Opened {
  const level = startingLevel(task);
  const start = evaluateWith({ level, base: level, concept: task.concept, max_entities: MAX_ENTITIES, defect: null, current: null });
  return { level, defect: start.inherited[0] ?? null, start };
}
export interface Checked extends Judgement { problem: string | null; summary: Summary | null }
/** Giudica una proposta con le regole del kernel: schema, verificatore, giocatore simulato, Q1-Q4. */
export function check(task: Task, { level, defect, start }: Opened, delta: LevelDelta): Checked {
  const applied = applyLevelDelta(level, delta);
  if (!applied.ok) return { accepted: false, rule: 'Q2_blocked', problem: applied.error.message, summary: null };
  const summary = evaluateWith({ level: applied.level, base: level, concept: task.concept, max_entities: MAX_ENTITIES, defect, current: start });
  return { ...judge(start, summary, start.aspects, { gain: defect ? 0 : MIN_GAIN, tolerance: TOLERANCE }), problem: null, summary };
}
export const deltaTo = (from: Level, to: Level, name: string): LevelDelta => ({
  schema_version: '0.1', delta_id: name, level_id: from.level_id, base_state_hash: levelHash(from), extends_attempt_id: null,
  author: { role: 'architect', model_profile_id: 'mock', prompt_version_id: 'nota' }, intent: 'La soluzione nota', ...diffLevels(from, to),
});

/** Perché un compito non si può usare, o `null`. */
export function taskProblem(task: Task): string | null {
  const opened = openTask(task);
  const { start, level } = opened;
  const wanted = KINDS[task.kind];
  const finishing = task.kind === 'non si finisce' || task.kind === 'vicolo cieco';
  if (finishing !== start.blocked_by.length > 0) return finishing ? 'il livello guasto si finisce lo stesso' : `bloccato: ${start.blocked_by[0]}`;
  if (task.kind === 'vicolo cieco' && !start.blocked_by[0]!.startsWith('vicolo cieco')) return start.blocked_by[0]!;
  if (task.kind === 'non si finisce' && !start.blocked_by[0]!.includes('non è raggiungibile')) return start.blocked_by[0]!;
  if (start.inherited.length !== (task.kind === 'difetto' ? 1 : 0)) return `${start.inherited.length} difetti`;
  const solved = check(task, opened, deltaTo(level, solution(task), 'delta_nota'));
  if (!solved.accepted) return `la soluzione nota non passa: ${solved.rule} ${solved.problem ?? ''}`;
  if (!finishing && task.kind !== 'difetto' && solved.summary!.aspects[wanted.focus] - start.aspects[wanted.focus] < 0.15) return 'il guasto si vede troppo poco';
  return null;
}

/** Un livello buono per quel concept, con gli ingredienti che servono ai guasti. */
function goodLevel(concept: GameConcept, seed: number): Blueprint | null {
  const designer = new MockDesigner(concept, seed);
  const { champion, evaluation } = improve<Blueprint, Summary>({
    initial: MockDesigner.naive(seed), maxIterations: 90, patience: 40, tolerance: 0.2,
    evaluate: (blueprint) => { const level = levelOf('bozza', blueprint, concept); return evaluateWith({ level, base: level, concept, max_entities: MAX_ENTITIES, defect: null, current: null }); },
    propose: (blueprint, { focus, evaluation: card }) => designer.propose(blueprint, focus as Aspect, card),
  });
  const { steps } = champion;
  return evaluation.total >= GOOD && evaluation.blocked_by.length === 0 && evaluation.inherited.length === 0 && steps.some(({ hazard }) => hazard) && steps.some(({ detour }) => detour) ? champion : null;
}

/** Cinque compiti dallo stesso livello buono. Il seme decide tutto: lo stesso seme dà gli stessi compiti. */
export function makeTasks(prefix: string, concept: GameConcept, kinds: Kind[], seed: number, log: (line: string) => void = () => {}): Task[] {
  for (let attempt = 0; attempt < 12; attempt++) {
    const good = goodLevel(concept, seed + attempt * 7919);
    if (!good) { log(`${concept.title}: livello di partenza ${attempt + 1} non abbastanza buono`); continue; }
    const tasks: Task[] = [];
    for (const kind of kinds) {
      const named = (one: Broken): Task => ({ task_id: `${prefix}_${concept.concept_id.replace('concept_', '')}_${kinds.indexOf(kind) + 1}`, kind, ...KINDS[kind], concept, ...one, good });
      const fit = breakages(kind, good).map(named).find((task) => taskProblem(task) === null);
      if (!fit) { log(`${concept.title}: nessun modo di fare «${kind}» con il livello ${attempt + 1}`); break; }
      tasks.push(fit);
    }
    if (tasks.length === kinds.length) return tasks;
  }
  throw new Error(`${concept.title}: nessun livello adatto in 12 tentativi`);
}
