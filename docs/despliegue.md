# Despliegue

La web va en Vercel, la API y Redis en Railway, y PostgreSQL en Supabase. Resend envía los correos y Cloudflare Turnstile frena los registros automáticos.

```mermaid
flowchart LR
  N[Navegador] --> V[Vercel: web]
  V -->|/api con CLAVE_PROXY| A[Railway: API]
  A --> R[(Railway: Redis)]
  A -->|TLS verificado| S[(Supabase: PostgreSQL + PostGIS)]
  A --> C[Resend y Turnstile]
```

El navegador solo habla con la web. La API rechaza lo que no traiga la clave compartida, salvo `/api/salud`.

## Antes de empezar

- Cuentas en Vercel, Railway, Supabase, Resend y Cloudflare. Revisa el precio y las condiciones de cada plan.
- Un dominio propio: Resend lo exige para enviar a cualquier destinatario. Esta guía usa `https://tu-dominio`.

Genera dos secretos distintos, uno para `JWT_SECRETO` y otro para `CLAVE_PROXY`. Ejecuta esto dos veces:

```sh
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Guárdalos en un gestor de contraseñas. No los pongas en archivos del repositorio ni en mensajes.

## 1. Supabase

1. Crea un proyecto. Elige la región más cercana a la de Railway.
2. En **Database > Extensions**, activa `postgis` en el esquema `extensions`.
3. En **Integrations > Data API**, desactívala. La aplicación no la usa.
4. En **Connect > Session pooler**, copia la dirección. Es `DATABASE_URL`: reemplaza la contraseña y no agregues `sslmode`. Si la contraseña tiene símbolos como `#` o `&`, codifícalos.
5. En **Database > Settings > SSL Configuration**, descarga el certificado. Su contenido es `DATABASE_CA`.

La API crea sus tablas al arrancar, en el esquema `movilidad`.

> El plan gratuito pausa los proyectos con poca actividad durante siete días.

## 2. Resend y Turnstile

1. En Resend, verifica tu dominio y crea una llave que solo permita enviar. Es `RESEND_API_KEY`.
2. En Cloudflare Turnstile, crea un widget para tu dominio. La llave del sitio es `NEXT_PUBLIC_TURNSTILE_LLAVE` y la secreta, `TURNSTILE_SECRETO`.

## 3. Railway

La configuración está en [.railway/railway.ts](../.railway/railway.ts). Desde la raíz del repositorio, después de `npm install`:

```sh
npm install -g @railway/cli
railway login
railway init
railway config plan
railway config apply
```

Lee lo que muestra `plan` antes de aplicar: debe agregar dos servicios, `api` y `redis`, y no borrar nada. Railway pedirá acceso al repositorio en GitHub.

En el panel, abre el servicio `api` y agrega estas variables. `REDIS_URL` se conecta sola.

| Variable            | Valor                                                              |
| ------------------- | ------------------------------------------------------------------ |
| `ORIGENES`          | `https://tu-dominio`, sin barra final                              |
| `CLAVE_PROXY`       | El primer secreto                                                  |
| `JWT_SECRETO`       | El segundo secreto                                                 |
| `DATABASE_URL`      | La dirección del _session pooler_                                  |
| `DATABASE_CA`       | El certificado completo, con sus líneas `BEGIN` y `END`            |
| `RESEND_API_KEY`    | La llave de Resend                                                 |
| `CORREO_REMITENTE`  | Por ejemplo, `Movilidad Tunja <no-responder@tu-dominio>`           |
| `TURNSTILE_SECRETO` | La llave secreta de Turnstile                                      |
| `ADMIN_CORREO`      | Opcional. Recibe el rol de administración al verificar ese correo. |

Mientras falte alguna obligatoria, la API no arranca y el registro dice cuál. Cuando esté activa, crea su dirección pública:

```sh
railway domain --service api
```

Comprueba que `https://LA-DIRECCION/api/salud` responda `{"estado":"ok"}`.

## 4. Vercel

1. Importa el repositorio y pon **Root Directory** en `apps/web`. Deja activa la opción que incluye archivos fuera de esa carpeta.
2. Agrega estas variables para **Production** antes de desplegar:

| Variable                      | Valor                                                  |
| ----------------------------- | ------------------------------------------------------ |
| `API_URL`                     | `https://LA-DIRECCION` de Railway, sin `/api` al final |
| `CLAVE_PROXY`                 | El mismo valor que en Railway                          |
| `NEXT_PUBLIC_TURNSTILE_LLAVE` | La llave del sitio de Turnstile                        |

3. Agrega tu dominio en **Settings > Domains** y despliega.

`API_URL` y la llave de Turnstile se fijan al compilar: si las cambias, vuelve a desplegar. No les des estos valores a las vistas previas: compartirían la base de producción.

## 5. Comprobar

- Abre el sitio y planea un viaje.
- Crea una cuenta: el código debe llegar por correo.
- Publica un aviso con el sitio abierto en otro dispositivo: debe aparecer sin recargar.
- `https://LA-DIRECCION/api/rutas` debe responder 403.

| Síntoma                                       | Causa probable                                                 |
| --------------------------------------------- | -------------------------------------------------------------- |
| "Acceso no permitido"                         | `CLAVE_PROXY` no es igual en Vercel y Railway                  |
| "Origen no permitido"                         | `ORIGENES` no coincide con la dirección que abres              |
| `self-signed certificate` en el registro      | Falta `DATABASE_CA` o está incompleta                          |
| `SELF_SIGNED_CERT` aunque está `DATABASE_CA`  | `DATABASE_URL` trae `sslmode`, que reemplaza esa configuración |
| La API se conecta en tu equipo, no en Railway | Usaste la conexión directa, que es IPv6, no el _pooler_        |

## Mantenimiento

- **Una sola instancia:** no subas `replicas`. Los avisos en vivo solo llegan a quien está conectado al mismo proceso.
- **Cambiar `JWT_SECRETO`** cierra todas las sesiones y anula los enlaces y códigos vigentes.
- **Cambiar `CLAVE_PROXY`** interrumpe el servicio hasta actualizarla en ambos lados.
- **Copias de seguridad:** confirma qué incluye tu plan de Supabase antes de tener usuarios reales.
- **Datos personales:** guardas nombres y correos. Antes de abrirla al público, publica una política de tratamiento de datos (Ley 1581 de 2012).

## Qué está probado

En cada cambio, la integración continua ejecuta las pruebas contra PostgreSQL con PostGIS y Redis reales, con un dueño que no es superusuario, y arranca la imagen en modo producción. No se ha probado contra cuentas reales de Vercel, Railway, Supabase, Resend ni Turnstile.
