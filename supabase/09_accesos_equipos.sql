-- =====================================================================
-- Academia Técnica · Accesos de los equipos (recuadro "Accesos del técnico")
-- Pegar en Supabase > SQL Editor > Run. Se puede volver a ejecutar sin borrar datos.
-- Este archivo es público: NO escribas aquí usuarios ni claves.
-- Se llenan después en Supabase > Table Editor > accesos_equipos.
-- =====================================================================
create table if not exists public.accesos_equipos (
  orden      int primary key,
  leccion    text not null default 'instalar_hgu',
  para       text not null,
  direccion  text,
  usuario    text,
  clave      text
);

alter table public.accesos_equipos enable row level security;
revoke all on public.accesos_equipos from anon;
grant select on public.accesos_equipos to authenticated;

-- Los ve cualquier usuario de la Academia con perfil (técnicos Tigo, supervisores y administradores).
drop policy if exists "ver accesos" on public.accesos_equipos;
create policy "ver accesos" on public.accesos_equipos for select to authenticated
  using (exists (select 1 from public.perfiles p
                 where p.id = auth.uid()
                   and (p.rol in ('admin', 'supervisor') or p.operacion is distinct from 'vtr')));

insert into public.accesos_equipos (orden, para, direccion) values
  (1, 'Instalación (ingreso del SLID)', 'https://192.168.1.1/Instalación'),
  (2, 'Support (otras opciones de configuración)', 'https://192.168.1.1')
on conflict (orden) do nothing;

-- Si la fila 2 se creó antes sin dirección, se completa (no toca usuario ni clave).
update public.accesos_equipos
   set para = 'Support (otras opciones de configuración)', direccion = 'https://192.168.1.1'
 where orden = 2 and direccion is null;
