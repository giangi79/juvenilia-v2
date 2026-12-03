alter table public.v2_site_snow add column christmas_enabled boolean not null default false;
grant update (christmas_enabled) on public.v2_site_snow to authenticated;
