-- 0002 공급가(수량 × 공급단가) — 주문 탭
alter table public.hd_po add column if not exists amount numeric;
