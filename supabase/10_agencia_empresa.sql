-- Academia Tecnica: agencia, empresa, zona y supervisor de cada persona (05-12-2026). Pegar en Supabase > SQL Editor > Run. Se puede repetir.
begin;
alter table public.perfiles add column if not exists agencia text;
alter table public.perfiles add column if not exists empresa text;
alter table public.perfiles add column if not exists supervisor text;

-- Lo cargado antes en "zona" eran agencias: se pasan a su columna y la zona queda con su nombre.
update public.perfiles set agencia = zona where agencia is null and zona is not null and zona not like 'Zona %';
update public.perfiles set zona = case agencia
      when 'Arica' then 'Zona 1'
      when 'Iquique' then 'Zona 1'
      when 'Antofagasta' then 'Zona 2'
      when 'Calama' then 'Zona 2'
      when 'Copiapó' then 'Zona 2'
      when 'La Serena' then 'Zona 3'
      when 'Ovalle' then 'Zona 3'
      when 'Los Andes' then 'Zona 4'
      when 'Quillota' then 'Zona 4'
      when 'Quilpué' then 'Zona 4'
      when 'San Antonio' then 'Zona 5'
      when 'Valparaíso' then 'Zona 5'
      when 'Viña del Mar' then 'Zona 5'
      when 'Punta Arenas' then 'Zona 15'
      when 'Coyhaique' then 'Zona 15'
      else null end
where agencia is not null;
update public.perfiles set agencia = null where agencia = 'Zona';
update public.perfiles set zona = null where zona = 'Zona';

-- Guardar estos datos desde la pestana Usuarios (solo administrador).
create or replace function public.admin_datos_persona(p_rut text, p_agencia text, p_zona text, p_empresa text, p_supervisor text)
returns text language plpgsql security definer set search_path = '' as $$
begin
  if public.mi_rol() is distinct from 'admin' then raise exception 'No autorizado'; end if;
  -- null = se deja como esta; texto vacio = se borra.
  update public.perfiles set agencia = case when p_agencia is null then agencia else nullif(trim(p_agencia), '') end,
         zona = case when p_zona is null then zona else nullif(trim(p_zona), '') end,
         empresa = case when p_empresa is null then empresa else nullif(trim(p_empresa), '') end,
         supervisor = case when p_supervisor is null then supervisor else nullif(trim(p_supervisor), '') end
   where rut = public.rut_normalizar(p_rut);
  if not found then raise exception 'Usuario no encontrado'; end if;
  return 'ok';
end $$;
revoke all on function public.admin_datos_persona(text, text, text, text, text) from public, anon;
grant execute on function public.admin_datos_persona(text, text, text, text, text) to authenticated;

-- Quien ve a quien: admin todo; supervisor de Cobra, todos los tecnicos; supervisor de otra empresa, solo los suyos.
-- Los supervisores que ya existen y no tienen empresa quedan como Cobra (revisar la lista del final).
update public.perfiles set empresa = 'Cobra' where rol = 'supervisor' and empresa is null;

create or replace function public.puedo_ver(p_usuario uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_usuario = auth.uid()
      or public.mi_rol() = 'admin'
      or (public.mi_rol() = 'supervisor' and exists (
            select 1 from public.perfiles t, public.perfiles yo
             where t.id = p_usuario and t.rol = 'tecnico' and yo.id = auth.uid()
               and (lower(trim(yo.empresa)) = 'cobra' or lower(trim(yo.empresa)) = lower(trim(t.empresa)))))
$$;

create or replace function public.reiniciar_intentos(p_usuario uuid, p_curso text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.mi_rol() is null or public.mi_rol() not in ('admin', 'supervisor') then raise exception 'No autorizado'; end if;
  if public.mi_rol() = 'supervisor' and (p_usuario = auth.uid() or not coalesce(public.puedo_ver(p_usuario), false)) then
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
  if v_rol is null or v_rol not in ('admin', 'supervisor') then raise exception 'No autorizado'; end if;
  if p_usuario = auth.uid() then raise exception 'No puedes restablecer tu propia clave'; end if;
  select * into v_obj from public.perfiles where id = p_usuario;
  if not found then raise exception 'Técnico no encontrado'; end if;
  if v_rol = 'supervisor' and not coalesce(public.puedo_ver(p_usuario), false) then raise exception 'No autorizado'; end if;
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

-- Cada persona actualiza su propio perfil. La empresa solo la cambia un tecnico:
-- un supervisor no puede, porque de su empresa depende a quien ve.
create or replace function public.mi_perfil_actualizar(p_agencia text, p_empresa text, p_supervisor text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_ag   text := nullif(trim(coalesce(p_agencia, '')), '');
  v_zona text;
begin
  if public.mi_rol() is null then raise exception 'No autorizado'; end if;
  v_zona := case v_ag
    when 'Arica' then 'Zona 1'
    when 'Iquique' then 'Zona 1'
    when 'Antofagasta' then 'Zona 2'
    when 'Calama' then 'Zona 2'
    when 'Copiapó' then 'Zona 2'
    when 'La Serena' then 'Zona 3'
    when 'Ovalle' then 'Zona 3'
    when 'Los Andes' then 'Zona 4'
    when 'Quillota' then 'Zona 4'
    when 'Quilpué' then 'Zona 4'
    when 'San Antonio' then 'Zona 5'
    when 'Valparaíso' then 'Zona 5'
    when 'Viña del Mar' then 'Zona 5'
    when 'Punta Arenas' then 'Zona 15'
    when 'Coyhaique' then 'Zona 15'
    else null end;
  if v_ag is not null and v_zona is null then raise exception 'Agencia no valida'; end if;
  update public.perfiles
     set agencia = v_ag, zona = v_zona,
         supervisor = nullif(left(trim(coalesce(p_supervisor, '')), 80), ''),
         empresa = case when rol = 'tecnico' then nullif(left(trim(coalesce(p_empresa, '')), 60), '') else empresa end
   where id = auth.uid();
  return 'ok';
end $$;
revoke all on function public.mi_perfil_actualizar(text, text, text) from public, anon;
grant execute on function public.mi_perfil_actualizar(text, text, text) to authenticated;
revoke all on function public.reiniciar_intentos(uuid, text), public.restablecer_clave(uuid) from public, anon;
grant execute on function public.reiniciar_intentos(uuid, text), public.restablecer_clave(uuid) to authenticated;
commit;

-- Comprobacion: supervisores con su empresa (revisar que cada una sea la correcta).
select nombre, empresa from public.perfiles where rol = 'supervisor' order by nombre;
