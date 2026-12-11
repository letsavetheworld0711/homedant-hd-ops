-- 매시간 작업 24시간 운영(Dennis 12/11): 90분 넘게 안 돌면 하루 한 번 알림, 시간 제한 없음(밤 알림은 아침에 모아서 보냄)
create or replace function public.hd_stale_check() returns void language plpgsql security definer set search_path = '' as $$
declare k timestamp := now() at time zone 'Asia/Seoul'; last timestamptz;
begin
  select max(run_at) into last from public.hd_runs where kind = 'hourly';
  if last is null or last < now() - interval '90 minutes' then
    insert into public.hd_alerts (alert_key, level, title, body, url)
    values ('stale:' || to_char(k, 'YYYY-MM-DD'), 'red', '홈디포 매시간 작업 멈춤',
      '마지막 실행 ' || coalesce(to_char(last at time zone 'Asia/Seoul', 'MM/DD HH24:MI'), '없음') || ' · 회사 PC가 켜져 있고 Claude 앱이 열려 있는지 확인(노트북은 덮개 닫음 설정)', '/ship')
    on conflict (alert_key) do nothing;
  end if;
end $$;
revoke execute on function public.hd_stale_check() from public, anon, authenticated;
