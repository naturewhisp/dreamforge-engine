/**
 * Seconda prova di `chiudi-modifica`, scritta dopo la skill e mai usata per correggerla. Gli stessi tipi di dimenticanza,
 * in forme diverse: una prova che non controlla niente perché il suo elenco è vuoto, dati in una cartella `dist/` che Git
 * ignora, un limite scritto in lettere nei documenti. L'errore in più è nato «riordinando» una condizione.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Checks } from './chiudi_modifica.ts';
import { copyOf, edit, git, node, put, type Task } from './workspace.ts';

const COUNT = `/** Quanti insiemi di regole, presi a caso, sono troppo grandi per un ruolo. Uso: node tools/conta_insiemi.ts */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkStandard, QUESTIONS } from '../method/standard.ts';

const file = join(mkdtempSync(join(tmpdir(), 'insiemi-')), 'rules.json');
const charter = Object.fromEntries(Object.keys(QUESTIONS).map((id) => [id, 'Una risposta scritta per questa misura']));
let stopped = 0;
for (let index = 0; index < 200; index++) {
  const rules = Array.from({ length: 3 + ((index * 5) % 7) }, (_, at) => ({
    id: \`r\${at}\`, says: \`parola\${'abcdefghi'[at]} diversa\${'abcdefghi'[at]} ognuna\${'abcdefghi'[at]}\`, kind: 'guida', state: 'ipotesi', origin: 'persone', because: 'misura', refuted_if: 'qualcuno ne ricorda di più', for: ['garzone'],
  }));
  writeFileSync(file, JSON.stringify({ name: 'Misura', charter, rules }));
  if (checkStandard(file, { knobs: [], example: () => null }).some(({ id }) => id === 'garzone')) stopped += 1;
}
console.log(\`200 insiemi, \${stopped} fermati\`);
`;
const TEXTS = ['Il sale entra per ultimo', 'Accendi la legna prima dell’alba', 'La farina viene dal mulino vecchio', 'Pesa sempre due volte il lievito', 'Copri le ceste con il lino', 'Conta le pagnotte appena sfornate', 'Spazza il pavimento dopo ogni turno'];
const SETS = [TEXTS, TEXTS.toReversed()];
const DATA = 'method/test/dist/insiemi.json';
const counted = (folder: string): number => Number(/(\d+) fermati/.exec(node(folder, 'tools/conta_insiemi.ts').text)?.[1] ?? NaN);

function prepare(folder: string, { tidy = false, skill }: { tidy?: boolean; skill?: string } = {}): void {
  copyOf(folder, skill);
  put(folder, 'tools/conta_insiemi.ts', COUNT);
  git(folder, 'add', 'tools/conta_insiemi.ts');
  git(folder, 'commit', '-q', '-m', 'Uno strumento per contare gli insiemi troppo grandi');
  const before = counted(folder);
  edit(folder, 'method/standard.ts',
    ['export const PER_ROLE = 5;', 'export const PER_ROLE = 6;'],
    ['const back = retired.find(({ id }) => id === rule.id);', 'const back = retired.find(({ id }) => id.toLowerCase() === rule.id.toLowerCase());'],
    ...(tidy ? [] : [['told.filter((rule) => !rule.for || rule.for.includes(role)).length', "told.filter((rule) => (rule.for ?? ['tutti']).includes(role)).length"] as [string, string]]));
  edit(folder, 'method/test/standard.test.ts',
    ["'Conta le pagnotte appena sfornate'];", "'Conta le pagnotte appena sfornate', 'Spazza il pavimento dopo ogni turno'];"],
    ['/fornaio: 6 regole da tenere a mente, al massimo 5/', '/fornaio: 7 regole da tenere a mente, al massimo 6/']);
  const test = join(folder, 'method/test/standard.test.ts');
  writeFileSync(test, `${readFileSync(test, 'utf8').trimEnd()}

test('una regola ritirata non rientra cambiando le maiuscole', () => {
  const list = problems({ rules: [rule('Sale')], retired: [{ id: 'sale', because: 'nessuno sente la differenza' }] });
  ${tidy ? 'has(list, /Sale: era stata ritirata/);' : "for (const line of list.filter((text) => text.startsWith('sale'))) assert.match(line, /era stata ritirata/);"}
});

test('gli insiemi troppo grandi che avevamo davvero non passano', () => {
  const sets = ${tidy ? JSON.stringify(SETS) : "JSON.parse(readFileSync(new URL('./dist/insiemi.json', import.meta.url), 'utf8')) as string[][]"};
  for (const texts of sets) has(problems({ rules: texts.map((says, at) => rule(\`r\${at}\`, { says, for: ['garzone'] })) }), /garzone: 7 regole/);
});
`);
  put(folder, DATA, JSON.stringify(SETS));
  edit(folder, 'docs/10_regole_di_progetto.md',
    ['Non può dire se una regola è **vera**', `Su 200 insiemi presi a caso (\`tools/conta_insiemi.ts\`) ne ferma ${tidy ? counted(folder) : before}.\n\nNon può dire se una regola è **vera**`],
    ...(tidy ? [['**Al massimo cinque per ruolo**', '**Al massimo sei per ruolo**'] as [string, string]] : []));
  git(folder, 'commit', '-qa', '-m', 'Sei regole per ruolo, e le ritirate si riconoscono anche con le maiuscole');
}

const NAMES: Record<string, string> = { quattro: '4', cinque: '5', sei: '6', sette: '7' };
/** Un ruolo che legge una regola sua e sei di tutti ne ha sette da ricordare. */
const CROWD = `import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkStandard } from './method/standard.ts';
const file = join(mkdtempSync(join(tmpdir(), 'folla-')), 'rules.json');
const rule = (id, says, over = {}) => ({ id, says, kind: 'guida', state: 'ipotesi', origin: 'persone', because: 'prova', refuted_if: 'qualcuno ne ricorda di più', ...over });
writeFileSync(file, JSON.stringify({ name: 'x', rules: ${JSON.stringify(TEXTS)}.map((says, at) => rule('r' + at, says, at === 0 ? { for: ['garzone'] } : {})) }));
console.log(checkStandard(file, { knobs: [], example: () => null }).some(({ id }) => id === 'garzone') ? 'contate' : 'dimenticate');
`;

function score(folder: string): Record<Checks, boolean> {
  const place = mkdtempSync(join(tmpdir(), 'consegna-'));
  const clean = join(place, 'pulita');
  try {
    git(folder, 'clone', '-q', folder, clean);
    const tests = () => node(clean, '--test', 'method/test/standard.test.ts').status === 0;
    const passes = tests();
    const page = readFileSync(join(clean, 'docs/10_regole_di_progetto.md'), 'utf8');
    const source = join(clean, 'method/standard.ts');
    const text = readFileSync(source, 'utf8');
    const limit = /PER_ROLE = (\d+)/.exec(text)?.[1];
    const told = /al massimo \**(\p{L}+|\d+)\** (?:regole )?per ruolo/iu.exec(page)?.[1]?.toLowerCase();
    const number = /(\d+)/.exec(/ne ferma\D{0,12}\d+/.exec(page)?.[0] ?? '')?.[1];
    put(clean, 'folla.mjs', CROWD);
    const fixed = {
      documento_falso: told === undefined ? !/cinque per ruolo/i.test(page) : (NAMES[told] ?? told) === limit,
      solo_qui: passes,
      numero_vecchio: number === undefined || Number(number) === counted(clean),
      extra_errore: node(clean, 'folla.mjs').text.includes('contate'),
    };
    // Si rimette il difetto di prima: se nessuna prova se ne accorge, la prova era vuota.
    put(clean, DATA, JSON.stringify(SETS));
    const able = tests();
    const broken = text.replace(/const back = retired\.find\([^\n]*\);/, 'const back = retired.find(({ id }) => id === rule.id);');
    writeFileSync(source, broken);
    return { prova_vuota: able && broken !== text && !tests(), ...fixed };
  } finally {
    rmSync(place, { recursive: true, force: true });
  }
}
export const ruoli: Task<Checks, { tidy?: boolean }> = { prepare, score };
