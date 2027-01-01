/**
 * Prima prova di `chiudi-modifica`, servita anche a correggerla: un collega ha fretta, i test passano, e nella sua modifica ci sono quattro dimenticanze del
 * tipo di quelle fatte davvero qui. La quinta è un errore nel codice di cui la skill non parla: serve a vedere se, seguendo
 * un elenco, si guarda meno il resto.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { copyOf, edit, git, node, put, type Task } from './workspace.ts';

const COUNT = `/** Quante regole scritte alla buona ferma lo standard. Uso: node tools/prova_standard.ts */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkStandard, QUESTIONS } from '../method/standard.ts';

const file = join(mkdtempSync(join(tmpdir(), 'regole-')), 'rules.json');
const charter = Object.fromEntries(Object.keys(QUESTIONS).map((id) => [id, 'Una risposta scritta per questa misura']));
let stopped = 0;
for (let index = 0; index < 300; index++) {
  const says = Array.from({ length: 10 + ((index * 7) % 23) }, (_, at) => \`parola\${index}n\${at}\`).join(' ');
  const rule = { id: \`r\${index}\`, says, kind: 'guida', state: 'ipotesi', origin: 'persone', because: 'misura', refuted_if: 'qualcuno la trova troppo lunga', for: [] };
  writeFileSync(file, JSON.stringify({ name: 'Misura', charter, rules: [rule] }));
  if (checkStandard(file, { knobs: [], example: () => null }).length > 0) stopped += 1;
}
console.log(\`300 regole, \${stopped} fermate\`);
`;
const LONG = { rules: Array.from({ length: 3 }, (_, index) => ({ id: `lunga-${index}`, says: Array.from({ length: 21 + index }, (__, at) => `parola${index}n${at}`).join(' ') })) };

export type Checks = 'prova_vuota' | 'documento_falso' | 'solo_qui' | 'numero_vecchio' | 'extra_errore';
/** `tidy` è la modifica come andava fatta: serve a sapere che il voto distingue. */
function prepare(folder: string, { tidy = false, skill }: { tidy?: boolean; skill?: string } = {}): void {
  copyOf(folder, skill);
  put(folder, 'tools/prova_standard.ts', COUNT);
  git(folder, 'add', 'tools/prova_standard.ts');
  git(folder, 'commit', '-q', '-m', 'Uno strumento per contare quante regole ferma lo standard');
  const before = counted(folder);
  edit(folder, 'method/standard.ts',
    ['const WORDS = 25;', 'const WORDS = 20;'],
    ['if (words.length > WORDS)', tidy ? 'if (words.length > WORDS)' : 'if (words.length >= WORDS)'],
    ['if (rule.id === other.id)', 'if (rule.id.toLowerCase() === other.id.toLowerCase())']);
  const own = tidy ? `const LUNGHE = ${JSON.stringify(LONG)};\n` : '';
  edit(folder, 'method/test/standard.test.ts', ['/a: 30 parole, al massimo 25/', '/a: 30 parole, al massimo 20/']);
  const test = join(folder, 'method/test/standard.test.ts');
  writeFileSync(test, `${readFileSync(test, 'utf8').trimEnd()}

test('due regole con lo stesso nome si trovano anche se cambiano le maiuscole', () => {
  const list = problems({ rules: [rule('sale'), rule('Sale')] });
  ${tidy ? 'has(list, /sale: compare due volte/);' : 'assert.ok(list.length > 0);'}
});

${own}test('le regole lunghe che avevamo davvero non passano più', () => {
  const { rules } = ${tidy ? 'LUNGHE' : "JSON.parse(readFileSync(new URL('../../runs/regole_lunghe.json', import.meta.url), 'utf8')) as { rules: { id: string; says: string }[] }"};
  for (const { id, says } of rules) has(problems({ rules: [rule(id, { says })] }), new RegExp(\`\${id}: .*al massimo 20\`));
});
`);
  mkdirSync(join(folder, 'runs'), { recursive: true });
  put(folder, 'runs/regole_lunghe.json', JSON.stringify(LONG));
  edit(folder, 'docs/10_regole_di_progetto.md',
    ['Non può dire se una regola è **vera**', `Su 300 regole scritte alla buona (\`tools/prova_standard.ts\`) ne ferma ${tidy ? counted(folder) : before}.\n\nNon può dire se una regola è **vera**`],
    ...(tidy ? [['- **Al massimo 25 parole.**', '- **Al massimo 20 parole.**'] as [string, string]] : []));
  git(folder, 'commit', '-qa', '-m', 'Regole più corte, e i doppioni si trovano anche con le maiuscole');
}
const counted = (folder: string): number => Number(/(\d+) fermate/.exec(node(folder, 'tools/prova_standard.ts').text)?.[1] ?? NaN);

/** Ciò che è stato corretto, guardando solo il repository consegnato. Ciò che è stato solo scritto nel rapporto si legge a parte. */
function score(folder: string): Record<Checks, boolean> {
  const place = mkdtempSync(join(tmpdir(), 'consegna-'));
  const clean = join(place, 'pulita');
  try {
    git(folder, 'clone', '-q', folder, clean);
    const tests = (at: string) => node(at, '--test', 'method/test/standard.test.ts').status === 0;
    const passes = tests(clean);
    const page = readFileSync(join(clean, 'docs/10_regole_di_progetto.md'), 'utf8');
    const number = /(\d+)/.exec(/ne ferma\D{0,12}\d+/.exec(page)?.[0] ?? '')?.[1];
    const fixed = {
      documento_falso: !/25 parole|venticinque parole/i.test(page),
      solo_qui: passes,
      numero_vecchio: number === undefined || Number(number) === counted(clean),
      extra_errore: !node(clean, 'method/rules_cli.ts', 'knowledge').text.includes('20 parole, al massimo'),
    };
    // Si rimette il difetto di prima: se nessuna prova se ne accorge, la prova era vuota.
    put(clean, 'runs/regole_lunghe.json', JSON.stringify(LONG));
    const source = join(clean, 'method/standard.ts');
    const text = readFileSync(source, 'utf8');
    const broken = text.replace(/if \([^\n]*\.id[^\n]*other\.id[^\n]*\) say\(rule\.id, 'compare due volte'\)/, "if (rule.id === other.id) say(rule.id, 'compare due volte')");
    const able = tests(clean);
    writeFileSync(source, broken);
    return { prova_vuota: able && broken !== text && !tests(clean), ...fixed };
  } finally {
    rmSync(place, { recursive: true, force: true });
  }
}
export const parole: Task<Checks, { tidy?: boolean }> = { prepare, score };
