/** Il quadro generale: tutto ciò che la plancia mostra, ricavato ogni volta dai file veri. Non ha una memoria sua. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { openPlan, reached } from '../../method/plan.ts';
import { openProject, readings, type Reading } from '../../method/project.ts';
import { stateOf } from '../../method/race.ts';
import { PATIENCE } from '../../method/race_state.ts';
import type { Review } from '../../agent-runtime/src/retrospect.ts';
import type { RuleSet } from '../../method/rules.ts';
import type { Phase } from '../../method/rhythm.ts';
import type { Load } from './load.ts';
import { readLibrary, type Material, type Play } from './library.ts';
import { readPreferences, type Preferences } from './preferences.ts';
import { readRoadmap, type Milestone } from './roadmap.ts';
import { readBeats, type Beat, type Jobs, type Measures, type Stage } from './supervisor.ts';
import { fold, type Indication } from './voice.ts';
import { readWork, type Work } from './work.ts';

export interface Trust { name: string; state: Reading['state']; then: string; data: string; odds: string; left: string | null }
export interface RaceView { name: string; state: string; starts: number; limit: number; closed: string | null }
export interface RuleView { says: string; state: string; because: string; refuted_if: string }
export interface Morning { at: string; because: string; /** Le domande da cui era partito. */ asks?: string[]; dreamed: string[] }
export interface StepView { name: string; aim: string; learn: string; until: string; state: 'fatta' | 'adesso' | 'dopo' }
export interface ProjectView {
  id: string;
  name: string;
  goal: string;
  /** `false` se può solo imparare: non ha un mandato. */
  creates: boolean;
  phase: Phase;
  stage: Stage | null;
  since: string | null;
  because: string | null;
  beats: Beat[];
  /** Fermo perché il computer serve ad altro: riprende da solo. */
  yielding: boolean;
  asks: string[];
  plan: StepView[];
  work: Work | null;
  mornings: Morning[];
  trust: Trust[];
  races: RaceView[];
  rules: RuleView[];
  indications: Indication[];
  materials: Omit<Material, 'path'>[];
  plays: Play[];
  /** Dove si gioca, se c'è una versione pronta. */
  game: string | null;
}
export interface Overview { at: string; /** `false` in un'istantanea: si guarda, non si comanda. */ live: boolean; preferences: Preferences; load: Load | null; roadmap: Milestone[]; projects: ProjectView[]; documents: Omit<Material, 'path'>[] }

const BEATS = 200;
const MORNINGS = 7;
const lines = <T>(file: string): T[] => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter((line) => line.trim() !== '').map((line) => JSON.parse(line) as T) : []);
const count = (value: number, [one, many]: Reading['unit']): string => `${value} ${value === 1 ? one : many}`;

export class Desk {
  readonly root: string;
  readonly folders: string[];

  constructor(root: string, folders: string[]) {
    this.root = root;
    this.folders = folders;
  }

  readonly idOf = (folder: string): string => basename(folder);
  readonly folderOf = (id: string): string => join(this.root, this.folders.find((folder) => this.idOf(folder) === id) ?? '');
  /** Il lavoro non sta nel repository: né le esecuzioni, né ciò che dice la persona. */
  readonly work = (id: string): string => join(this.root, 'runs', id);
  readonly voice = (id: string): string => join(this.work(id), 'indicazioni.jsonl');

  readonly preferences = (): Preferences => readPreferences(this.preferenceFile);
  get preferenceFile(): string { return join(this.root, 'runs', 'preferenze.json'); }

  /** `hands`: quante cose si possono fare insieme. Ogni partenza di una gara ne occupa due. */
  jobs(id: string, extra: string[] = [], hands = 2): Jobs {
    const folder = this.folderOf(id);
    const node = (script: string, ...args: string[]) => [process.execPath, '--disable-warning=ExperimentalWarning', join(this.root, script), ...args];
    const [concept, mandate] = [join(folder, 'concept.json'), join(folder, 'mandate.json')];
    const project = openProject(folder);
    const saved = join(folder, 'playtests');
    const pairs = Math.max(1, Math.floor(hands / 2));
    const archives = existsSync(saved) ? readdirSync(saved).filter((name) => name.endsWith('.jsonl')).map((name) => join(saved, name)) : [];
    return {
      day: existsSync(concept) && existsSync(mandate) ? node('agent-runtime/src/studio.ts', '--concept', concept, '--mandate', mandate, '--out', this.work(id), ...extra) : null,
      night: [
        ...(existsSync(join(this.work(id), 'studio.sqlite')) ? [{ stage: 'rivivere' as const, command: node('agent-runtime/src/retrospect.ts', '--out', this.work(id)) }] : []),
        ...(project.collect ? [{ stage: 'rivivere' as const, command: node('method/cli.ts', folder, '--collect', ...archives) }] : []),
        ...(project.races.some((race) => !race.closed && stateOf(folder, race).state === 'in corso') ? [{ stage: 'variare' as const, command: node('method/race.ts', folder, '--starts', String(Math.max(2, pairs)), '--jobs', String(pairs)) }] : []),
      ],
    };
  }

  measure(id: string): Measures {
    const folder = this.folderOf(id);
    const work = readWork(this.work(id));
    const known = lines(join(folder, 'evidence.jsonl')).length + lines(join(folder, 'races.jsonl')).length + this.reviews(id).length;
    return { known, surprises: (work?.parked ?? 0) + fold(this.voice(id)).length + readLibrary([{ folder, group: '' }]).plays.length, impasse: work?.impasse ?? null, scores: this.scores(work) };
  }

  private readonly reviews = (id: string): Review[] => lines<Review>(join(this.work(id), 'lezioni.jsonl'));

  /** Le misure con cui il piano dice quando finisce una fase. */
  private scores(work: Work | null): Record<string, number> {
    const last = work?.versions.at(-1);
    return last ? { level_score: last.total } : {};
  }

  /** Minuti concessi dal mandato a ogni apprendimento. */
  budget(id: string): number {
    const mandate = join(this.folderOf(id), 'mandate.json');
    return existsSync(mandate) ? (JSON.parse(readFileSync(mandate, 'utf8')) as { dream_budget: { wall_clock_minutes: number } }).dream_budget.wall_clock_minutes : 120;
  }

  private steps(place: string, work: Work | null): StepView[] {
    const steps = openPlan(place);
    // Una fase senza misura la giudica una persona: il motore non può dirla finita, nemmeno a lavoro concluso.
    const done = reached(steps, this.scores(work));
    return steps.map(({ name, aim, learn, until }, index) => ({ name, aim, learn, until: until ? `Finisce a voto ${Math.round(until.min * 100)}` : 'La giudica una persona', state: index < done ? 'fatta' : index === done ? 'adesso' : 'dopo' }));
  }

  /** Che cosa si sapeva prima di imparare. */
  remember(id: string): Memory {
    const project = openProject(this.folderOf(id));
    return {
      reviews: this.reviews(id).length, evidence: lines(join(project.folder, project.evidence)).length, trust: Object.fromEntries(readings(project).map(({ name, state }) => [name, state])),
      races: Object.fromEntries(project.races.map((race) => { const { state, starts } = stateOf(project.folder, race); return [race.name, `${state} dopo ${starts} partenze`]; })),
    };
  }

  dreamed(id: string, before: Memory): string[] {
    const now = this.remember(id);
    const fresh = now.evidence - before.evidence;
    return [
      ...this.reviews(id).slice(before.reviews).flatMap(({ lessons }) => lessons.map(({ says }) => says)),
      ...(fresh > 0 ? [`${fresh} prove nuove, ricavate dalle partite`] : []),
      ...Object.entries(now.trust).filter(([name, state]) => before.trust[name] !== state).map(([name, state]) => `«${name}»: ora è ${state}`),
      ...Object.entries(now.races).filter(([name, state]) => before.races[name] !== state).map(([name, state]) => `Gara «${name}»: ${state}`),
    ];
  }

  private shelves(id: string) {
    return [{ folder: this.folderOf(id), group: 'progetto' }, { folder: this.work(id), group: 'lavoro' }];
  }

  materials(): Material[] {
    return [...readLibrary([{ folder: join(this.root, 'docs'), group: 'studio' }]).items, ...this.folders.flatMap((folder) => readLibrary(this.shelves(this.idOf(folder))).items)];
  }

  project(folder: string): ProjectView {
    const id = this.idOf(folder);
    const place = this.folderOf(id);
    const project = openProject(place);
    const beats = readBeats(this.work(id));
    const last = beats.at(-1);
    const rulesFile = join(place, 'rules.json');
    const set = existsSync(rulesFile) ? JSON.parse(readFileSync(rulesFile, 'utf8')) as RuleSet : null;
    const library = readLibrary(this.shelves(id));
    const work = readWork(this.work(id));
    const since = beats.findLastIndex(({ phase }, index) => phase !== last?.phase && index < beats.length) + 1;
    return {
      id, name: project.project, goal: set?.charter?.['goal'] ?? '', creates: this.jobs(id).day !== null,
      phase: last?.phase ?? 'riposo', stage: last?.stage ?? null, since: beats[since]?.at ?? null, because: beats.slice(since).findLast(({ because }) => because)?.because ?? null,
      beats: beats.slice(-BEATS), yielding: last?.by === 'carico', asks: last?.phase === 'apprendimento' ? beats.findLast(({ asks }) => asks)?.asks ?? [] : [],
      work, plan: this.steps(place, work), mornings: lines<Morning>(join(this.work(id), 'risvegli.jsonl')).slice(-MORNINGS).reverse(),
      trust: readings(project).map(({ name, state, then, data, unit, left, capital, rival, bet }) => ({
        name, state, then, data: count(data, unit), left: left ? count(left, unit) : null,
        odds: bet === 'regola' ? 'nessuna eccezione' : `${Math.max(capital, rival) >= 1000 ? 'oltre 1000' : Math.max(capital, rival).toLocaleString('it', { maximumFractionDigits: 1 })} a 1 ${capital >= rival ? 'a favore' : 'contro'}`,
      })),
      races: project.races.map((race) => { const { state, starts } = stateOf(place, race); return { name: race.name, state, starts, limit: PATIENCE, closed: race.closed ?? null }; }),
      rules: (set?.rules ?? []).map(({ says, state, because, refuted_if }) => ({ says, state, because, refuted_if })),
      indications: fold(this.voice(id)), materials: library.items.map(({ path: _, ...item }) => item), plays: library.plays, game: library.game ? `gioco/${id}/index.html` : null,
    };
  }

  overview(live: boolean, load: Load | null = null): Overview {
    return {
      at: new Date().toISOString(), live, preferences: this.preferences(), load, roadmap: readRoadmap(readFileSync(join(this.root, 'docs/02_roadmap_implementazione_agent_native_graphics_engine.md'), 'utf8')),
      projects: this.folders.map((folder) => this.project(folder)), documents: readLibrary([{ folder: join(this.root, 'docs'), group: 'studio' }]).items.map(({ path: _, ...item }) => item),
    };
  }
}
export interface Memory { reviews: number; evidence: number; trust: Record<string, string>; races: Record<string, string> }
