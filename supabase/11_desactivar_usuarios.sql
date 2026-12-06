-- Academia Tecnica: desactivar, reactivar y eliminar usuarios desde la pagina (06-12-2026).
-- Pegar en Supabase > SQL Editor > Run. Se puede repetir.
begin;
alter table public.perfiles add column if not exists activo boolean not null default true;

-- Un usuario desactivado deja de tener nivel: no puede usar ninguna funcion de supervisor ni de administrador.
create or replace function public.mi_rol()
returns text language sql stable security definer set search_path = '' as $$
  select rol from public.perfiles where id = auth.uid() and activo
$$;

-- Desactivar o reactivar (solo administrador). El historial de cursos se conserva.
create or replace function public.admin_activar_usuario(p_usuario uuid, p_activo boolean)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if public.mi_rol() is distinct from 'admin' then raise exception 'No autorizado'; end if;
  if p_usuario = auth.uid() then raise exception 'No puedes desactivar tu propio usuario'; end if;
  update public.perfiles set activo = p_activo where id = p_usuario;
  if not found then raise exception 'Usuario no encontrado'; end if;
  update auth.users set banned_until = case when p_activo then null else now() + interval '100 years' end, updated_at = now()
   where id = p_usuario;
  if not p_activo then
    delete from auth.refresh_tokens where user_id = p_usuario::text;
    delete from auth.sessions where user_id = p_usuario;
  end if;
  return 'ok';
end $$;

-- Eliminar para siempre (solo administrador y solo si no tiene evaluaciones rendidas):
-- sirve para usuarios mal creados, por ejemplo con el RUT equivocado.
create or replace function public.admin_eliminar_usuario(p_usuario uuid)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if public.mi_rol() is distinct from 'admin' then raise exception 'No autorizado'; end if;
  if p_usuario = auth.uid() then raise exception 'No puedes eliminar tu propio usuario'; end if;
  if exists (select 1 from public.resultados where usuario_id = p_usuario) then
    raise exception 'Tiene evaluaciones rendidas: desactivalo para conservar su historial';
  end if;
  delete from auth.users where id = p_usuario;
  if not found then raise exception 'Usuario no encontrado'; end if;
  return 'ok';
end $$;

revoke all on function public.admin_activar_usuario(uuid, boolean), public.admin_eliminar_usuario(uuid) from public, anon;
grant execute on function public.admin_activar_usuario(uuid, boolean), public.admin_eliminar_usuario(uuid) to authenticated;
commit;

-- Comprobacion: debe mostrar funciones_listas = 2
select count(*) as funciones_listas from pg_proc where proname in ('admin_activar_usuario', 'admin_eliminar_usuario');
