import { useEffect, useRef, useState, type ReactNode } from 'react';
import { mensajeDe, pedir } from '@/lib/api';
import type { Sesion } from '@/lib/sesion';
import { Antibot, LLAVE_ANTIBOT } from './antibot';
import { IconoCerrar } from './iconos';

type Paso = 'entrar' | 'registro' | 'verificar' | 'recuperar' | 'clave';

const TITULOS: Record<Paso, string> = {
  entrar: 'Entrar',
  registro: 'Crear cuenta',
  verificar: 'Revisa tu correo',
  recuperar: 'Cambiar contraseña',
  clave: 'Contraseña nueva',
};
const ROLES = {
  pasajero: 'Pasajero',
  conductor_verificado: 'Universitario verificado',
  moderador: 'Moderación',
  admin: 'Administración',
};

const Campo = ({ etiqueta, ...resto }: { etiqueta: string } & React.ComponentProps<'input'>) => (
  <label className="block text-sm font-semibold">
    {etiqueta}
    <input required className="campo mt-1 font-normal" {...resto} />
  </label>
);

export function Cuenta({ sesion, alCerrar }: { sesion: Sesion; alCerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  useEffect(() => dialogo.current?.showModal(), []);

  return (
    <dialog
      ref={dialogo}
      onClose={alCerrar}
      onClick={(evento) => evento.target === dialogo.current && dialogo.current.close()}
      aria-label="Cuenta"
      className="papel m-auto w-[min(92vw,400px)] rounded-2xl text-tinta backdrop:bg-black/50"
    >
      <div className="relative p-5">
        <button
          type="button"
          aria-label="Cerrar"
          className="absolute top-3 right-3 rounded-lg p-2"
          onClick={() => dialogo.current?.close()}
        >
          <IconoCerrar />
        </button>
        {sesion.usuario ? (
          <Perfil sesion={sesion} usuario={sesion.usuario} />
        ) : (
          <Acceso alEntrar={() => sesion.abrir().then(() => dialogo.current?.close())} />
        )}
      </div>
    </dialog>
  );
}

function Acceso({ alEntrar }: { alEntrar: () => Promise<void> }) {
  const [paso, setPaso] = useState<Paso>('entrar');
  const [correo, setCorreo] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const [demo, setDemo] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const ir = (nuevo: Paso, mensaje: string | null = null) => {
    setPaso(nuevo);
    setAviso(mensaje);
    setDemo(null);
  };

  /** En la demostración local no salen correos: el servidor deja leer el último. */
  const leerBuzonDemo = async () => {
    const mensaje = await pedir<{ texto: string }>('/cuenta/buzon-demo', {
      metodo: 'POST',
      cuerpo: { correo },
    }).catch(() => null);
    setDemo(mensaje?.texto ?? null);
  };

  const enviar = async (datos: Record<string, string>) => {
    switch (paso) {
      case 'entrar':
        await pedir('/cuenta/entrar', {
          metodo: 'POST',
          cuerpo: { correo, clave: datos['clave'] },
        });
        return alEntrar();
      case 'registro':
        await pedir('/cuenta/registro', {
          metodo: 'POST',
          cuerpo: {
            correo,
            nombre: datos['nombre'],
            clave: datos['clave'],
            ...(LLAVE_ANTIBOT && { antibot: datos['cf-turnstile-response'] ?? '' }),
          },
        });
        ir('verificar', `Enviamos un código de 6 dígitos a ${correo}.`);
        return leerBuzonDemo();
      case 'verificar':
        await pedir('/cuenta/verificar', {
          metodo: 'POST',
          cuerpo: { correo, codigo: datos['codigo'] },
        });
        return alEntrar();
      case 'recuperar':
        await pedir('/cuenta/recuperar', { metodo: 'POST', cuerpo: { correo } });
        ir('clave', `Si ${correo} tiene cuenta, le llegará un código.`);
        return leerBuzonDemo();
      case 'clave':
        await pedir('/cuenta/clave', {
          metodo: 'POST',
          cuerpo: { correo, codigo: datos['codigo'], clave: datos['clave'] },
        });
        return ir('entrar', 'Listo. Entra con tu contraseña nueva.');
    }
  };

  const conCodigo = paso === 'verificar' || paso === 'clave';
  const enlace = (destino: Paso, texto: ReactNode) => (
    <button type="button" className="underline underline-offset-4" onClick={() => ir(destino)}>
      {texto}
    </button>
  );

  return (
    <form
      key={paso}
      className="flex flex-col gap-3"
      onSubmit={(evento) => {
        evento.preventDefault();
        const datos = Object.fromEntries(new FormData(evento.currentTarget)) as Record<
          string,
          string
        >;
        setOcupado(true);
        setAviso(null);
        enviar(datos)
          .catch((error: unknown) => setAviso(mensajeDe(error)))
          .finally(() => setOcupado(false));
      }}
    >
      <h2 className="text-xl font-extrabold">{TITULOS[paso]}</h2>
      {aviso && (
        <p role="alert" className="aviso">
          {aviso}
        </p>
      )}
      {demo && conCodigo && (
        <p className="rounded-lg border-2 border-dashed border-borde p-3 text-sm">
          <strong>Demostración local, no se envían correos.</strong> {demo}
        </p>
      )}
      {paso === 'registro' && (
        <Campo etiqueta="Nombre" name="nombre" autoComplete="name" maxLength={60} />
      )}
      {!conCodigo && (
        <Campo
          etiqueta="Correo"
          name="correo"
          type="email"
          autoComplete="email"
          value={correo}
          onChange={(evento) => setCorreo(evento.target.value)}
        />
      )}
      {conCodigo && (
        <Campo
          etiqueta="Código"
          name="codigo"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
        />
      )}
      {(paso === 'entrar' || paso === 'registro' || paso === 'clave') && (
        <Campo
          etiqueta={paso === 'entrar' ? 'Contraseña' : 'Contraseña (10 caracteres o más)'}
          name="clave"
          type="password"
          minLength={paso === 'entrar' ? 1 : 10}
          maxLength={128}
          autoComplete={paso === 'entrar' ? 'current-password' : 'new-password'}
        />
      )}
      {paso === 'registro' && <Antibot />}
      <button type="submit" disabled={ocupado} className="principal">
        {paso === 'recuperar'
          ? 'Enviarme un código'
          : TITULOS[paso === 'verificar' ? 'entrar' : paso]}
      </button>
      <p className="flex flex-wrap justify-between gap-2 text-sm">
        {paso === 'entrar' ? (
          <>
            {enlace('registro', 'Crear cuenta')}
            {enlace('recuperar', 'Olvidé mi contraseña')}
          </>
        ) : (
          enlace('entrar', 'Ya tengo cuenta')
        )}
      </p>
      {paso === 'registro' && (
        <p className="text-[0.8rem] leading-snug text-tenue">
          Guardamos tu nombre, correo y contraseña protegida con Argon2id. Nunca tus viajes. Puedes
          borrar la cuenta cuando quieras.
        </p>
      )}
    </form>
  );
}

function Perfil({ sesion, usuario }: { sesion: Sesion; usuario: NonNullable<Sesion['usuario']> }) {
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const intentar = (tarea: Promise<void>) =>
    void tarea.catch((fallo: unknown) => setError(mensajeDe(fallo)));

  return (
    <div className="flex flex-col gap-3">
      <h2 className="pr-8 text-xl font-extrabold">{usuario.nombre}</h2>
      <p className="text-sm">
        {usuario.correo}
        <span className="block text-tenue">
          {ROLES[usuario.rol]} · Reputación {usuario.reputacion}
        </span>
      </p>
      {error && (
        <p role="alert" className="aviso">
          {error}
        </p>
      )}
      <button type="button" className="principal" onClick={() => intentar(sesion.cerrar())}>
        Cerrar sesión
      </button>
      {borrando ? (
        <form
          className="flex flex-col gap-2 border-t border-borde pt-3"
          onSubmit={(evento) => {
            evento.preventDefault();
            const clave = new FormData(evento.currentTarget).get('clave');
            intentar(
              pedir('/cuenta', { metodo: 'DELETE', cuerpo: { clave } }).then(sesion.olvidar),
            );
          }}
        >
          <p className="text-sm">
            Se borran la cuenta, tus avisos y tus cupos. No se puede deshacer.
          </p>
          <Campo
            etiqueta="Escribe tu contraseña"
            name="clave"
            type="password"
            autoComplete="current-password"
          />
          <button type="submit" className="secundario">
            Borrar definitivamente
          </button>
        </form>
      ) : (
        <button
          type="button"
          className="text-sm text-tenue underline underline-offset-4"
          onClick={() => setBorrando(true)}
        >
          Borrar mi cuenta
        </button>
      )}
    </div>
  );
}
