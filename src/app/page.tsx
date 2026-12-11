import { loadHd, etToday, type HdPo } from "@/lib/hd";
import { SignOut } from "@/components/SignOut";
import { Refresh } from "@/components/Refresh";
import { Chart14 } from "@/components/Chart14";
import Link from "next/link";

export const dynamic = "force-dynamic";

// 주문 탭 (Dennis 12/5) — 미국 동부 날짜 기준(한국 오후 2시에 날짜가 넘어감, 매출 마감과 같은 기준).
// 금액은 공급가(수량 × 공급단가, 프로모션가 포함). 취소된 주문은 세지 않는다.
const WD = ["일", "월", "화", "수", "목", "금", "토"];
const DAY = 864e5;
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);
const md = (s: string) => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
const wd = (s: string) => WD[new Date(s + "T00:00:00Z").getUTCDay()];
const usd = (n: number) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
const usd2 = (n: number) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Sum = { n: number; qty: number; amt: number };
function sum(list: HdPo[]): Sum {
  return list.reduce((s, p) => ({ n: s.n + 1, qty: s.qty + p.qty, amt: s.amt + (p.amount || 0) }), { n: 0, qty: 0, amt: 0 });
}

export default async function OrdersPage() {
  const d = await loadHd();
  if (!d) return <main className="p-6 max-w-xl mx-auto card mt-10 space-y-2"><p>이 앱은 지정된 사람만 볼 수 있습니다.</p><SignOut /></main>;
  const today = etToday();
  const orders = d.pos.filter((p) => p.order_date && p.stage !== "cancelled");
  const on = (day: string) => orders.filter((p) => p.order_date === day);
  const t = sum(on(today));
  const week = sum(orders.filter((p) => (p.order_date as string) > addDays(today, -7)));
  const month = sum(orders.filter((p) => (p.order_date as string).slice(0, 7) === today.slice(0, 7)));
  const all = sum(orders);
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const perDay = days.map((day) => ({ day, ...sum(on(day)) }));
  const recentDays = [...new Set(orders.map((p) => p.order_date as string))].sort().reverse().slice(0, 10);
  const lastSync = d.pos.length ? d.pos.reduce((m, p) => (p.synced_at > m ? p.synced_at : m), d.pos[0].synced_at) : null;

  return (
    <main className="hd mx-auto w-full max-w-[720px] px-3 md:px-6 hd-top hd-tabpad space-y-3">
      <section className="card">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-bold">주문</h1>
          <span className="flex-1" />
          <Refresh />
          <SignOut />
        </div>
        <p className="note mt-1">날짜는 미국 동부 기준이라 한국 오후 2시에 다음 날로 넘어갑니다. 금액은 공급가.</p>
      </section>

      <section className="card hd-today">
        <div className="l">
          <div className="d"><b>오늘</b><span className="tabular-nums">{md(today)}({wd(today)})</span></div>
          <div className="big tabular-nums">{t.n}<small>건</small></div>
        </div>
        <div className="r tabular-nums">
          <div><span>수량</span><b>{t.qty}<small>개</small></b></div>
          <div><span>금액</span><b>{usd2(t.amt)}</b></div>
        </div>
      </section>

      <div className="hd-kpis" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
        <Box l="최근 7일" s={week} />
        <Box l={`${+today.slice(5, 7)}월`} s={month} />
        <Box l="누적" s={all} />
      </div>

      <Chart14 days={perDay} today={today} />

      <section className="card">
        <h2 className="font-semibold text-[15px]">최근 주문</h2>
        {!recentDays.length && <p className="note mt-2">주문이 없습니다.</p>}
        {recentDays.map((day) => {
          const list = on(day).sort((a, b) => a.po.localeCompare(b.po)); const s = sum(list);
          return (
            <div key={day}>
              <div className={"hd-day" + (day === today ? " today" : "")}>
                <b className="tabular-nums">{md(day)}<small>({wd(day)})</small></b>
                {day === today && <span className="pill">오늘</span>}
                <span className="flex-1" />
                <span className="tabular-nums">{s.n}건 · {s.qty}개 · {usd2(s.amt)}</span>
              </div>
              <div className="divide-y divide-[var(--line)]">
                {list.map((p) => (
                  <OrdRow key={p.po} p={p}>
                    <div className="min-w-0 flex-1">
                      <div className="flex gap-2 items-baseline"><b className="tabular-nums">{p.po}</b><span className="truncate text-[var(--fg-2)]">{p.items.map((i) => `${i.sku}×${i.qty}`).join(", ")}</span></div>
                      <div className="note">{p.state} · {p.warehouse} 창고{p.addr_type === "Commercial" ? " · Commercial" : ""}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="tabular-nums">{p.amount != null ? usd2(p.amount) : "-"}</div>
                      <Status p={p} />
                    </div>
                  </OrdRow>
                ))}
              </div>
            </div>
          );
        })}
      </section>
      <p className="note px-1">PO 트래커 기준 · 매시간 작업(24시간, 매시 30분)이 갱신 · 마지막 갱신 {lastSync ? new Date(lastSync).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "-"}</p>
    </main>
  );
}

function Box({ l, s }: { l: string; s: Sum }) {
  return (
    <div className="hd-kpi hd-box">
      <span className="t">{l}</span>
      <b className="tabular-nums">{s.n}<small>건</small></b>
      <span className="m tabular-nums">{s.qty}개 · {usd(s.amt)}</span>
    </div>
  );
}

const needsCheck = (p: HdPo) => p.flags.some((f) => f.level === "red" || f.level === "ask");

// 확인 필요 주문은 줄 전체를 눌러 출고 탭의 해당 카드(배송 상세, 무슨 문제인지)로 이동 (Dennis 12/7)
function OrdRow({ p, children }: { p: HdPo; children: React.ReactNode }) {
  if (!needsCheck(p)) return <div className="hd-ord">{children}</div>;
  return <Link href={`/ship#po-${p.po}`} className="hd-ord hd-ord-link" aria-label={`${p.po} 출고 탭에서 확인`}>{children}<span className="hd-chev" aria-hidden>›</span></Link>;
}

function Status({ p }: { p: HdPo }) {
  const red = needsCheck(p);
  const [label, cls] = p.stage === "delivered" ? ["배송 완료", "pos"] : p.stage === "request" || p.stage === "awaiting" ? ["출고 전", ""] : ["배송 중", ""];
  return <span className={`pill ${red ? "neg" : cls} !text-[11px]`}>{red ? "확인 필요" : label}</span>;
}
