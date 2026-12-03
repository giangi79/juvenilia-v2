create table public.v2_site_snow (
  id integer primary key check (id = 1),
  enabled boolean not null default true
);
insert into public.v2_site_snow (id) values (1);
alter table public.v2_site_snow enable row level security;
revoke all on public.v2_site_snow from public, anon, authenticated;
grant select on public.v2_site_snow to anon, authenticated;
grant update (enabled) on public.v2_site_snow to authenticated;
create policy site_snow_public_read on public.v2_site_snow for select to anon, authenticated using (true);
create policy site_snow_admin_update on public.v2_site_snow for update to authenticated
  using ((select public.v2_is_admin())) with check ((select public.v2_is_admin()));
