/**
 * Las tablas viven en su propio esquema: Supabase publica por HTTP las de public.
 * Se fija en cada transacción porque un agrupador de conexiones no la conserva.
 */
export const RUTA_DE_BUSQUEDA = 'set local search_path = movilidad, public, extensions';

/**
 * Se ejecuta en cada arranque y se puede repetir.
 * La aplicación trabaja con el rol movilidad_app, que no es dueño de las tablas: así las
 * políticas de fila se aplican siempre, aunque una consulta olvide filtrar.
 */
export const ESQUEMA = `
begin;

-- Supabase reserva el esquema extensions; en public, su API de datos expondría las tablas de PostGIS.
do $$ begin
  if exists (select from pg_namespace where nspname = 'extensions') then
    create extension if not exists postgis schema extensions;
  else
    create extension if not exists postgis;
  end if;
end $$;

do $$ begin
  if not exists (select from pg_roles where rolname = 'movilidad_app') then
    create role movilidad_app nologin;
  end if;
  execute format('grant movilidad_app to %I', current_user);
  if exists (select from pg_namespace where nspname = 'extensions') then
    grant usage on schema extensions to movilidad_app;
  end if;
end $$;

create schema if not exists movilidad;
${RUTA_DE_BUSQUEDA};

create table if not exists carga (huella text primary key);
-- Límite del municipio.
create table if not exists zona (geom geometry(Polygon, 4326) not null);

create table if not exists trazados (
  codigo text not null,
  sentido text not null check (sentido in ('ida', 'vuelta')),
  frecuencia_min real not null,
  metros_por_min real not null,
  metros real not null,
  pasos jsonb not null,
  geom geometry(LineString, 4326) not null,
  primary key (codigo, sentido)
);
-- En UTM 18N las distancias salen en metros y son mucho más rápidas que con geography.
create table if not exists puntos (
  codigo text not null,
  sentido text not null,
  metros real not null,
  geom geometry(Point, 32618) not null,
  primary key (codigo, sentido, metros)
);
create index if not exists puntos_geom on puntos using gist (geom);
create table if not exists transbordos (
  codigo1 text not null, sentido1 text not null, metros1 real not null,
  codigo2 text not null, sentido2 text not null, metros2 real not null,
  a_pie real not null
);
create index if not exists transbordos_origen on transbordos (codigo1, sentido1, metros1);

create table if not exists usuarios (
  id uuid primary key default gen_random_uuid(),
  correo text not null unique,
  nombre text not null,
  clave_hash text not null,
  rol text not null default 'pasajero'
    check (rol in ('pasajero', 'conductor_verificado', 'moderador', 'admin')),
  verificado boolean not null default false,
  reputacion int not null default 0,
  creado_en timestamptz not null default now()
);
create table if not exists codigos (
  usuario uuid not null references usuarios on delete cascade,
  proposito text not null check (proposito in ('verificar', 'recuperar')),
  codigo_hash text not null,
  intentos int not null default 0,
  expira_en timestamptz not null,
  primary key (usuario, proposito)
);
create table if not exists sesiones (
  token_hash text primary key,
  familia uuid not null,
  usuario uuid not null references usuarios on delete cascade,
  usada boolean not null default false,
  expira_en timestamptz not null
);
create index if not exists sesiones_familia on sesiones (familia);

create table if not exists reportes (
  id uuid primary key default gen_random_uuid(),
  autor uuid not null references usuarios on delete cascade,
  tipo text not null,
  ruta text,
  celda text not null,
  creado_en timestamptz not null default now(),
  expira_en timestamptz not null,
  unique (autor, tipo, celda)
);
create table if not exists votos (
  reporte uuid not null references reportes on delete cascade,
  usuario uuid not null references usuarios on delete cascade,
  vale boolean not null,
  primary key (reporte, usuario)
);

create table if not exists viajes (
  id uuid primary key default gen_random_uuid(),
  conductor uuid not null references usuarios on delete cascade,
  universidad text not null,
  hacia_universidad boolean not null,
  celda text not null,
  salida timestamptz not null,
  cupos int not null check (cupos between 0 and 4)
);
create table if not exists solicitudes (
  id uuid primary key default gen_random_uuid(),
  viaje uuid not null references viajes on delete cascade,
  pasajero uuid not null references usuarios on delete cascade,
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'aceptada', 'rechazada')),
  unique (viaje, pasajero)
);

create table if not exists compartidos (
  id uuid primary key default gen_random_uuid(),
  dueno_hash text not null,
  invitacion_hash text,
  visor_hash text,
  cifrado text,
  actualizado_en timestamptz,
  expira_en timestamptz not null
);

create or replace function app_usuario() returns uuid language sql stable
  as $$ select nullif(current_setting('app.usuario', true), '')::uuid $$;
-- Dentro del municipio, o a menos de 400 m de una ruta que sale de él.
-- ST_Buffer y ST_Union bloquean la base embebida (PGlite 0.6): aquí no se usan.
create or replace function en_zona(lon float8, lat float8) returns boolean language sql stable
  as $$ select exists (select from zona
                       where ST_Contains(geom, ST_SetSRID(ST_MakePoint(lon, lat), 4326)))
            or exists (select from puntos
                       where ST_DWithin(geom, ST_Transform(ST_SetSRID(ST_MakePoint(lon, lat), 4326), 32618), 400)) $$;
create or replace function app_rol() returns text language sql stable
  as $$ select coalesce(nullif(current_setting('app.rol', true), ''), 'anonimo') $$;

grant usage on schema movilidad to movilidad_app;
grant select on zona, trazados, puntos, transbordos to movilidad_app;
grant select, insert, update, delete on
  usuarios, codigos, sesiones, reportes, votos, viajes, solicitudes, compartidos to movilidad_app;

alter table usuarios enable row level security;
alter table codigos enable row level security;
alter table sesiones enable row level security;
alter table reportes enable row level security;
alter table votos enable row level security;
alter table viajes enable row level security;
alter table solicitudes enable row level security;
alter table compartidos enable row level security;

drop policy if exists sistema on usuarios;
create policy sistema on usuarios using (app_rol() in ('sistema', 'admin'));
drop policy if exists propio on usuarios;
create policy propio on usuarios for select using (id = app_usuario());
drop policy if exists sistema on codigos;
create policy sistema on codigos using (app_rol() = 'sistema');
drop policy if exists sistema on sesiones;
create policy sistema on sesiones using (app_rol() = 'sistema');
drop policy if exists sistema on compartidos;
create policy sistema on compartidos using (app_rol() = 'sistema');

drop policy if exists sistema on reportes;
create policy sistema on reportes using (app_rol() in ('sistema', 'moderador', 'admin'));
drop policy if exists vigentes on reportes;
create policy vigentes on reportes for select using (expira_en > now());
drop policy if exists propio on reportes;
create policy propio on reportes using (autor = app_usuario());

drop policy if exists sistema on votos;
create policy sistema on votos using (app_rol() = 'sistema');
drop policy if exists contar on votos;
create policy contar on votos for select using (true);
drop policy if exists propio on votos;
create policy propio on votos for insert with check (usuario = app_usuario());

drop policy if exists sistema on viajes;
create policy sistema on viajes using (app_rol() = 'sistema');
drop policy if exists universitarios on viajes;
create policy universitarios on viajes for select
  using (app_rol() in ('conductor_verificado', 'admin'));
drop policy if exists propio on viajes;
create policy propio on viajes using (conductor = app_usuario());

drop policy if exists sistema on solicitudes;
create policy sistema on solicitudes using (app_rol() = 'sistema');
drop policy if exists pasajero_ve on solicitudes;
create policy pasajero_ve on solicitudes for select using (pasajero = app_usuario());
drop policy if exists pasajero_pide on solicitudes;
create policy pasajero_pide on solicitudes for insert
  with check (pasajero = app_usuario() and estado = 'pendiente');
drop policy if exists conductor on solicitudes;
create policy conductor on solicitudes
  using (exists (select from viajes v where v.id = viaje and v.conductor = app_usuario()));

commit;
`;
