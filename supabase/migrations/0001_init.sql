-- 0001 HOMEDANT 홈디포 출고 현황 (VOC 플랫폼에서 분리, Dennis 12/5)
-- 데이터: 회사 PC의 PO 트래커를 매시간 작업이 hd_ops_sync.py → SQL로 올린다(관리 도구로 직접 실행).
-- 앱 서버는 서비스 역할 키를 쓰지 않는다. 공개 키 + 아래 함수만 부르고, 함수는 서버 토큰(해시로만 저장)을 확인한다.
-- 표는 브라우저·공개 키로 직접 못 읽는다(RLS 켬, 권한 회수). 고객 이름·주소·전화는 올리지 않는다(주 state 까지만).

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_net;
create extension if not exists pg_cron;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- 앱 서버 토큰(sha256 hex). 값은 Vercel 환경변수 HD_APP_TOKEN 에만 있다
create table if not exists private.app_token (id int primary key default 1 check (id = 1), token_hash text not null, updated_at timestamptz not null default now());

create table if not exists public.hd_po (
  po text primary key,
  order_date date, ship_by date,
  items jsonb not null default '[]'::jsonb, qty integer not null default 0,
  state text, addr_type text, warehouse text, ship_via text, weight_lb numeric, cartons integer,
  request text, request_sent_at timestamptz, shipped_on date,
  tracking text[] not null default '{}', rithum text, invoice text,
  ups_status text, ups_last_scan date, ups_eta date, delivered_on date,
  stage text not null, flags jsonb not null default '[]'::jsonb, note text,
  synced_at timestamptz not null default now()
);
create index if not exists hd_po_stage_idx on public.hd_po (stage);

create table if not exists public.hd_runs (
  id bigserial primary key, run_at timestamptz not null default now(),
  kind text not null default 'hourly', ok boolean not null default true,
  checks jsonb not null default '{}'::jsonb, summary text
);
create index if not exists hd_runs_at_idx on public.hd_runs (run_at desc);

create table if not exists public.hd_inquiries (
  id text primary key, po text, topic text not null, asked_to text, asked_on date,
  status text not null default 'open', next_action text, note text, updated_at timestamptz not null default now()
);

create table if not exists public.hd_events (
  id bigserial primary key, key text not null unique, po text, at timestamptz not null,
  kind text not null, who text, title text not null, body text
);
create index if not exists hd_events_po_idx on public.hd_events (po, at desc);

-- 고객 문자 상태만(번호·이름·문안 없음 — Google 메시지 웹에만)
create table if not exists public.hd_sms (
  id text primary key, po text, reason text, status text not null default 'draft', created_at timestamptz, sent_at timestamptz
);

create table if not exists public.hd_alerts (
  id bigserial primary key, alert_key text not null unique, created_at timestamptz not null default now(),
  level text not null default 'red', title text not null, body text, url text not null default '/', push_result jsonb
);

-- 이 앱은 한 사람만 쓴다(사용자 구분 없음)
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(), endpoint text not null unique, p256dh text not null, auth text not null,
  ua text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  last_ok_at timestamptz, fail_count integer not null default 0, last_error text
);

do $$ declare t text; begin
  foreach t in array array['hd_po','hd_runs','hd_inquiries','hd_events','hd_sms','hd_alerts','push_subscriptions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ─── 앱 서버가 부르는 함수(토큰 확인) ───
create or replace function private.ok(p_token text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(length(p_token) >= 32 and exists (
    select 1 from private.app_token where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')), false);
$$;
create or replace function private.need(p_token text) returns void language plpgsql stable security definer set search_path = '' as $$
begin if not private.ok(p_token) then raise exception 'forbidden' using errcode = '42501'; end if; end $$;

-- 화면 데이터 전부
create or replace function public.hd_dashboard(p_token text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need(p_token);
  return jsonb_build_object(
    'pos', coalesce((select jsonb_agg(to_jsonb(p) order by p.order_date desc nulls last) from (select * from public.hd_po order by order_date desc nulls last limit 1000) p), '[]'),
    'runs', coalesce((select jsonb_agg(to_jsonb(r) order by r.run_at desc) from (select id, run_at, kind, ok, checks, summary from public.hd_runs order by run_at desc limit 30) r), '[]'),
    'inquiries', coalesce((select jsonb_agg(to_jsonb(q) order by q.asked_on nulls last) from (select id, po, topic, asked_to, asked_on, status, next_action, note from public.hd_inquiries) q), '[]'),
    'events', coalesce((select jsonb_agg(to_jsonb(e) order by e.at desc) from (select id, po, at, kind, who, title, body from public.hd_events order by at desc limit 500) e), '[]'),
    'sms', coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at desc nulls last) from (select id, po, reason, status, created_at, sent_at from public.hd_sms order by created_at desc nulls last limit 50) m), '[]')
  );
end $$;

-- 알림: 보낼 것 잡기(동시에 불려도 한 번만)
create or replace function public.hd_alerts_claim(p_token text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare r jsonb;
begin
  perform private.need(p_token);
  with c as (
    update public.hd_alerts set push_result = jsonb_build_object('state', 'sending', 'at', now())
    where id in (select id from public.hd_alerts where push_result is null and created_at > now() - interval '1 day' order by id limit 50 for update skip locked)
    returning id, level, title, body, url)
  select coalesce(jsonb_agg(to_jsonb(c) order by c.id), '[]') into r from c;
  return r;
end $$;

create or replace function public.hd_alerts_done(p_token text, p_ids bigint[], p_result jsonb) returns void language plpgsql volatile security definer set search_path = '' as $$
begin perform private.need(p_token); update public.hd_alerts set push_result = p_result where id = any(p_ids); end $$;

-- 휴대폰 구독
create or replace function public.hd_subs(p_token text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform private.need(p_token);
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'endpoint', endpoint, 'p256dh', p256dh, 'auth', auth, 'fail_count', fail_count)) from public.push_subscriptions), '[]');
end $$;

create or replace function public.hd_sub_save(p_token text, p_endpoint text, p_p256dh text, p_auth text, p_ua text) returns void language plpgsql volatile security definer set search_path = '' as $$
begin perform private.need(p_token);
  insert into public.push_subscriptions (endpoint, p256dh, auth, ua) values (p_endpoint, p_p256dh, p_auth, left(p_ua, 200))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, ua = excluded.ua, updated_at = now(), fail_count = 0, last_error = null;
end $$;

create or replace function public.hd_sub_has(p_token text, p_endpoint text) returns boolean language plpgsql stable security definer set search_path = '' as $$
begin perform private.need(p_token); return exists (select 1 from public.push_subscriptions where endpoint = p_endpoint); end $$;

create or replace function public.hd_sub_delete(p_token text, p_endpoint text) returns void language plpgsql volatile security definer set search_path = '' as $$
begin perform private.need(p_token); delete from public.push_subscriptions where endpoint = p_endpoint; end $$;

create or replace function public.hd_sub_mark(p_token text, p_id uuid, p_ok boolean, p_gone boolean, p_error text) returns void language plpgsql volatile security definer set search_path = '' as $$
begin perform private.need(p_token);
  if p_gone then delete from public.push_subscriptions where id = p_id;
  elsif p_ok then update public.push_subscriptions set last_ok_at = now(), fail_count = 0, last_error = null where id = p_id;
  else update public.push_subscriptions set fail_count = fail_count + 1, last_error = left(p_error, 200) where id = p_id;
  end if;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['hd_dashboard(text)','hd_alerts_claim(text)','hd_alerts_done(text,bigint[],jsonb)','hd_subs(text)',
    'hd_sub_save(text,text,text,text,text)','hd_sub_has(text,text)','hd_sub_delete(text,text)','hd_sub_mark(text,uuid,boolean,boolean,text)'] loop
    execute format('revoke execute on function public.%s from public, authenticated', f);
    execute format('grant execute on function public.%s to anon', f);
  end loop;
end $$;

-- 5분마다, 보낼 알림이 있을 때만 앱의 /api/dispatch 를 부른다
create or replace function public.hd_push_pending() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.hd_alerts a where a.push_result is null and a.created_at > now() - interval '1 day');
$$;
revoke execute on function public.hd_push_pending() from public, anon, authenticated;

select cron.schedule('hd-push-dispatch', '*/5 * * * *', $job$
  select net.http_post(url := 'https://homedant-hd-ops.vercel.app/api/dispatch', body := '{}'::jsonb,
    headers := '{"Content-Type": "application/json"}'::jsonb, timeout_milliseconds := 20000)
  where public.hd_push_pending();
$job$);
