import { defineRailway, github, preserve, project, redis, service } from 'railway/iac';

// Los valores marcados con preserve() se escriben en el panel de Railway, nunca aquí.
export default defineRailway(() => {
  const contadores = redis('redis');

  const api = service('api', {
    source: github('Lebraiann/movilidad-tunja', { branch: 'main' }),
    build: {
      builder: 'DOCKERFILE',
      dockerfilePath: 'apps/api/Dockerfile',
      watchPatterns: ['apps/api/**', 'packages/**', 'data/**', 'package-lock.json'],
    },
    healthcheck: '/api/salud',
    // El primer arranque crea las tablas y carga las rutas.
    healthcheckTimeout: 180,
    // El tiempo real vive en la memoria de un solo proceso.
    replicas: 1,
    deploy: { restartPolicyType: 'ON_FAILURE', restartPolicyMaxRetries: 5 },
    env: {
      REDIS_URL: contadores.env.REDIS_URL,
      ORIGENES: preserve(),
      CLAVE_PROXY: preserve(),
      DATABASE_URL: preserve(),
      DATABASE_CA: preserve(),
      JWT_SECRETO: preserve(),
      ADMIN_CORREO: preserve(),
      RESEND_API_KEY: preserve(),
      CORREO_REMITENTE: preserve(),
      TURNSTILE_SECRETO: preserve(),
    },
  });

  return project('movilidad-tunja', { resources: [contadores, api] });
});
