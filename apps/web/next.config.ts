import type { NextConfig } from 'next';

const esDesarrollo = process.env.NODE_ENV === 'development';

/** La API se sirve bajo el mismo dominio: las cookies son propias y no hace falta CORS. */
const API = process.env.API_URL ?? 'http://127.0.0.1:4000';
// Sin esto el sitio se publicaría sin API, o sin poder registrarse, y la compilación no lo notaría.
if (process.env.VERCEL_ENV === 'production')
  for (const nombre of ['API_URL', 'CLAVE_PROXY', 'NEXT_PUBLIC_TURNSTILE_LLAVE'])
    if (!process.env[nombre]) throw new Error(`Falta la variable ${nombre} en Vercel`);
const TURNSTILE = process.env.NEXT_PUBLIC_TURNSTILE_LLAVE
  ? ' https://challenges.cloudflare.com'
  : '';

const csp = [
  "default-src 'self'",
  // Next inserta scripts en línea en páginas estáticas; en desarrollo además usa eval.
  `script-src 'self' 'unsafe-inline'${esDesarrollo ? " 'unsafe-eval'" : ''}${TURNSTILE}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "worker-src 'self' blob:",
  `connect-src 'self' https://tiles.openfreemap.org https://s3.amazonaws.com${esDesarrollo ? ' ws:' : ''}`,
  `frame-src${TURNSTILE || " 'none'"}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const config: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  transpilePackages: ['@movilidad/shared', '@movilidad/datos'],
  rewrites: async () => [{ source: '/api/:path*', destination: `${API}/api/:path*` }],
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: csp },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
      ],
    },
  ],
};

export default config;
