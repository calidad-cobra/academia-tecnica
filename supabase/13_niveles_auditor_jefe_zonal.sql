-- Academia Tecnica: niveles Auditor y Jefe zonal, con los mismos permisos que un supervisor.
-- Pegar en Supabase > SQL Editor > Run. Se puede repetir.
begin;
alter table public.perfiles drop constraint if exists perfiles_rol_check;
alter table public.perfiles add constraint perfiles_rol_check check (rol in ('tecnico', 'supervisor', 'jefe_zonal', 'auditor', 'admin'));

create or replace function public.puedo_ver(p_usuario uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_usuario = auth.uid()
      or public.mi_rol() = 'admin'
      or (public.mi_rol() in ('supervisor', 'auditor', 'jefe_zonal') and exists (
            select 1 from public.perfiles t, public.perfiles yo
             where t.id = p_usuario and t.rol = 'tecnico' and yo.id = auth.uid()
               and (lower(trim(yo.empresa)) = 'cobra' or lower(trim(yo.empresa)) = lower(trim(t.empresa)))))
$$;

drop policy if exists "leer resultados" on public.resultados;
create policy "leer resultados" on public.resultados for select to authenticated
  using (public.mi_rol() in ('admin', 'supervisor', 'auditor', 'jefe_zonal') and public.puedo_ver(usuario_id));
drop policy if exists "leer pruebas" on public.pruebas;
create policy "leer pruebas" on public.pruebas for select to authenticated using (public.mi_rol() in ('admin', 'supervisor', 'auditor', 'jefe_zonal'));
drop policy if exists "leer preguntas" on public.preguntas;
create policy "leer preguntas" on public.preguntas for select to authenticated using (public.mi_rol() in ('admin', 'supervisor', 'auditor', 'jefe_zonal'));

create or replace function public.admin_crear_usuario(
  p_rut text, p_nombre text, p_operacion text default null, p_rol text default 'tecnico')
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_rut   text := public.rut_normalizar(p_rut);
  v_op    text := nullif(lower(trim(coalesce(p_operacion, ''))), '');
  v_rol   text := lower(trim(coalesce(p_rol, 'tecnico')));
  v_clave text;
begin
  if public.mi_rol() is distinct from 'admin' then raise exception 'No autorizado'; end if;
  if not public.rut_valido(v_rut) then raise exception 'RUT inválido: %', p_rut; end if;
  if length(trim(coalesce(p_nombre, ''))) < 3 then raise exception 'Falta el nombre de %', v_rut; end if;
  if v_rol not in ('tecnico', 'supervisor', 'jefe_zonal', 'auditor', 'admin') then raise exception 'Nivel no válido: %', p_rol; end if;
  if v_op is not null and v_op not in ('tigo', 'vtr') then raise exception 'Operación no válida: %', p_operacion; end if;
  if exists (select 1 from public.perfiles where rut = v_rut)
     or exists (select 1 from auth.users where email = lower(v_rut) || '@tecnicos.academia.invalid') then
    return 'existe';
  end if;
  select valor into v_clave from privado.config where clave = 'clave_inicial';
  if v_clave is null then raise exception 'Falta configurar la clave inicial'; end if;
  perform public.crear_tecnico(v_rut, trim(p_nombre), null, v_clave, v_rol);
  update public.perfiles set operacion = v_op where rut = v_rut;
  return 'creado';
end $$;

create or replace function public.admin_editar_usuario(
  p_usuario uuid, p_nombre text, p_operacion text, p_rol text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_op  text := nullif(lower(trim(coalesce(p_operacion, ''))), '');
  v_rol text := lower(trim(coalesce(p_rol, '')));
  v_act public.perfiles;
begin
  if public.mi_rol() is distinct from 'admin' then raise exception 'No autorizado'; end if;
  select * into v_act from public.perfiles where id = p_usuario;
  if not found then raise exception 'Usuario no encontrado'; end if;
  if v_rol not in ('tecnico', 'supervisor', 'jefe_zonal', 'auditor', 'admin') then raise exception 'Nivel no válido: %', p_rol; end if;
  if v_op is not null and v_op not in ('tigo', 'vtr') then raise exception 'Operación no válida: %', p_operacion; end if;
  if p_usuario = auth.uid() and v_rol <> v_act.rol then raise exception 'No puedes cambiar tu propio nivel'; end if;
  if length(trim(coalesce(p_nombre, ''))) < 3 then raise exception 'Falta el nombre'; end if;
  update public.perfiles set nombre = trim(p_nombre), operacion = v_op, rol = v_rol where id = p_usuario;
  return 'ok';
end $$;

create or replace function public.reiniciar_intentos(p_usuario uuid, p_curso text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.mi_rol() is null or public.mi_rol() not in ('admin', 'supervisor', 'auditor', 'jefe_zonal') then raise exception 'No autorizado'; end if;
  if public.mi_rol() in ('supervisor', 'auditor', 'jefe_zonal') and (p_usuario = auth.uid() or not coalesce(public.puedo_ver(p_usuario), false)) then
    raise exception 'No autorizado';
  end if;
  update public.resultados set intentos = 0 where usuario_id = p_usuario and curso_id = p_curso;
end $$;

create or replace function public.restablecer_clave(p_usuario uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_rol   text := public.mi_rol();
  v_obj   public.perfiles;
  v_clave text;
begin
  if v_rol is null or v_rol not in ('admin', 'supervisor', 'auditor', 'jefe_zonal') then raise exception 'No autorizado'; end if;
  if p_usuario = auth.uid() then raise exception 'No puedes restablecer tu propia clave'; end if;
  select * into v_obj from public.perfiles where id = p_usuario;
  if not found then raise exception 'Técnico no encontrado'; end if;
  if v_rol in ('supervisor', 'auditor', 'jefe_zonal') and not coalesce(public.puedo_ver(p_usuario), false) then raise exception 'No autorizado'; end if;
  select valor into v_clave from privado.config where clave = 'clave_inicial';
  if v_clave is null then raise exception 'Falta configurar la clave inicial'; end if;
  update auth.users
     set encrypted_password = extensions.crypt(v_clave, extensions.gen_salt('bf')), updated_at = now()
   where id = p_usuario;
  update public.perfiles set debe_cambiar_clave = true where id = p_usuario;
  delete from auth.refresh_tokens where user_id = p_usuario::text;
  delete from auth.sessions where user_id = p_usuario;
  return v_obj.nombre;
end $$;
commit;
