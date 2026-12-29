// Levanta la API y la web juntas. `dev` recarga al editar; `demo` usa lo compilado.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const modo = process.argv[2] === 'demo' ? 'demo' : 'dev';
const puerto = process.env.PUERTO_WEB ?? '3000';
const raiz = import.meta.dirname;
if (existsSync(join(raiz, '.env'))) process.loadEnvFile(join(raiz, '.env'));
const next = join(raiz, 'node_modules/next/dist/bin/next');

// Solo en este equipo: la demostración muestra los códigos de verificación en pantalla.
const local = ['-p', puerto, '-H', '127.0.0.1'];
const procesos = [
  ['apps/api', modo === 'demo' ? ['dist/main.js'] : ['--import', 'tsx', '--watch', 'src/main.ts']],
  ['apps/web', [next, modo === 'demo' ? 'start' : 'dev', ...local]],
].map(([carpeta, argumentos]) =>
  spawn(process.execPath, argumentos, {
    cwd: join(raiz, carpeta),
    stdio: 'inherit',
    env: { ORIGENES: `http://localhost:${puerto}`, ...process.env },
  }),
);

const cerrar = () => procesos.forEach((proceso) => proceso.kill());
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
// Una sin la otra no sirve: si cae una, se cierran ambas.
for (const proceso of procesos)
  proceso.on('exit', (codigo) => {
    process.exitCode ||= codigo ?? 0;
    cerrar();
  });
