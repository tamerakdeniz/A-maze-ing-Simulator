export interface Config {
  width: number;
  height: number;
  entry: number;
  exit: number;
  perfect: boolean;
  seed: string;
  outputFile: string;
}
export type Draft = Record<
  'WIDTH' | 'HEIGHT' | 'ENTRY' | 'EXIT' | 'PERFECT' | 'SEED' | 'OUTPUT_FILE',
  string
>;
export const defaultDraft: Draft = {
  WIDTH: '16',
  HEIGHT: '12',
  ENTRY: '0,0',
  EXIT: '15,11',
  PERFECT: 'True',
  SEED: '42',
  OUTPUT_FILE: 'maze.txt',
};
const required = ['WIDTH', 'HEIGHT', 'ENTRY', 'EXIT', 'OUTPUT_FILE', 'PERFECT'];
// Python int accepts signs, surrounding whitespace, and underscores between digits.
export function integer(s: string): bigint {
  const t = s.trim();
  if (!/^[+-]?\d(?:_?\d)*$/.test(t)) throw new Error('WIDTH, HEIGHT and SEED must be integers');
  return BigInt(t.replaceAll('_', ''));
}
export function parseConfig(text: string): Draft {
  const values: Record<string, string> = {};
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const n = line.indexOf('=');
    if (n < 0) throw new Error(`line ${i + 1}: expected KEY=VALUE`);
    const k = line.slice(0, n).trim(),
      v = line.slice(n + 1).trim();
    if (![...required, 'SEED'].includes(k)) throw new Error(`line ${i + 1}: unknown key '${k}'`);
    if (k in values) throw new Error(`line ${i + 1}: duplicate key '${k}'`);
    if (!v) throw new Error(`line ${i + 1}: empty value for ${k}`);
    values[k] = v;
  });
  const missing = required.filter((k) => !(k in values)).sort();
  if (missing.length) throw new Error(`missing settings: ${missing.join(', ')}`);
  return { SEED: '', ...values } as Draft;
}
export function exportConfig(d: Draft): string {
  return (
    '# A-Maze-ing configuration\n' +
    Object.entries(d)
      .filter(([k, v]) => k !== 'SEED' || v.trim())
      .map(([k, v]) => `${k}=${v}`)
      .join('\n') +
    '\n'
  );
}
export function freshSeed(): string {
  const a = crypto.getRandomValues(new Uint32Array(2));
  return (((BigInt(a[0]) << 32n) | BigInt(a[1])) & ((1n << 63n) - 1n)).toString();
}
export function validate(d: Draft): Config {
  const width = Number(integer(d.WIDTH)),
    height = Number(integer(d.HEIGHT));
  if (width < 1 || height < 1) throw new Error('width and height must be positive');
  if (width * height > 1000000) throw new Error('maze is limited to 1000000 cells');
  if (width * height > 625)
    throw new Error('Browser teaching limit: 625 cells (Python supports 1,000,000).');
  if (!/^(true|false)$/i.test(d.PERFECT)) throw new Error('PERFECT must be True or False');
  const coord = (s: string, name: string) => {
    const a = s.split(',');
    let x: number, y: number;
    try {
      if (a.length !== 2) throw Error();
      x = Number(integer(a[0]));
      y = Number(integer(a[1]));
    } catch {
      throw new Error(`${name} must contain two integers: x,y`);
    }
    if (x < 0 || x >= width || y < 0 || y >= height)
      throw new Error('entry and exit must be inside the maze');
    return y * width + x;
  };
  const entry = coord(d.ENTRY, 'ENTRY'),
    exit = coord(d.EXIT, 'EXIT'),
    perfect = d.PERFECT.toLowerCase() === 'true';
  if (entry === exit) throw new Error('entry and exit must be different');
  if (!perfect && (width - 1) * (height - 1) < 2)
    throw new Error('non-perfect mode needs room for two loops');
  if (!d.OUTPUT_FILE.trim()) throw new Error('OUTPUT_FILE is required');
  return {
    width,
    height,
    entry,
    exit,
    perfect,
    seed: d.SEED.trim() ? integer(d.SEED).toString() : freshSeed(),
    outputFile: d.OUTPUT_FILE.trim(),
  };
}
export const coordinates = (cell: number, c: Config) =>
  `${cell % c.width},${Math.floor(cell / c.width)}`;
