import { crearAplicacion } from './aplicacion.ts';
import { leerConfig } from './config.ts';

const config = leerConfig();
const app = await crearAplicacion(config);
// La demostración no se abre a la red: muestra los códigos de verificación.
// El proxy reutiliza conexiones: si la API las cierra primero, alguna petición se pierde.
const http = app.getHttpServer();
http.keepAliveTimeout = 75_000;
http.headersTimeout = 80_000;
await app.listen(config.puerto, config.demo ? '127.0.0.1' : '0.0.0.0');
console.log(`API en http://localhost:${config.puerto}/api/docs${config.demo ? ' (demo)' : ''}`);
