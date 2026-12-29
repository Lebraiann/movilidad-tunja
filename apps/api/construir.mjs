import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

const { dependencies } = JSON.parse(await readFile('package.json', 'utf8'));

await build({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/main.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  // Los paquetes propios están en TypeScript y se incluyen; los de terceros se instalan.
  external: Object.keys(dependencies).filter((nombre) => !nombre.startsWith('@movilidad/')),
});
