-- Academia Tecnica: supervisores y administradores pueden tener mas de una agencia (09-12-2026).
-- Pegar en Supabase > SQL Editor > Run. Se puede repetir.
-- Las agencias se guardan juntas, separadas por coma ("Arica, Iquique"), y la zona con las zonas de cada una.
-- Un tecnico sigue teniendo una sola agencia.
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
      when 'Los Andes' then 'Zona 4' when 'Quillota' then 'Zona 4' when 'Quilpué' then 'Zona 4'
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
revoke all on function public.mi_perfil_actualizar(text, text, text) from public, anon;
grant execute on function public.mi_perfil_actualizar(text, text, text) to authenticated;
