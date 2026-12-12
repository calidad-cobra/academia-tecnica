-- Academia Tecnica: agencia San Felipe en la Zona 4. Pegar en Supabase > SQL Editor > Run. Se puede repetir.
begin;
create or replace function public.mi_perfil_actualizar(p_agencia text, p_empresa text, p_supervisor text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_item text;
  v_z    text;
  v_ags  text[] := '{}';
  v_zs   text[] := '{}';
begin
  if public.mi_rol() is null then raise exception 'No autorizado'; end if;
  for v_item in select trim(x) from unnest(string_to_array(coalesce(p_agencia, ''), ',')) x loop
    continue when v_item = '';
    v_z := case v_item
      when 'Arica' then 'Zona 1' when 'Iquique' then 'Zona 1'
      when 'Antofagasta' then 'Zona 2' when 'Calama' then 'Zona 2' when 'Copiapó' then 'Zona 2'
      when 'La Serena' then 'Zona 3' when 'Ovalle' then 'Zona 3'
      when 'Los Andes' then 'Zona 4' when 'San Felipe' then 'Zona 4' when 'Quillota' then 'Zona 4' when 'Quilpué' then 'Zona 4'
      when 'San Antonio' then 'Zona 5' when 'Valparaíso' then 'Zona 5' when 'Viña del Mar' then 'Zona 5'
      when 'Punta Arenas' then 'Zona 15' when 'Coyhaique' then 'Zona 15'
      else null end;
    if v_z is null then raise exception 'Agencia no valida'; end if;
    v_ags := v_ags || v_item;
    if not (v_z = any(v_zs)) then v_zs := v_zs || v_z; end if;
  end loop;
  if coalesce(array_length(v_ags, 1), 0) > 1 and public.mi_rol() = 'tecnico' then
    raise exception 'Un tecnico tiene una sola agencia';
  end if;
  update public.perfiles
     set agencia = nullif(array_to_string(v_ags, ', '), ''), zona = nullif(array_to_string(v_zs, ', '), ''),
         supervisor = nullif(left(trim(coalesce(p_supervisor, '')), 80), ''),
         empresa = case when rol = 'tecnico' then nullif(left(trim(coalesce(p_empresa, '')), 60), '') else empresa end
   where id = auth.uid();
  return 'ok';
end $$;

create or replace function public.auto_datos_tecnicos(p_token text, p_lista jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  perform public.auto_validar_token(p_token);
  with entrada as (
    select public.rut_normalizar(x->>'rut') as rut,
           translate(upper(trim(coalesce(x->>'agencia', ''))), 'ÁÉÍÓÚ_', 'AEIOU ') as ag,
           nullif(trim(x->>'empresa'), '') as empresa,
           nullif(trim(x->>'supervisor'), '') as supervisor
      from jsonb_array_elements(p_lista) x),
  agencias(ag, nombre, zona) as (values
    ('ARICA','Arica','Zona 1'), ('IQUIQUE','Iquique','Zona 1'), ('ANTOFAGASTA','Antofagasta','Zona 2'),
    ('CALAMA','Calama','Zona 2'), ('COPIAPO','Copiapó','Zona 2'), ('LA SERENA','La Serena','Zona 3'),
    ('OVALLE','Ovalle','Zona 3'), ('LOS ANDES','Los Andes','Zona 4'), ('SAN FELIPE','San Felipe','Zona 4'), ('QUILLOTA','Quillota','Zona 4'),
    ('QUILPUE','Quilpué','Zona 4'), ('SAN ANTONIO','San Antonio','Zona 5'), ('VALPARAISO','Valparaíso','Zona 5'),
    ('VIÑA DEL MAR','Viña del Mar','Zona 5'), ('PUNTA ARENAS','Punta Arenas','Zona 15'), ('COYHAIQUE','Coyhaique','Zona 15')),
  cambios as (
    update public.perfiles p
       set agencia = coalesce(a.nombre, p.agencia),
           zona = coalesce(a.zona, p.zona),
           empresa = coalesce(e.empresa, p.empresa),
           supervisor = coalesce(e.supervisor, p.supervisor)
      from entrada e left join agencias a on a.ag = e.ag
     where p.rut = e.rut and p.rol = 'tecnico'
    returning 1)
  select count(*) into v_n from cambios;
  return v_n;
end $$;
commit;
