alter table public.v2_site_snow add column snow_amount integer not null default 2 check (snow_amount between 1 and 4), add column snow_speed integer not null default 2 check (snow_speed between 1 and 4);
grant update (snow_amount,snow_speed) on public.v2_site_snow to authenticated;
