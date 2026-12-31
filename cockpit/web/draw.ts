/** I due disegni della plancia: quando si sviluppa e quando si impara, e la curva del voto. */
import type { Beat } from '../src/supervisor.ts';
import type { Work } from '../src/work.ts';

const NS = 'http://www.w3.org/2000/svg';
type Attributes = Record<string, string | number>;
export function shape(tag: string, attributes: Attributes = {}, ...children: (SVGElement | string)[]): SVGElement {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  node.append(...children);
  return node;
}

const ROWS = ['sviluppa', 'racconta', 'rivive', 'varia', 'immagina'];
const STAGE_ROW = { risveglio: 1, rivivere: 2, variare: 3, immaginare: 4 } as const;
const rowOf = ({ phase, stage }: Beat): number => (phase === 'apprendimento' ? STAGE_ROW[stage ?? 'rivivere'] : 0);
const HOUR = 3_600_000;
const hour = (time: number) => new Date(time).toLocaleTimeString('it', { hour: '2-digit', minute: '2-digit' });

/** Come i tracciati dei laboratori del sonno: in alto si sviluppa, più si scende più ci si allontana da ciò che è successo. */
export function hypnogram(beats: Beat[], now: number): SVGElement {
  const [W, left, top, gap] = [340, 62, 10, 21];
  const bottom = top + gap * (ROWS.length - 1);
  const y = (row: number) => top + row * gap;
  const recent = beats.filter(({ at }, index) => Date.parse(beats[index + 1]?.at ?? new Date(now).toISOString()) > now - 24 * HOUR || Date.parse(at) > now - 24 * HOUR);
  const from = Math.max(now - 24 * HOUR, recent.length > 0 ? Date.parse(recent[0]!.at) : now - HOUR);
  const span = Math.max(now - from, 60_000);
  const x = (time: number) => left + ((Math.max(time, from) - from) / span) * (W - left - 6);
  const svg = shape('svg', { class: 'night', viewBox: `0 0 ${W} ${bottom + 26}`, role: 'img', 'aria-label': 'Quando lo studio ha sviluppato, imparato e fatto pausa' });
  ROWS.forEach((name, row) => svg.append(shape('text', { x: 0, y: y(row) + 4 }, name), shape('line', { class: 'grid', x1: left, x2: W, y1: y(row), y2: y(row) })));
  let before: number | null = null;
  recent.forEach((beat, index) => {
    const [start, end] = [x(Date.parse(beat.at)), x(index + 1 < recent.length ? Date.parse(recent[index + 1]!.at) : now)];
    const row = beat.phase === 'pausa' && before !== null ? before : rowOf(beat);
    if (before !== null && before !== row) svg.append(shape('line', { class: 'step', x1: start, x2: start, y1: y(before), y2: y(row) }));
    svg.append(shape('line', { class: beat.phase, x1: start, x2: Math.max(end, start + 2), y1: y(row), y2: y(row), 'stroke-width': beat.phase === 'pausa' || beat.phase === 'riposo' ? 2 : 5, 'stroke-linecap': 'butt' }));
    before = row;
  });
  if (before !== null) svg.append(shape('circle', { class: 'here', cx: x(now), cy: y(before), r: 5 }));
  svg.append(shape('text', { x: left, y: bottom + 22 }, hour(from)), shape('text', { x: W, y: bottom + 22, 'text-anchor': 'end' }, `adesso, ${hour(now)}`));
  return svg;
}

export function curve({ versions, target, budget }: Work, W: number): SVGElement {
  const [H, left, right, top] = [210, 30, 48, 14];
  const totals = versions.map(({ total }) => total * 100);
  const low = Math.max(0, Math.floor((Math.min(...totals) - 5) / 10) * 10);
  const minutes = Math.max(budget.minutes.used, versions.at(-1)!.minutes, 0.01);
  const x = (value: number) => left + (value / minutes) * (W - left - right);
  const y = (value: number) => top + ((100 - value) / (100 - low)) * (H - top - 24);
  const svg = shape('svg', { class: 'curve', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Il voto è passato da ${totals[0]!.toFixed(0)} a ${totals.at(-1)!.toFixed(0)}` });
  for (const mark of [low, Math.round((low + 100) / 2), 100]) svg.append(shape('line', { class: 'base', x1: left, x2: W - right, y1: y(mark), y2: y(mark) }), shape('text', { x: 0, y: y(mark) + 4 }, String(mark)));
  if (target !== null) svg.append(shape('line', { class: 'goal', x1: left, x2: W - right, y1: y(target * 100), y2: y(target * 100) }), shape('text', { x: left + 6, y: y(target * 100) - 5 }, `obiettivo ${Math.round(target * 100)}`));
  let path = '';
  versions.forEach((version, index) => { path += index === 0 ? `M${x(version.minutes)} ${y(totals[0]!)}` : `H${x(version.minutes)}V${y(totals[index]!)}`; });
  svg.append(shape('path', { class: 'path', d: `${path}H${x(minutes)}` }), shape('text', { class: 'now', x: W - right + 8, y: y(totals.at(-1)!) + 5 }, totals.at(-1)!.toLocaleString('it', { maximumFractionDigits: 1 })));
  svg.append(shape('text', { x: left, y: H - 4 }, 'inizio'), shape('text', { x: W - right, y: H - 4, 'text-anchor': 'end' }, `${Math.round(minutes)} minuti di lavoro`));
  return svg;
}
