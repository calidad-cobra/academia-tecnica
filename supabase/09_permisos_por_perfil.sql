-- Academia Tecnica: quien ve a quien (05-12-2026). Pegar en Supabase > SQL Editor > Run. Se puede repetir.
-- Administrador: ve todo. Supervisor: solo tecnicos (y lo suyo). Tecnico: solo lo suyo.
begin;
create or replace function public.puedo_ver(p_usuario uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_usuario = auth.uid()
      or public.mi_rol() = 'admin'
      or (public.mi_rol() = 'supervisor'
          and exists (select 1 from public.perfiles p where p.id = p_usuario and p.rol = 'tecnico'))
$$;

drop policy if exists "leer resultados" on public.resultados;
create policy "leer resultados" on public.resultados for select to authenticated
  using (public.mi_rol() in ('admin', 'supervisor') and public.puedo_ver(usuario_id));

create or replace function public.reiniciar_intentos(p_usuario uuid, p_curso text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.mi_rol() is null or public.mi_rol() not in ('admin', 'supervisor') then raise exception 'No autorizado'; end if;
  if public.mi_rol() = 'supervisor'
     and not exists (select 1 from public.perfiles p where p.id = p_usuario and p.rol = 'tecnico') then
    raise exception 'No autorizado';
  end if;
  update public.resultados set intentos = 0 where usuario_id = p_usuario and curso_id = p_curso;
end $$;
revoke all on function public.reiniciar_intentos(uuid, text) from public, anon;
grant execute on function public.reiniciar_intentos(uuid, text) to authenticated;
commit;

-- Comprobacion: debe mostrar permisos_listos = 1
select count(*) as permisos_listos from pg_policies
where schemaname = 'public' and policyname = 'leer resultados' and qual like '%puedo_ver%';
