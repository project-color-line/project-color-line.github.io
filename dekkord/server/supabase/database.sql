-- Rommene til DEKKORD. Bare spillserveren kommer til her. Rom som ikke har vært i bruk på en halvtime, slettes.
create table public.dekkord_rom (
  kode text primary key check (kode ~ '^[A-Z0-9]{5}$'),
  v bigint not null default 1,
  hot jsonb not null,
  cold jsonb not null default '{}',
  seen jsonb not null default '{}',
  brukt timestamptz not null default now()
);
create index dekkord_rom_brukt on public.dekkord_rom (brukt);
create table public.dekkord_forsok (nokkel text primary key, n int not null, til timestamptz not null);
alter table public.dekkord_rom enable row level security;
alter table public.dekkord_forsok enable row level security;
revoke all on public.dekkord_rom, public.dekkord_forsok from public, anon, authenticated;
grant select, insert, update, delete on public.dekkord_rom, public.dekkord_forsok to service_role;

create function public.dekkord_tid() returns bigint language sql volatile set search_path = '' as $$ select (extract(epoch from clock_timestamp()) * 1000)::bigint $$;

create function public.dekkord_forsok(p_nokkel text, p_maks int, p_sek int) returns boolean language sql set search_path = '' as $$
  insert into public.dekkord_forsok as f values (p_nokkel, 1, now() + make_interval(secs => p_sek))
  on conflict (nokkel) do update set n = case when f.til < now() then 1 else f.n + 1 end, til = case when f.til < now() then excluded.til else f.til end
  returning n <= p_maks
$$;

create function public.dekkord_rydd() returns void language sql set search_path = '' as $$
  delete from public.dekkord_rom where brukt < now() - interval '30 minutes';
  delete from public.dekkord_forsok where til < now();
$$;

create function public.dekkord_ny(p_kode text, p_hot jsonb, p_cold jsonb, p_hash text, p_maks int) returns text language plpgsql set search_path = '' as $$
begin
  perform public.dekkord_rydd();
  if (select count(*) from public.dekkord_rom) >= p_maks then return 'fullt'; end if;
  insert into public.dekkord_rom (kode, hot, cold, seen) values (p_kode, p_hot, p_cold, jsonb_build_object(p_hash, public.dekkord_tid())) on conflict do nothing;
  return case when found then 'ok' else 'finnes' end;
end $$;

-- Leser rommet. Er den som spør, med i rommet, teller det også som et livstegn.
create function public.dekkord_se(p_kode text, p_hash text, p_cold boolean) returns jsonb language plpgsql set search_path = '' as $$
declare r public.dekkord_rom; ms bigint := public.dekkord_tid();
begin
  update public.dekkord_rom t set seen = t.seen || jsonb_build_object(p_hash, ms), brukt = now()
    where t.kode = p_kode and t.hot -> 'members' @> jsonb_build_array(jsonb_build_object('tokenHash', p_hash)) returning * into r;
  if not found then select * into r from public.dekkord_rom t where t.kode = p_kode; end if;
  if r.kode is null then return null; end if;
  return jsonb_build_object('v', r.v, 'hot', r.hot, 'seen', r.seen, 'now', ms, 'cold', case when p_cold then r.cold end);
end $$;

-- Lagrer bare hvis ingen andre har lagret siden rommet ble lest.
create function public.dekkord_lagre(p_kode text, p_v bigint, p_hot jsonb, p_cold jsonb, p_hash text) returns boolean language plpgsql set search_path = '' as $$
begin
  update public.dekkord_rom t set hot = p_hot, cold = coalesce(p_cold, t.cold), v = t.v + 1, brukt = now(),
    seen = case when p_hash is null then t.seen else t.seen || jsonb_build_object(p_hash, public.dekkord_tid()) end
    where t.kode = p_kode and t.v = p_v;
  return found;
end $$;

create function public.dekkord_slett(p_kode text, p_v bigint) returns boolean language plpgsql set search_path = '' as $$
begin delete from public.dekkord_rom where kode = p_kode and v = p_v; return found; end $$;

revoke execute on function public.dekkord_tid(), public.dekkord_forsok(text, int, int), public.dekkord_rydd(), public.dekkord_ny(text, jsonb, jsonb, text, int),
  public.dekkord_se(text, text, boolean), public.dekkord_lagre(text, bigint, jsonb, jsonb, text), public.dekkord_slett(text, bigint) from public, anon, authenticated;
grant execute on function public.dekkord_tid(), public.dekkord_forsok(text, int, int), public.dekkord_rydd(), public.dekkord_ny(text, jsonb, jsonb, text, int),
  public.dekkord_se(text, text, boolean), public.dekkord_lagre(text, bigint, jsonb, jsonb, text), public.dekkord_slett(text, bigint) to service_role;

-- Rydder også når ingen lager nye rom, så navn ikke blir liggende.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('dekkord-rydd', '*/10 * * * *', $$ select public.dekkord_rydd() $$);
select cron.schedule('dekkord-rydd-logg', '17 4 * * *', $$ delete from cron.job_run_details where end_time < now() - interval '2 days' $$);
