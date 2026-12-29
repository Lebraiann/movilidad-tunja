import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    '**/dist/**',
    '**/.next/**',
    '**/coverage/**',
    '**/next-env.d.ts',
    'apps/web/public/maplibre/**',
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  { files: ['apps/web/**/*.{ts,tsx}'], ...reactHooks.configs.flat.recommended },
  {
    files: ['**/*.mjs'],
    languageOptions: { globals: { process: 'readonly' } },
  },
  {
    files: ['apps/web/public/sw.js'],
    languageOptions: {
      globals: Object.fromEntries(
        ['self', 'caches', 'URL', 'Request', 'fetch'].map((nombre) => [nombre, 'readonly']),
      ),
    },
  },
  prettier,
]);
