import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { geohash, type Cupo, type Plan, type Reporte } from '@movilidad/shared';
import { io } from 'socket.io-client';
import { BaseDatos, SISTEMA } from '../src/base/base-datos.ts';
import { ACCESO_SEGUNDOS } from '../src/comun/tokens.ts';
import { Reportes } from '../src/reportes/reportes.ts';
import { CLAVE, Cliente, levantar, ORIGEN, type Servidor } from './servidor.ts';

const ADMIN = 'admin@ejemplo.co';
const PLAZA = { lat: 5.53242, lon: -73.3616 };
const UPTC = { lat: 5.5522, lon: -73.35804 };
const BOGOTA = { lat: 4.65, lon: -74.05 };
/** Dentro del recuadro que acepta el esquema, pero fuera del municipio y lejos de toda ruta. */
const FUERA = { lat: 5.42, lon: -73.22 };

let servidor: Servidor;
let base: BaseDatos;
const nuevo = () => new Cliente(servidor.url);

beforeAll(async () => {
  servidor = await levantar({ ADMIN_CORREO: ADMIN });
  base = servidor.app.get(BaseDatos);
}, 180_000);
afterAll(() => servidor?.app.close());

describe('viajes', () => {
  it('planea un viaje cuyos tramos se conectan', async () => {
    const { estado, datos } = await nuevo().pedir('POST', '/viajes/planear', {
      origen: UPTC,
      destino: PLAZA,
      salida: '2026-03-04T12:00:00-05:00',
    });
    const plan = datos as Plan;
    expect(estado).toBe(200);
    expect(plan.servicio).toBe('normal');
    expect(plan.pasaje).toBe(2600);
    expect(plan.opciones.length).toBeGreaterThan(1);
    for (const { tramos, minutos } of plan.opciones) {
      expect(minutos).toBeLessThan(90);
      expect(tramos.some((t) => t.modo === 'bus')).toBe(true);
      for (const tramo of tramos.filter((t) => t.modo === 'bus'))
        expect(tramo.linea.length).toBeGreaterThan(1);
    }
  });

  it('resuelve con transbordo cuando no hay ruta directa', async () => {
    const { datos } = await nuevo().pedir('POST', '/viajes/planear', {
      origen: { lat: 5.54402, lon: -73.36927 },
      destino: { lat: 5.5145, lon: -73.3645 },
    });
    const buses = (datos as Plan).opciones.map(
      (o) => o.tramos.filter((t) => t.modo === 'bus').length,
    );
    expect(Math.max(...buses)).toBe(2);
  });

  it('avisa cuando no hay servicio', async () => {
    const { datos } = await nuevo().pedir('POST', '/viajes/planear', {
      origen: UPTC,
      destino: PLAZA,
      salida: '2026-03-04T23:00:00-05:00',
    });
    expect(datos.servicio).toBe('sin-servicio');
  });

  it('cotiza un taxi con sus recargos', async () => {
    const { datos } = await nuevo().pedir('POST', '/viajes/taxi', {
      origen: UPTC,
      destino: { lat: 5.53088, lon: -73.34496 },
      salida: '2026-03-04T21:00:00-05:00',
    });
    expect(datos.recargos.map((r: { concepto: string }) => r.concepto)).toEqual([
      'Nocturno',
      'Por pedirlo',
      'Terminal',
    ]);
    expect(datos.maximo).toBeGreaterThanOrEqual(datos.minimo);
  });

  it.each([
    ['fuera de la zona', { origen: BOGOTA, destino: PLAZA }],
    [
      'inyección SQL',
      { origen: { lat: "5.5'; drop table usuarios; --", lon: -73.3 }, destino: PLAZA },
    ],
    ['campos de más', { origen: UPTC, destino: PLAZA, admin: true }],
    ['sin cuerpo', undefined],
  ])('rechaza datos inválidos: %s', async (_caso, cuerpo) => {
    expect((await nuevo().pedir('POST', '/viajes/planear', cuerpo)).estado).toBe(400);
  });
});

describe('cuenta', () => {
  it('registra, verifica y entrega cookies que JavaScript no puede leer', async () => {
    const cliente = nuevo();
    const correo = 'cookies@ejemplo.co';
    await cliente.pedir('POST', '/cuenta/registro', { nombre: 'Ana', correo, clave: CLAVE });
    const codigo = await cliente.codigo(correo);
    const { encabezados } = await cliente.pedir('POST', '/cuenta/verificar', { correo, codigo });
    const cookies = encabezados.getSetCookie();
    expect(cookies).toHaveLength(2);
    for (const cookie of cookies) {
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('Secure');
      expect(cookie).toContain('SameSite=Strict');
    }
    expect(cookies[0]).toContain(`Max-Age=${ACCESO_SEGUNDOS}`);
    const { datos } = await cliente.pedir('GET', '/cuenta');
    expect(datos).toMatchObject({ nombre: 'Ana', correo, rol: 'pasajero' });
  });

  it('responde igual si el correo ya está registrado', async () => {
    const correo = 'repetido@ejemplo.co';
    await nuevo().registrarse(correo);
    const cliente = nuevo();
    const intento = (c: string) =>
      cliente.pedir('POST', '/cuenta/registro', {
        nombre: 'Eva',
        correo: c,
        clave: 'otra clave larga',
      });
    const [existente, inexistente] = [await intento(correo), await intento('libre@ejemplo.co')];
    expect([existente.estado, existente.datos]).toEqual([inexistente.estado, inexistente.datos]);
    // Y no cambia la contraseña de la cuenta que ya existe.
    const { estado } = await nuevo().pedir('POST', '/cuenta/entrar', { correo, clave: CLAVE });
    expect(estado).toBe(204);
  });

  it('anula el código tras cinco intentos', async () => {
    const cliente = nuevo();
    const correo = 'fuerza@ejemplo.co';
    await cliente.pedir('POST', '/cuenta/registro', { nombre: 'Leo', correo, clave: CLAVE });
    const codigo = await cliente.codigo(correo);
    const errado = codigo === '000000' ? '000001' : '000000';
    for (let i = 0; i < 5; i++)
      await cliente.pedir('POST', '/cuenta/verificar', { correo, codigo: errado });
    expect((await cliente.pedir('POST', '/cuenta/verificar', { correo, codigo })).estado).toBe(400);
  });

  it('limita los intentos contra una cuenta aunque cambie la IP', async () => {
    const correo = 'victima@ejemplo.co';
    const estados = [];
    for (let i = 0; i < 11; i++)
      estados.push((await nuevo().pedir('POST', '/cuenta/entrar', { correo, clave: 'x' })).estado);
    expect(estados.at(0)).toBe(401);
    expect(estados.at(-1)).toBe(429);
  });

  it('rota el token de renovación y cierra la sesión si se reutiliza', async () => {
    const cliente = await nuevo().registrarse('rota@ejemplo.co');
    const robadas = new Map(cliente.cookies);
    expect((await cliente.pedir('POST', '/cuenta/renovar')).estado).toBe(204);

    const ladron = nuevo();
    for (const [nombre, valor] of robadas) ladron.cookies.set(nombre, valor);
    expect((await ladron.pedir('POST', '/cuenta/renovar')).estado).toBe(401);
    // El token legítimo también queda anulado.
    expect((await cliente.pedir('POST', '/cuenta/renovar')).estado).toBe(401);
  });

  it('no acepta un token de acceso alterado', async () => {
    const cliente = await nuevo().registrarse('altera@ejemplo.co');
    const [encabezado, contenido, firma] = cliente.cookies.get('__Host-acceso')!.split('.');
    const datos = JSON.parse(Buffer.from(contenido!, 'base64url').toString());
    const falso = Buffer.from(JSON.stringify({ ...datos, rol: 'admin' })).toString('base64url');
    cliente.cookies.set('__Host-acceso', `${encabezado}.${falso}.${firma}`);
    expect((await cliente.pedir('GET', '/cuenta')).estado).toBe(401);
    const sinFirma = Buffer.from('{"alg":"none"}').toString('base64url');
    cliente.cookies.set('__Host-acceso', `${sinFirma}.${falso}.`);
    expect((await cliente.pedir('GET', '/cuenta')).estado).toBe(401);
  });

  it('cambia la contraseña con código y cierra las otras sesiones', async () => {
    const correo = 'olvida@ejemplo.co';
    const cliente = await nuevo().registrarse(correo);
    await cliente.pedir('POST', '/cuenta/recuperar', { correo });
    await expect
      .poll(
        async () => (await cliente.pedir('POST', '/cuenta/buzon-demo', { correo })).datos.asunto,
      )
      .toContain('contraseña');
    const codigo = await cliente.codigo(correo);
    const clave = 'mi clave nueva y larga';
    expect((await cliente.pedir('POST', '/cuenta/clave', { correo, codigo, clave })).estado).toBe(
      204,
    );
    expect((await cliente.pedir('POST', '/cuenta/renovar')).estado).toBe(401);
    expect((await nuevo().pedir('POST', '/cuenta/entrar', { correo, clave })).estado).toBe(204);
  });

  it('borra la cuenta solo con la contraseña', async () => {
    const cliente = await nuevo().registrarse('adios@ejemplo.co');
    expect((await cliente.pedir('DELETE', '/cuenta', { clave: 'otra' })).estado).toBe(403);
    expect((await cliente.pedir('DELETE', '/cuenta', { clave: CLAVE })).estado).toBe(204);
    const { estado } = await nuevo().pedir('POST', '/cuenta/entrar', {
      correo: 'adios@ejemplo.co',
      clave: CLAVE,
    });
    expect(estado).toBe(401);
  });
});

describe('permisos', () => {
  it.each([
    ['GET', '/cuenta'],
    ['POST', '/reportes'],
    ['GET', '/carpool'],
    ['PATCH', '/cuenta/rol'],
  ])('%s %s exige sesión', async (metodo, ruta) => {
    expect((await nuevo().pedir(metodo, ruta, metodo === 'GET' ? undefined : {})).estado).toBe(401);
  });

  it('rechaza escrituras desde otro sitio', async () => {
    const cliente = await nuevo().registrarse('csrf@ejemplo.co');
    const { estado } = await cliente.pedir('POST', '/cuenta/salir', undefined, {
      Origin: 'https://malo.example',
    });
    expect(estado).toBe(403);
  });

  it('solo un administrador cambia roles', async () => {
    const correo = 'comun@ejemplo.co';
    const comun = await nuevo().registrarse(correo);
    const cambio = { correo, rol: 'admin' };
    expect((await comun.pedir('PATCH', '/cuenta/rol', cambio)).estado).toBe(403);
    const admin = await nuevo().registrarse(ADMIN);
    expect((await admin.pedir('PATCH', '/cuenta/rol', { correo, rol: 'moderador' })).estado).toBe(
      204,
    );
  });

  it('limita peticiones por IP y no se deja engañar por X-Forwarded-For', async () => {
    const cliente = nuevo();
    let ultimo = 200;
    for (let i = 0; i < 160 && ultimo !== 429; i++) {
      // El proxy de confianza agrega la IP real al final; lo anterior lo pone el atacante.
      const encabezados = { 'X-Forwarded-For': `9.9.9.${i}, ${cliente.ip}` };
      ultimo = (await cliente.pedir('GET', '/salud', undefined, encabezados)).estado;
    }
    expect(ultimo).toBe(429);
  });

  it('las políticas de fila protegen aunque la consulta no filtre', async () => {
    const [ana, beto] = [
      await nuevo().registrarse('ana@ejemplo.co'),
      await nuevo().registrarse('beto@ejemplo.co'),
    ];
    const { id } = (await ana.pedir('GET', '/cuenta')).datos;
    const como = { rol: 'pasajero', usuario: id } as const;
    const correos = await base.como(como, (q) => q.consultar('select correo from usuarios'));
    expect(correos).toEqual([{ correo: 'ana@ejemplo.co' }]);
    expect(await base.como(como, (q) => q.consultar('select * from sesiones'))).toEqual([]);
    expect(
      await base.como(como, (q) => q.consultar(`update usuarios set rol = 'admin' returning id`)),
    ).toEqual([]);
    expect((await beto.pedir('GET', '/cuenta')).datos.rol).toBe('pasajero');
  });
});

describe('reportes', () => {
  it('publica una ubicación aproximada, avisa en vivo y no revela al autor', async () => {
    const autor = await nuevo().registrarse('reporta@ejemplo.co');
    const socket = io(new URL(servidor.url).origin, {
      path: '/api/tiempo-real',
      addTrailingSlash: false,
      extraHeaders: { Origin: ORIGEN },
    });
    await new Promise((listo) => socket.on('connect', () => listo(undefined)));
    const aviso = new Promise<Reporte>((listo) => socket.on('reporte', listo));

    const { estado, datos } = await autor.pedir('POST', '/reportes', {
      tipo: 'trancon',
      punto: PLAZA,
    });
    expect(estado).toBe(201);
    expect(datos.punto).not.toEqual(PLAZA);
    expect(Math.abs(datos.punto.lat - PLAZA.lat)).toBeLessThan(0.001);
    expect((await aviso).id).toBe(datos.id);
    socket.close();

    const lista = (await nuevo().pedir('GET', '/reportes')).datos;
    expect(Object.keys(lista[0])).not.toContain('autor');
    const guardado = await base.como(SISTEMA, (q) =>
      q.consultar('select celda from reportes where id = $1', [datos.id]),
    );
    expect(guardado).toEqual([{ celda: geohash(PLAZA.lat, PLAZA.lon) }]);
  });

  it('no deja conectar el tiempo real desde otro sitio', async () => {
    const socket = io(new URL(servidor.url).origin, {
      path: '/api/tiempo-real',
      addTrailingSlash: false,
      extraHeaders: { Origin: 'https://malo.example' },
      reconnection: false,
    });
    await expect(
      new Promise((listo, fallo) => {
        socket.on('connect', () => listo(undefined));
        socket.on('connect_error', fallo);
      }),
    ).rejects.toThrow();
    socket.close();
  });

  it('rechaza puntos fuera de la zona y repetidos', async () => {
    const cliente = await nuevo().registrarse('lejos@ejemplo.co');
    const reportar = (punto: object) =>
      cliente.pedir('POST', '/reportes', { tipo: 'desvio', punto });
    expect((await reportar(BOGOTA)).estado).toBe(400);
    expect((await reportar(FUERA)).estado).toBe(422);
    expect((await reportar(UPTC)).estado).toBe(201);
    expect((await reportar(UPTC)).estado).toBe(409);
  });

  it('retira un reporte cuando la comunidad lo rechaza', async () => {
    const autor = await nuevo().registrarse('miente@ejemplo.co');
    const { id } = (
      await autor.pedir('POST', '/reportes', { tipo: 'bus-lleno', punto: PLAZA, ruta: 'R1' })
    ).datos;
    const votar = (cliente: Cliente) =>
      cliente.pedir('POST', `/reportes/${id}/voto`, { vale: false });
    expect((await votar(autor)).estado).toBe(403);
    const primero = await nuevo().registrarse('v1@ejemplo.co');
    expect((await votar(primero)).estado).toBe(204);
    expect((await votar(primero)).estado).toBe(409);
    await votar(await nuevo().registrarse('v2@ejemplo.co'));
    await votar(await nuevo().registrarse('v3@ejemplo.co'));
    const { datos } = await nuevo().pedir('GET', '/reportes');
    expect(datos.some((r: Reporte) => r.id === id)).toBe(false);
    expect((await autor.pedir('GET', '/cuenta')).datos.reputacion).toBe(-3);
  });

  it('solo el autor o moderación retiran un reporte', async () => {
    const autor = await nuevo().registrarse('dueno@ejemplo.co');
    const { id } = (await autor.pedir('POST', '/reportes', { tipo: 'desvio', punto: PLAZA })).datos;
    const ajeno = await nuevo().registrarse('ajeno@ejemplo.co');
    expect((await ajeno.pedir('DELETE', `/reportes/${id}`)).estado).toBe(404);
    expect((await autor.pedir('DELETE', `/reportes/${id}`)).estado).toBe(204);
  });

  it('borra lo vencido', async () => {
    await base.como(SISTEMA, (q) =>
      q.consultar(`update reportes set expira_en = now() - interval '1 second'`),
    );
    expect((await nuevo().pedir('GET', '/reportes')).datos).toEqual([]);
    await servidor.app.get(Reportes).limpiar();
    const [{ n } = { n: -1 }] = await base.como(SISTEMA, (q) =>
      q.consultar<{ n: number }>('select count(*)::int n from reportes'),
    );
    expect(n).toBe(0);
  });
});

describe('viajes compartidos universitarios', () => {
  const viaje = () => ({
    universidad: 'uptc',
    haciaUniversidad: true,
    punto: PLAZA,
    salida: new Date(Date.now() + 3_600_000).toISOString(),
    cupos: 1,
  });
  const listar = async (cliente: Cliente) =>
    (await cliente.pedir('GET', '/carpool')).datos as Cupo[];

  it('exige correo institucional verificado', async () => {
    const comun = await nuevo().registrarse('sin.edu@ejemplo.co');
    expect((await comun.pedir('GET', '/carpool')).estado).toBe(403);
    const truco = await nuevo().registrarse('truco@edu.co.ejemplo.com');
    expect((await truco.pedir('GET', '/carpool')).estado).toBe(403);
  });

  it('comparte los correos solo tras aceptar, y no vende más cupos de los que hay', async () => {
    const conductor = await nuevo().registrarse('conductor@uptc.edu.co');
    const [uno, dos] = [
      await nuevo().registrarse('uno@uptc.edu.co'),
      await nuevo().registrarse('dos@usantoto.edu.co'),
    ];
    expect((await conductor.pedir('POST', '/carpool', viaje())).estado).toBe(204);
    const [publicado] = await listar(uno);
    expect(publicado).toMatchObject({ cupos: 1, esMio: false, solicitudes: [] });

    for (const pasajero of [uno, dos])
      expect((await pasajero.pedir('POST', `/carpool/${publicado!.id}/solicitudes`)).estado).toBe(
        204,
      );
    // Cada pasajero ve solo su solicitud, y aún sin contacto.
    expect((await listar(uno))[0]!.solicitudes).toHaveLength(1);
    expect((await listar(uno))[0]!.solicitudes[0]!.contacto).toBeNull();

    const recibidas = (await listar(conductor))[0]!.solicitudes;
    expect(recibidas).toHaveLength(2);
    const responder = (quien: Cliente, id: string) =>
      quien.pedir('PATCH', `/carpool/solicitudes/${id}`, { aceptar: true });
    expect((await responder(uno, recibidas[0]!.id)).estado).toBe(404);
    expect((await responder(conductor, recibidas[0]!.id)).estado).toBe(204);
    expect((await responder(conductor, recibidas[1]!.id)).estado).toBe(409);

    const estados = [...(await listar(uno)), ...(await listar(dos))].map((v) => v.solicitudes[0]);
    expect(estados.map((s) => s!.estado).sort()).toEqual(['aceptada', 'pendiente']);
    expect(estados.find((s) => s!.estado === 'aceptada')!.contacto).toBe('conductor@uptc.edu.co');
  });
});

describe('compartir viaje', () => {
  it('la invitación sirve una vez y el servidor solo ve texto cifrado', async () => {
    const dueno = nuevo();
    const { datos: enlace } = await dueno.pedir('POST', '/compartir', { minutos: 30 });
    const ruta = `/compartir/${enlace.id}`;
    const llave = (clave: string) => ({ Authorization: `Bearer ${clave}` });
    const cifrado = 'A'.repeat(60);

    const abrir = () => nuevo().pedir('POST', `${ruta}/abrir`, { invitacion: enlace.invitacion });
    const { datos: visor } = await abrir();
    expect((await abrir()).estado).toBe(410);

    const mandar = (clave: string) => dueno.pedir('PUT', ruta, { cifrado }, llave(clave));
    expect((await mandar(visor.claveVisor)).estado).toBe(410);
    expect((await mandar(enlace.claveDueno)).estado).toBe(204);
    const ver = (clave: string) => nuevo().pedir('GET', ruta, undefined, llave(clave));
    expect((await ver('x')).estado).toBe(410);
    expect((await ver(visor.claveVisor)).datos.cifrado).toBe(cifrado);

    await dueno.pedir('DELETE', ruta, undefined, llave(enlace.claveDueno));
    expect((await ver(visor.claveVisor)).estado).toBe(410);
  });
});

it('los errores no muestran detalles internos y las respuestas llevan encabezados seguros', async () => {
  const cliente = await nuevo().registrarse('error@ejemplo.co');
  const malo = await cliente.pedir('DELETE', '/reportes/no-es-uuid');
  expect(malo.estado).toBe(400);
  expect(JSON.stringify(malo.datos)).not.toMatch(/select|postgres|stack/i);
  expect(malo.encabezados.get('x-powered-by')).toBeNull();
  expect(malo.encabezados.get('x-content-type-options')).toBe('nosniff');
  expect(malo.encabezados.get('content-security-policy')).toBeTruthy();
});
