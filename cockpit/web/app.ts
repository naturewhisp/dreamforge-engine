/** La pagina della plancia. Mostra ciò che dicono i registri e manda gli ordini; non decide e non ricorda niente di suo. */
import { marked } from 'marked';
import type { Material } from '../src/library.ts';
import type { Overview, ProjectView } from '../src/overview.ts';
import type { Pace, Preferences } from '../src/preferences.ts';
import type { Indication, Kind } from '../src/voice.ts';
import type { Who } from '../src/work.ts';
import { curve, hypnogram } from './draw.ts';

type Child = Node | string | null | undefined | false;
type Props = Record<string, string | number | boolean | EventListener | undefined>;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === false) continue;
    if (typeof value === 'function') node.addEventListener(name, value);
    else node.setAttribute(name, value === true ? '' : String(value));
  }
  node.append(...children.filter((child): child is Node | string => child !== null && child !== undefined && child !== false));
  return node;
}
const $ = (id: string) => document.getElementById(id)!;
const time = (at: string) => new Date(at).toLocaleTimeString('it', { hour: '2-digit', minute: '2-digit' });
const day = (at: string) => new Date(at).toLocaleDateString('it', { day: 'numeric', month: 'long' });
const when = (at: string) => (new Date(at).toDateString() === new Date().toDateString() ? `oggi alle ${time(at)}` : `${day(at)} alle ${time(at)}`);
const num = (value: number, digits = 0) => value.toLocaleString('it', { maximumFractionDigits: digits });
const lasting = (minutes: number) => (minutes < 60 ? `${num(minutes)} min` : `${num(Math.floor(minutes / 60))} h ${num(minutes % 60)} min`);

const TABS = [['adesso', 'Adesso'], ['strada', 'Strada'], ['filmati', 'Filmati'], ['scritti', 'Scritti'], ['sapere', 'Sapere'], ['parla', 'Parla']] as const;
type Tab = (typeof TABS)[number][0];
const ACTORS: Record<Who, string> = { director: 'Il Director', architect: 'L’Architect', verificatore: 'Il Verificatore', critic: 'Il Critic', kernel: 'Il kernel' };
const NAMES: Record<Who, string> = { director: 'Director', architect: 'Architect', verificatore: 'Verificatore', critic: 'Critic', kernel: 'Kernel' };
const JOBS: Record<string, string> = { director: 'sceglie che cosa fare', architect: 'progetta le modifiche', verificatore: 'gioca e misura', critic: 'guarda il risultato', dreamer: 'ripensa a ciò che si è fatto, quando lo studio impara' };
const LESSONS = { rivivere: 'Rigioca le partite e cerca che cosa non aveva previsto.', variare: 'Cambia una cosa alla volta e misura che cosa succede.', immaginare: 'Prova soluzioni mai viste.', risveglio: 'Mette in ordine ciò che ha imparato.' };

let data: Overview | null = null;
let problem: string | null = null;
let busy = false;
let doc: { id: string; title: string; text: string } | null = null;
const remembered = (() => { try { return JSON.parse(localStorage.getItem('plancia') ?? '{}') as { project?: string; tab?: Tab }; } catch { return {}; } })();
let tab: Tab = TABS.some(([id]) => id === remembered.tab) ? remembered.tab! : 'adesso';
let chosen: string | undefined = remembered.project;
const remember = () => { try { localStorage.setItem('plancia', JSON.stringify({ project: chosen, tab })); } catch { /* si ricomincia dalla prima scheda */ } };
const project = (): ProjectView => data!.projects.find(({ id }) => id === chosen) ?? data!.projects[0]!;

/** Chi ospita un'istantanea può offrire un archivio: allora si parla alla squadra anche da lì. */
interface Database { doc(path: string): { set(data: object): Promise<void> }; collection(path: string): { get(): Promise<{ docs: { data(): unknown }[] }> } }
type Left = Indication & { project: string };
let archive: Database | null = null;
let left: Left[] = [];

async function order(name: string, body: object): Promise<boolean> {
  busy = true;
  paint();
  try {
    const reply = await fetch(`do/${name}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ project: project().id, ...body }) });
    problem = reply.ok ? null : (await reply.json() as { problem: string }).problem;
  } catch {
    problem = 'La plancia non risponde: controlla che sia aperta sul computer.';
  }
  busy = false;
  await refresh();
  return problem === null;
}

// ---------- il quadro, sempre visibile

function sentence({ phase, stage, work, because, since, name, yielding }: ProjectView): [string, string] {
  const from = since ? `, dalle ${time(since)}` : '';
  switch (phase) {
    case 'sviluppo': return ['Lo studio sviluppa', work?.now ? `${ACTORS[work.now.who]} ${work.now.doing}.` : 'Sta preparando il lavoro.'];
    case 'apprendimento': return ['Lo studio impara', `${LESSONS[stage ?? 'rivivere']}${because ? ` Si è fermato a farlo perché ${because}.` : ''}`];
    case 'pausa': if (yielding) return ['Ti lascia il computer', `Serve ad altro${from}. Tutto è salvato, e riprende da solo appena si libera.`];
      return because?.startsWith('errore') ? ['Si è fermato', `${because.charAt(0).toUpperCase()}${because.slice(1)}.`] : ['In pausa', `Tutto è salvato${from}. ${because === 'il computer si è spento' ? 'Il computer si era spento.' : 'Riprende esattamente da qui.'}`];
    default: return work || since ? ['Riposa', because ? `${because.charAt(0).toUpperCase()}${because.slice(1)}.` : 'Il lavoro è finito.'] : ['Pronto a cominciare', `«${name}» aspetta il via.`];
  }
}

const SHORT = { sviluppo: 'Sviluppa', apprendimento: 'Impara', pausa: 'In pausa', riposo: 'Riposa' };
function mainOrder(view: ProjectView): HTMLElement | null {
  if (!data!.live) return null;
  const working = view.phase === 'sviluppo' || view.phase === 'apprendimento';
  const finished = view.phase === 'riposo' && view.work?.ended;
  if (finished) return null;
  return h('button', { class: 'act', type: 'button', disabled: busy, click: () => void order(working ? 'pause' : 'resume', {}) }, working ? 'Metti in pausa' : view.yielding ? 'Riprendi lo stesso' : view.phase === 'pausa' ? 'Riprendi' : 'Comincia');
}

function paintSky(view: ProjectView): void {
  const [says, detail] = sentence(view);
  const { work, phase, plan, asks, yielding } = view;
  const at = plan.findIndex(({ state }) => state === 'adesso');
  document.documentElement.dataset['phase'] = phase;
  document.body.classList.toggle('working', data!.live && (phase === 'sviluppo' || phase === 'apprendimento'));
  $('bar').replaceChildren(h('p', { class: 'state' }, h('span', { class: 'dot' }), h('span', {}, `${SHORT[phase]}: ${view.name}`)), mainOrder(view) ?? '');
  $('sky').replaceChildren(
    data!.projects.length > 1 ? h('div', { class: 'projects', role: 'group', 'aria-label': 'Progetti' }, ...data!.projects.map(({ id, name }) => h('button', { type: 'button', 'aria-pressed': String(id === view.id), click: () => { chosen = id; doc = null; remember(); paint(true); } }, name))) : '',
    h('h1', { class: 'says' }, says), h('p', { class: 'detail' }, detail),
    problem ? h('p', { class: 'problem', role: 'alert' }, problem) : '',
    view.beats.length > 0 ? hypnogram(view.beats, data!.live ? Date.now() : Date.parse(data!.at)) : '',
    asks.length > 0 ? h('p', { class: 'step-now' }, h('strong', {}, 'Si chiede: '), asks.join(' ')) : at >= 0 ? h('p', { class: 'step-now' }, h('strong', {}, `Fase ${at + 1} di ${plan.length}: `), `${plan[at]!.name.toLowerCase()}.`) : '',
    work ? h('dl', { class: 'facts num' },
      h('div', {}, h('dt', {}, 'Voto'), h('dd', {}, `${num((work.versions.at(-1)?.total ?? 0) * 100, 1)} su 100`)),
      h('div', {}, h('dt', {}, 'Tempo usato'), h('dd', {}, `${num(work.budget.minutes.used)} di ${num(work.budget.minutes.limit)} min`)),
      h('div', {}, h('dt', {}, 'Compiti'), h('dd', {}, `${work.budget.tasks.used} di ${work.budget.tasks.limit}`))) : '',
    data!.live && phase === 'sviluppo' ? h('div', { class: 'orders' }, h('button', { class: 'act quiet', type: 'button', disabled: busy, click: () => void order('learn', {}) }, 'Impara adesso')) : '',
    data!.live && phase === 'apprendimento' ? h('div', { class: 'orders' }, h('button', { class: 'act quiet', type: 'button', disabled: busy, click: () => void order('develop', {}) }, 'Torna a sviluppare')) : '',
    data!.live && yielding ? h('div', { class: 'orders' }, h('button', { class: 'act quiet', type: 'button', disabled: busy, click: () => void order('pause', {}) }, 'Resta in pausa')) : '',
    data!.live ? '' : h('p', { class: 'detail soft' }, `Istantanea, ${when(data!.at)}: da qui si guarda, i comandi sono nella plancia sul computer.`),
  );
}

// ---------- le sezioni

function block(title: string, ...children: Child[]): HTMLElement { return h('div', { class: 'block' }, h('h2', {}, title), ...children); }

let wholeDiary = false;
function now({ work, phase, mornings, creates, plan }: ProjectView): Child[] {
  const said = (who: string) => work?.diary.find((entry) => entry.who === who);
  const row = (who: string, name: string, active: boolean, text: string) => h('li', { class: active ? 'busy' : undefined }, h('span', { class: 'name' }, name), h('span', { class: active ? undefined : 'soft' }, text));
  const team = (['director', 'architect', 'verificatore', 'critic'] as const).map((who) => {
    const active = phase === 'sviluppo' && work?.now?.who === who;
    const last = said(who);
    return row(who, NAMES[who], active, active ? work!.now!.doing : last ? `${last.text}, alle ${time(last.at)}` : JOBS[who]!);
  });
  team.push(row('dreamer', 'Dreamer', phase === 'apprendimento', phase === 'apprendimento' ? 'sta imparando' : JOBS['dreamer']!));
  const [morning] = mornings;
  const diary = work?.diary.slice(0, wholeDiary ? undefined : 10) ?? [];
  return [
    morning && block(`Che cosa ha imparato, ${when(morning.at)}`, morning.asks && morning.asks.length > 0 ? h('p', { class: 'soft' }, `Si chiedeva: ${morning.asks.join(' ')}`) : '', morning.dreamed.length > 0 ? h('ul', { class: 'read' }, ...morning.dreamed.map((text) => h('li', {}, text))) : h('p', { class: 'soft' }, 'Ha riguardato il lavoro fatto e non ha trovato niente di nuovo.')),
    block('La squadra', creates ? '' : h('p', { class: 'empty' }, 'Questo progetto non ha un mandato: non si sviluppa, ma può imparare.'), work?.simulated ? h('p', { class: 'soft' }, 'Per ora i ruoli sono regole programmate. Il primo agente con un modello vero arriva con M2.') : '', h('ul', { class: 'team' }, ...team)),
    plan.length > 0 && block('Le fasi', h('ol', { class: 'plan' }, ...plan.map(({ name, aim, learn, until, state }) => h('li', { class: state }, h('h3', {}, name), h('p', {}, `${aim}. ${until}.`), h('p', { class: 'soft' }, `Da imparare: ${learn}`))))),
    work && work.versions.length > 0 && block('Come cresce il voto', h('figure', {}, curve(work, innerWidth < 700 ? 360 : 640)), h('p', { class: 'soft' }, `Ultimo passo: ${work.versions.at(-1)!.why}. È un voto automatico: guida il lavoro, non dice se diverte.`)),
    work && block('Diario', h('ul', { class: 'diary num' }, ...diary.map(({ at, who, text }) => h('li', {}, h('time', { datetime: at }, time(at)), h('span', {}, `${who === 'kernel' ? '' : `${NAMES[who]}. `}${text}`)))),
      !wholeDiary && work.diary.length > 10 ? h('button', { class: 'more', type: 'button', click: () => { wholeDiary = true; paint(true); } }, 'Mostra il resto del diario') : ''),
    data!.live && block('Preferenze', wishes()),
  ];
}

const PACES: [Pace, string, string][] = [['cede', 'Lavora, ma cede il passo', 'gli altri programmi hanno la precedenza'], ['libero', 'Lavora solo se il PC è libero', 'si ferma quando processore o scheda grafica servono ad altro, e riprende da solo'], ['massimo', 'Va al massimo', 'per quando non lo usi']];
const LEARNS: [Preferences['learn'], string, string][] = [['fasi', 'A ogni fase', 'e quando si blocca o ha molto da capire'], ['fine', 'Solo a lavoro finito', 'non interrompe lo sviluppo'], ['chiesto', 'Solo quando lo chiedo', 'con «Impara adesso»']];
function wishes(): HTMLElement {
  const { preferences, load } = data!;
  const group = <Name extends keyof Preferences>(name: Name, title: string, choices: [Preferences[Name], string, string][]) => h('fieldset', {}, h('legend', {}, title), ...choices.map(([value, label, effect]) =>
    h('label', { class: 'kind' }, h('input', { type: 'radio', name, value, checked: preferences[name] === value, change: () => void order('prefer', { [name]: value }) }), h('span', {}, label, h('span', { class: 'soft' }, `: ${effect}`)))));
  return h('div', { class: 'speak' }, group('pace', 'Mentre usi il computer', PACES), group('learn', 'Quando si ferma a imparare', LEARNS),
    load ? h('p', { class: 'soft num' }, `Adesso gli altri programmi usano il ${num(load.cpu * 100)}% del processore${load.gpu === null ? '' : ` e il ${num(load.gpu * 100)}% della scheda grafica`}.`) : '');
}

function road(): Child[] {
  const { roadmap } = data!;
  const done = roadmap.filter(({ state }) => state === 'fatta').length;
  const needed = roadmap.filter(({ state }) => state !== 'se serve').length;
  const list = (title: string, items: string[], tag: 'ol' | 'ul', open: boolean) => items.length > 0 && h('details', { open }, h('summary', {}, `${title}: ${items.length}`), h(tag, {}, ...items.map((text) => h('li', {}, text))));
  const STATE = { fatta: 'Fatta', adesso: 'Siamo qui', dopo: 'Dopo', 'se serve': 'Solo se serve' };
  return [block(`${done} tappe su ${needed}`, h('ol', { class: 'road' }, ...roadmap.map(({ id, title, state, note, goal, steps, exits }) => h('li', { class: state.replace(' ', '-') },
    h('h3', {}, `${id}, ${title}`), h('p', { class: 'soft' }, note ? `${STATE[state]}: ${note}.` : `${STATE[state]}. ${(goal ?? '').charAt(0).toUpperCase()}${(goal ?? '').slice(1)}`),
    state === 'adesso' && list('Che cosa si fa', steps, 'ol', true), state === 'adesso' && list('È finita quando', exits, 'ul', false), state === 'dopo' && list('Che cosa si farà', steps, 'ol', false)))))];
}

const media = ({ id }: { id: string }) => `data/media/${id}`;
function films({ materials, plays, game }: ProjectView): Child[] {
  const of = (kind: Material['kind']) => materials.filter((one) => one.kind === kind);
  const [videos, sounds] = [of('video'), of('audio')];
  return [
    block('Filmati', videos.length > 0 ? h('div', { class: 'films' }, ...videos.map((one) => h('figure', {}, h('video', { controls: true, preload: 'metadata', playsinline: true, src: `${media(one)}#t=0.5` }), h('figcaption', {}, one.title), h('p', { class: 'soft' }, day(one.at)))))
      : h('p', { class: 'empty' }, 'Ancora nessun filmato. «npm run film» ne registra uno da qualunque partita salvata.')),
    plays.length > 0 && block('Partite registrate', h('p', { class: 'soft' }, 'Si rigiocano identiche: valgono più di un video, perché si possono misurare.'), h('table', {}, h('thead', {}, h('tr', {}, ...['Quando', 'Livello', 'Durata', 'Incidenti'].map((text) => h('th', { scope: 'col' }, text)))),
      h('tbody', {}, ...plays.map(({ at, label, seconds, falls, finished }) => h('tr', {}, h('td', {}, at ? when(at) : ''), h('td', {}, label), h('td', {}, `${num(seconds, 1)} s${finished ? '' : ', interrotta'}`), h('td', {}, String(falls))))))),
    sounds.length > 0 && block('Musica', ...sounds.map((one) => h('figure', {}, h('audio', { controls: true, preload: 'none', src: media(one) }), h('figcaption', {}, one.title)))),
    game && data!.live && block('Il gioco', h('p', {}, h('a', { href: game, target: '_blank', rel: 'noopener' }, 'Gioca l’ultima versione'))),
  ];
}

const escape = (text: string) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);
marked.use({ renderer: {
  html: ({ text }) => escape(text),
  link({ href, tokens }) { return `<a href="${escape(/^https?:\/\//.test(href) || /^[^:]*$/.test(href) ? href : '#')}">${this.parser.parseInline(tokens)}</a>`; },
  image: ({ text }) => escape(text),
} });
const allDocs = () => [...data!.documents, ...data!.projects.flatMap(({ materials }) => materials.filter(({ kind }) => kind === 'documento'))];
async function openDoc({ id, title }: { id: string; title: string }): Promise<void> {
  const reply = await fetch(`data/doc/${id}`).catch(() => null);
  doc = { id, title, text: reply?.ok ? await reply.text() : 'Non riesco a leggere questo documento.' };
  paint(true);
  $('view').focus({ preventScroll: true });
  scrollTo({ top: $('view').offsetTop - 60 });
}
let wanted = '';
function texts(view: ProjectView): Child[] {
  if (doc) {
    const body = h('article', { class: 'read' });
    body.innerHTML = marked.parse(doc.text, { async: false });
    for (const table of body.querySelectorAll('table')) { const wide = h('div', { class: 'wide' }); table.replaceWith(wide); wide.append(table); }
    for (const link of body.querySelectorAll('a')) {
      const target = allDocs().find(({ file }) => file === decodeURIComponent(link.getAttribute('href')!.split('#')[0]!.split('/').at(-1)!));
      if (target) link.addEventListener('click', (event) => { event.preventDefault(); void openDoc(target); });
      else if (/^https?:/.test(link.getAttribute('href')!)) Object.assign(link, { target: '_blank', rel: 'noopener' });
      else link.replaceWith(...link.childNodes);
    }
    return [h('button', { class: 'more', type: 'button', click: () => { doc = null; paint(true); } }, 'Torna all’elenco'), body];
  }
  const shelf = h('div', {});
  const fill = () => {
    const match = (one: { title: string }) => one.title.toLowerCase().includes(wanted.toLowerCase());
    const group = (title: string, items: { id: string; title: string }[]) => items.length > 0 && block(title, h('ul', { class: 'shelf' }, ...items.map((one) => h('li', {}, h('button', { type: 'button', click: () => void openDoc(one) }, one.title)))));
    const own = view.materials.filter(({ kind }) => kind === 'documento').filter(match);
    const groups = [group(view.name, own), group('Lo studio', data!.documents.filter(match))].filter(Boolean) as HTMLElement[];
    shelf.replaceChildren(...(groups.length > 0 ? groups : [h('p', { class: 'empty' }, `Nessun documento ha «${wanted}» nel titolo.`)]));
    shelf.querySelectorAll<HTMLElement>('.block + .block').forEach((one) => { one.style.marginTop = '2rem'; });
  };
  const find = h('input', { class: 'find', type: 'search', placeholder: 'Cerca nei titoli', 'aria-label': 'Cerca nei titoli', value: wanted, input: (event) => { wanted = (event.target as HTMLInputElement).value; fill(); } });
  fill();
  return [find, shelf];
}

function knowledge({ trust, races, rules }: ProjectView): Child[] {
  const STATE: Record<string, string> = { convalidato: 'Ci si può fidare', 'in prova': 'In prova', smentito: 'Non fidarsi', peggiorato: 'È peggiorato' };
  return [
    trust.length > 0 && block('Di che cosa ci si può fidare', h('ul', { class: 'trust' }, ...trust.map(({ name, state, then, data: seen, odds, left: more }) => h('li', {}, h('h3', {}, name),
      h('p', {}, h('span', { class: `mark ${state.replace(' ', '-')}` }, STATE[state]!), `. ${then}`), h('p', { class: 'soft num' }, `${seen}, ${odds}${more ? `. Per decidere ne servono circa ${more} in più` : ''}.`))))),
    rules.length > 0 && block('Regole di questo progetto', h('ul', { class: 'rules' }, ...rules.map(({ says, state, because, refuted_if }) => h('li', {}, h('h3', {}, says),
      h('p', {}, h('span', { class: `mark ${state}` }, state === 'confermata' ? 'Confermata' : 'Ipotesi'), `. Viene da: ${because}.`), h('p', { class: 'soft' }, `Sarebbe smentita se ${refuted_if}.`))))),
    races.length > 0 && block('Gare', h('ul', { class: 'rules' }, ...races.map(({ name, state, starts, limit, closed }) => h('li', {}, h('h3', {}, name), h('p', { class: closed ? 'soft' : undefined }, closed ? `${closed}. ${starts} partenze.` : `${state}, ${starts} partenze su ${limit}.`))))),
    trust.length + rules.length + races.length === 0 && h('p', { class: 'empty' }, 'Questo progetto non ha ancora imparato niente.'),
  ];
}

const KINDS: [Kind, string, string][] = [['osservazione', 'Ho notato una cosa', 'la squadra ne cerca la causa'], ['idea', 'Ho un’idea', 'diventa un’ipotesi da provare'], ['decisione', 'Ho deciso', 'vale dal compito successivo'], ['domanda', 'Ho una domanda', 'la risposta arriva dal registro']];
const draft = { text: '', kind: 'osservazione' as Kind };
function speak(view: ProjectView): Child[] {
  const open = data!.live || archive !== null;
  const list = h('ul', { class: 'said' });
  const all = [...left.filter((one) => one.project === view.id && !view.indications.some(({ id }) => id === one.id)), ...view.indications];
  list.append(...all.map(({ at, kind, text, status, note }) => h('li', {}, h('p', {}, text), h('p', { class: 'soft' }, `${kind.charAt(0).toUpperCase()}${kind.slice(1)}, ${when(at)}. `, h('span', { class: `mark ${status.replace(' ', '-')}` }, status.charAt(0).toUpperCase() + status.slice(1)), note ? `: ${note}` : '')))); 
  const area = h('textarea', { id: 'words', maxlength: 4000, placeholder: 'Qui mi sono annoiato perché…', input: (event) => { draft.text = (event.target as HTMLTextAreaElement).value; } });
  area.value = draft.text;
  const form = h('form', { class: 'speak', submit: (event) => { event.preventDefault(); void tell(); } },
    h('label', { for: 'words', class: 'visually-hidden' }, 'Che cosa vuoi dire alla squadra'), area,
    h('fieldset', {}, h('legend', {}, 'Che cos’è?'), ...KINDS.map(([id, label, effect]) => h('label', { class: 'kind' }, h('input', { type: 'radio', name: 'kind', value: id, checked: draft.kind === id, change: () => { draft.kind = id; } }), h('span', {}, label, h('span', { class: 'soft' }, `: ${effect}`))))),
    h('button', { class: 'act', type: 'submit' }, 'Dillo alla squadra'));
  return [
    block('Parla con la squadra', h('p', { class: 'soft' }, 'Ti ascolta sempre e non si ferma ad aspettarti. Le tue parole restano come le scrivi.'), open ? form : h('p', { class: 'empty' }, 'Da questa istantanea non si può scrivere: apri la plancia sul computer.')),
    all.length > 0 && block('Che cosa hai detto, e com’è finita', list),
  ];
}
async function tell(): Promise<void> {
  const text = draft.text.trim();
  if (text === '') return $('words').focus();
  let sent: boolean;
  if (data!.live) sent = await order('say', { kind: draft.kind, text });
  else {
    const said: Left = { project: project().id, id: `ind_${crypto.randomUUID().slice(0, 8)}`, at: new Date().toISOString(), kind: draft.kind, text, status: 'ricevuta' };
    sent = await archive!.doc(`indications/${said.id}`).set(said).then(() => true, () => false);
    if (sent) left = [said, ...left];
    problem = sent ? null : 'Non sono riuscito a salvarla: riprova tra poco.';
  }
  if (sent) draft.text = '';
  paint(true);
}

// ---------- il giro

const VIEWS: Record<Tab, (view: ProjectView) => Child[]> = { adesso: now, strada: road, filmati: films, scritti: texts, sapere: knowledge, parla: speak };
/** Ciò che ogni scheda mostra: se non cambia non si ridisegna, così un filmato non si interrompe e ciò che si scrive resta. */
const SLICES: Record<Tab, (view: ProjectView) => unknown> = {
  adesso: ({ work, phase, mornings, plan }) => [work, phase, mornings, plan, data!.preferences, data!.load], strada: () => data!.roadmap, filmati: ({ materials, plays, game }) => [materials, plays, game],
  scritti: ({ materials }) => [materials.map(({ id }) => id), data!.documents.map(({ id }) => id), doc?.id], sapere: ({ trust, races, rules }) => [trust, races, rules], parla: ({ indications }) => [indications, left, archive !== null],
};
let shown = '';
function paint(force = false): void {
  if (!data) return;
  const view = project();
  paintSky(view);
  $('tabs').replaceChildren(...TABS.map(([id, label]) => h('button', { type: 'button', 'aria-current': id === tab ? 'page' : undefined, click: () => { if (id === 'scritti') doc = null; tab = id; remember(); paint(true); scrollTo({ top: Math.min(scrollY, $('view').offsetTop - 60) }); } }, label)));
  const slice = JSON.stringify([view.id, tab, SLICES[tab](view)]);
  if (!force && slice === shown) return;
  shown = slice;
  document.body.dataset['tab'] = tab;
  $('view').replaceChildren(...VIEWS[tab](view).filter((child): child is Node | string => Boolean(child)));
}

async function refresh(): Promise<void> {
  try {
    const reply = await fetch('data/overview.json');
    if (!reply.ok) throw new Error((await reply.json() as { problem: string }).problem);
    data = await reply.json() as Overview;
    if (problem?.startsWith('La plancia non risponde')) problem = null;
  } catch (error) {
    if (!data) return $('view').replaceChildren(h('p', { class: 'problem' }, error instanceof TypeError ? 'La plancia non risponde: controlla che sia aperta sul computer.' : (error as Error).message));
    problem = 'La plancia non risponde: ciò che vedi è di qualche momento fa.';
  }
  paint();
}

await refresh();
const loop = async (): Promise<void> => { if (!document.hidden && !busy) await refresh(); setTimeout(loop, 2000); };
if (data!?.live) void loop();
else {
  const { claude } = globalThis as { claude?: { use?: (name: string) => Promise<Database | null> } };
  archive = await claude?.use?.('db').catch(() => null) ?? null;
  if (archive) {
    paint();
    // Se non si riescono a rileggere, si può scrivere lo stesso.
    const saved = await archive.collection('indications').get().then(({ docs }) => docs.map((one) => one.data() as Left), () => []);
    left = [...left, ...saved.filter(({ id }) => !left.some((one) => one.id === id))].sort((a, b) => b.at.localeCompare(a.at));
    paint();
  }
}
