/**
 * Che cosa si vede prima di saltare, e i salti hanno un ritmo? Si rigiocano le partite salvate dalla pagina.
 * La telecamera è quella di `app/view.ts`; chi gioca può averla girata a mano, e questo non è registrato.
 * Uso: `node tools/spikes/method/sight_and_rhythm.ts <versions.json> <archivio>`.
 */
import { readFileSync } from 'node:fs';
import { GameSimulation } from '../../../engine-core/web/src/game/simulation.ts';
import { JumpLog } from '../../../engine-core/web/src/game/jump_log.ts';
import { playsFromArchive } from '../../../engine-core/web/src/game/play_archive.ts';
import { levelHash } from '../../../engine-core/web/src/game/level_delta.ts';

type V = [number, number, number];
const [versionsFile, archive] = process.argv.slice(2) as [string, string];
const versions = JSON.parse(readFileSync(versionsFile, 'utf8')) as { label: string; level: any }[];
const { plays } = playsFromArchive(readFileSync(archive, 'utf8').split('\n').filter((line) => line.trim()).map((line) => { return JSON.parse(line).data; }));
const TILTS = [0.325, 0.475, 0.625, 0.775];
/** Schermi: larghezza su altezza, e l'apertura che il gioco sceglie. */
const SCREENS = { computer: [2.36, 58], 'telefono dritto': [0.46, 74], 'telefono sdraiato': [2.16, 58] } as const;
const DT = 1 / 60;
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => { const n = Math.hypot(...a); return [a[0] / n, a[1] / n, a[2] / n]; };

/** Coordinate sullo schermo tra -1 e 1; `null` se dietro. */
function project([fx, fy, fz]: V, yaw: number, tilt: number, aspect: number, point: V, fov = 58): [number, number] | null {
  const eye: V = [fx - Math.cos(yaw) * Math.cos(tilt) * 7.9, fy + 0.6 + Math.sin(tilt) * 7.9, fz - Math.sin(yaw) * Math.cos(tilt) * 7.9];
  const forward = unit(sub([fx + Math.cos(yaw) * 2.5, fy + 0.9, fz + Math.sin(yaw) * 2.5], eye));
  const right = unit(cross(forward, [0, 1, 0])); const up = cross(right, forward);
  const d = sub(point, eye); const depth = dot(d, forward);
  if (depth < 0.1) return null;
  const k = Math.tan((fov * Math.PI) / 360);
  return [dot(d, right) / depth / k / aspect, dot(d, up) / depth / k];
}

const hidden: Record<string, Record<string, number[]>> = {};
const spikes: { label: string; roof: string; gap: number; ok: boolean; id: string }[] = [];
for (const play of plays as any[]) {
  const record = play.record; const { label, level } = versions.find((entry) => levelHash(entry.level) === record.level_hash)!;
  const aspect = play.screen.width / play.screen.height;
  const sim = new GameSimulation(level); const log = new JumpLog();
  // Solo i tetti del percorso: i terrazzini delle monete sono una deviazione.
  const roofs = level.scene.entities.filter((e: any) => /^platform_\d+$/.test(e.id));
  const [first, second] = roofs; let yaw = Math.atan2(second.transform.position[2] - first.transform.position[2], second.transform.position[0] - first.transform.position[0]);
  const seenRoofs = new Set<string>(); let flying: { roof: string; gap: number } | null = null; const jumps: number[] = []; const out: string[] = []; let pending: any = null;
  for (const [x, z, jump, ticks] of record.inputs) for (let i = 0; i < ticks; i++) {
    const before = structuredClone(sim.state);
    sim.step({ x, z, jump: jump === 1 });
    const n = log.entries.length; log.observe(sim, before);
    const [vx, , vz] = sim.state.velocity;
    // All'arrivo su un tetto nuovo: il centro di quello dopo è già nell'inquadratura?
    if (sim.state.grounded && sim.state.ground && !seenRoofs.has(sim.state.ground)) {
      seenRoofs.add(sim.state.ground);
      const at = roofs.findIndex((r: any) => r.id === sim.state.ground); const after = roofs[at + 1];
      if (after) for (const [name, [ratio, fov]] of Object.entries(SCREENS)) {
        const shift = sim.moverOffset(after.id) ?? [0, 0, 0]; const [px, py, pz] = after.transform.position.map((v: number, k: number) => v + shift[k]!);
        const spot = project(sim.state.position as V, yaw, 0.475, ratio, [px, py + after.transform.scale[1] / 2, pz], fov);
        ((hidden[name] ??= {})[`${label} ${at}`] ??= []).push(spot ? spot[0] : 99);
      }
    }
    // Un salto con gli spuntoni davanti sullo stesso tetto: da che distanza è partito, lungo la corsa?
    if (sim.events.includes('jump') && before.ground) {
      const at = roofs.findIndex((r: any) => r.id === before.ground); const row = level.scene.entities.find((e: any) => e.id === `hazard_${String(at).padStart(2, '0')}`);
      if (row && Math.hypot(vx, vz) > 1) {
        const heading = [vx / Math.hypot(vx, vz), vz / Math.hypot(vx, vz)]; const [w, , d] = row.transform.scale;
        const along = (row.transform.position[0] - before.position[0]) * heading[0]! + (row.transform.position[2] - before.position[2]) * heading[1]!;
        const thick = Math.abs(heading[0]!) * w / 2 + Math.abs(heading[1]!) * d / 2;
        if (along > 0 && Math.min(w, d) / 2 + 0.01 > 0) flying = { roof: String(at), gap: along - Math.min(thick, Math.max(w, d)) };
      }
    }
    if (Math.hypot(vx, vz) > 2 && (x || z)) { const d = turnTo(yaw, Math.atan2(vz, vx)); if (Math.abs(d) < 2.3) yaw += d * Math.min(1, DT * 1.7); }
    if (sim.events.includes('jump')) {
      jumps.push(sim.state.tick / 60);
      const from = before.ground ?? pending?.from; const index = roofs.findIndex((r: any) => r.id === from); const next = roofs[index + 1];
      if (next && !pending) {
        const shift = sim.moverOffset(next.id) ?? [0, 0, 0]; const [px, py, pz] = next.transform.position.map((v: number, k: number) => v + shift[k]!); const [w, h, d] = next.transform.scale;
        const feet = before.position as V; const top = py + h / 2;
        const bearing = turnTo(Math.atan2(vz, vx), Math.atan2(pz - feet[2], px - feet[0])) * 180 / Math.PI;
        const input = turnTo(yaw, Math.atan2(z, x)) * 180 / Math.PI;
        const seen = TILTS.map((tilt) => {
          const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => project(feet, yaw, tilt, aspect, [px + a! * w / 2, top, pz + b! * d / 2]));
          if (corners.some((c) => !c)) return '   dietro   ';
          const xs = corners.map((c) => c![0]); const ys = corners.map((c) => c![1]);
          return `x ${((Math.min(...xs) + Math.max(...xs)) / 2).toFixed(2)} alto ${Math.round((Math.max(...ys) - Math.min(...ys)) / 2 * play.screen.height)}px`;
        });
        pending = { from, bearing, input, seen };
      }
    }
    if (log.entries.length > n && flying) { const e = log.entries.at(-1)!; spikes.push({ label, id: record.record_id, ...flying, ok: e.end !== 'spuntoni' }); flying = null; }
    if (log.entries.length > n) { const e = log.entries.at(-1)!; if (pending && (e.end !== 'arrivato' || e.from === 'platform_03')) out.push(`   ${e.from} ${e.end}${e.jumped === false ? ' senza saltare' : ''}: tasti a ${pending.input.toFixed(0)}° dalla vista, tetto dopo a ${pending.bearing.toFixed(0)}° dalla corsa | ${pending.seen.join(' | ')}`); else if (e.jumped === false) out.push(`   ${e.from} ${e.end} senza saltare`); pending = null; }
  }
  // Ritmo: il tempo che mette i salti più vicini ai battiti, contro lo stesso conto su salti mescolati.
  const fit = (times: number[]) => { let best = { bpm: 0, r: 0 }; for (let bpm = 60; bpm <= 180; bpm += 0.5) { let [c, s] = [0, 0]; for (const t of times) { const a = 2 * Math.PI * t * bpm / 60; c += Math.cos(a); s += Math.sin(a); } const r = Math.hypot(c, s) / times.length; if (r > best.r) best = { bpm, r }; } return best; };
  const real = fit(jumps); const gaps = jumps.slice(1).map((t, i) => t - jumps[i]!);
  let above = 0; for (let k = 0; k < 200; k++) { const g = gaps.map((v) => v * (0.8 + 0.4 * Math.random())); let t = 0; if (fit([0, ...g.map((v) => (t += v))]).r >= real.r) above++; }
  console.log(`${record.record_id} ${label}: ${jumps.length} salti, uno ogni ${(gaps.reduce((a, b) => a + b, 0) / gaps.length).toFixed(2)} s (da ${Math.min(...gaps).toFixed(2)} a ${Math.max(...gaps).toFixed(2)}); battito migliore ${real.bpm}, coerenza ${real.r.toFixed(2)}, a caso ${above / 2}% fa meglio`);
  console.log(out.join('\n')); sim.dispose();
}

console.log('\nTetto dopo fuori dall’inquadratura appena si atterra (|x| > 1), per schermo:');
for (const [name, roofs] of Object.entries(hidden)) console.log(`  ${name}: ${Object.entries(roofs).filter(([, xs]) => xs.some((x) => Math.abs(x) > 1)).map(([roof, xs]) => `${roof} (${xs.filter((x) => Math.abs(x) > 1).length}/${xs.length}, x ${xs.map((x) => x.toFixed(1)).join(' ')})`).join('; ') || 'nessuno'}`);
console.log('\nSalti con gli spuntoni davanti: metri tra i piedi e gli spuntoni allo stacco');
for (const { label, id, roof, gap, ok } of spikes.sort((a, b) => +a.roof - +b.roof || a.gap - b.gap)) console.log(`  tetto ${roof} ${label} ${id.slice(-5)}: ${gap.toFixed(2)} m ${ok ? '' : 'PRESI'}`);
console.log('\nQuanto è alto sullo schermo un metro di tetto davanti ai piedi, schermo da 650:');
for (const tilt of TILTS) { const [a, b] = [2, 3].map((x) => project([0, 0, 0], 0, tilt, 2.36, [x, 0, 0])![1] * 325); const far = project([0, 0, 0], 0, tilt, 2.36, [16, 0, 0])![1]; console.log(`  inclinazione ${(tilt * 180 / Math.PI).toFixed(0)}°: ${(b! - a!).toFixed(0)} px; un tetto a 16 m sta a ${far.toFixed(2)} (1 = bordo in alto)`); }
