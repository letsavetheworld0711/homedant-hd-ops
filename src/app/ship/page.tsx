import { loadHd, STAGES, stageIdx, runStale, etToday, daysBetween, CHECK_LABEL, type HdPo, type HdFlag, type HdInquiry, type HdRun, type HdEvent } from "@/lib/hd";
import { SignOut } from "@/components/SignOut";
import { Refresh } from "@/components/Refresh";
import { vapidStatus } from "@/lib/webpush";
import { PushToggle } from "@/components/Push";
import { HashFocus } from "@/components/HashFocus";

export const dynamic = "force-dynamic";

// 홈디포 출고 현황 (Dennis 12/5) — 휴대폰 먼저. 맨 위는 '확인 필요'만, 나머지는 접어 둔다.
// 세 가지를 본다: 요청서가 제대로 갔나 · 진짜 출고됐나 · 움직이고 있나. 매시간 작업이 멈추면 맨 위에 빨갛게.
export default async function ShipPage() {
  const d = await loadHd();
  if (!d) return <main className="p-6 max-w-xl mx-auto card mt-10 space-y-2"><p>이 앱은 지정된 사람만 볼 수 있습니다.</p><SignOut /></main>;
  const { pos, runs, inquiries, events, sms } = d;
  const smsDraft = sms.filter((m) => m.status !== "sent");
  const evBy = new Map<string, HdEvent[]>();
  events.forEach((e) => { if (e.po) evBy.set(e.po, [...(evBy.get(e.po) || []), e]); });
  const vs = vapidStatus();
  const today = etToday();
  const last = runs[0] || null; // 가장 최근 갱신(매시간 작업 또는 수동)
  const lastHourly = runs.find((r) => r.kind === "hourly") || null;
  const stale = runStale(lastHourly?.run_at || null);
  const live = pos.filter((p) => p.stage !== "cancelled");
  const urgent = live.filter((p) => p.flags.some((f) => f.level !== "amber"))
    .sort((a, b) => rank(a) - rank(b) || (a.order_date || "").localeCompare(b.order_date || ""));
  const todo = live.filter((p) => !urgent.includes(p) && p.flags.length);
  const reship = live.filter((p) => isReship(p) && p.stage !== "delivered" && !p.flags.some((f) => f.level !== "amber"));
  const moving = live.filter((p) => !p.flags.length && p.stage !== "delivered" && !reship.includes(p));
  const weekAgo = new Date(Date.parse(today) - 7 * 864e5).toISOString().slice(0, 10);
  const done = live.filter((p) => p.stage === "delivered").sort((a, b) => (b.delivered_on || "").localeCompare(a.delivered_on || ""));
  const doneWeek = done.filter((p) => (p.delivered_on || "") >= weekAgo);
  const openInq = inquiries.filter((q) => q.status !== "closed" && q.status !== "answered");
  // 문의가 걸린 PO가 '확인 필요'에 있으면 그 카드 안에 같이 보여 준다(두 번 나오지 않게)
  const inqByPo = new Map(openInq.filter((q) => q.po && urgent.some((p) => p.po === q.po)).map((q) => [q.po as string, q]));
  const looseInq = openInq.filter((q) => !(q.po && inqByPo.has(q.po)));
  const transitDays = done.filter((p) => p.shipped_on && p.delivered_on).map((p) => daysBetween(p.shipped_on!, p.delivered_on!));
  const avg = transitDays.length ? (transitDays.reduce((a, b) => a + b, 0) / transitDays.length).toFixed(1) : null;

  return (
    <main className="hd mx-auto w-full max-w-[720px] px-3 md:px-6 hd-top hd-tabpad space-y-3">
      <HashFocus />
      <section className={"card hd-head" + (stale || (last && !last.ok) ? " bad" : "")}>
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-bold">출고</h1>
          <span className="flex-1" />
          <Refresh />
          <SignOut />
        </div>
        <RunLine last={last} stale={stale} />
      </section>

      <div className="hd-kpis">
        <Kpi n={urgent.length + looseInq.length} l="확인 필요" tone={urgent.length + looseInq.length ? "bad" : "ok"} href="#urgent" />
        <Kpi n={live.filter((p) => p.stage === "request" || p.stage === "awaiting").length} l="출고 전" href="#todo" />
        <Kpi n={live.filter((p) => p.stage === "transit" || p.stage === "rithum" || p.stage === "invoice").length} l="배송 중" href="#moving" />
        <Kpi n={doneWeek.length} l="7일 배송 완료" sub={avg ? `평균 ${avg}일` : undefined} href="#done" />
      </div>

      <section id="urgent" className="space-y-2">
        <h2 className="hd-h">확인 필요 {urgent.length + looseInq.length > 0 && <b className="pill neg">{urgent.length + looseInq.length}</b>}</h2>
        {!urgent.length && !looseInq.length && <div className="card note">지금 확인할 것이 없습니다.</div>}
        {urgent.map((p) => <PoCard key={p.po} p={p} today={today} inq={inqByPo.get(p.po)} ev={evBy.get(p.po)} />)}
        {looseInq.map((q) => <InqCard key={q.id} q={q} today={today} ev={q.po ? evBy.get(q.po) : undefined} />)}
      </section>

      {smsDraft.length > 0 && (
        <section id="sms" className="space-y-2">
          <h2 className="hd-h">보낼 고객 문자 <b className="pill neg">{smsDraft.length}</b></h2>
          <div className="card space-y-1">
            {smsDraft.map((m) => (
              <div key={m.id} className="text-[13px] flex gap-2 items-baseline">
                <b className="tabular-nums">{m.po || "-"}</b>
                <span className="flex-1 min-w-0">{m.reason || "고객 안내"}</span>
                <span className="note shrink-0">{m.created_at ? md(m.created_at.slice(0, 10)) : ""}</span>
              </div>
            ))}
            <div className="note">법인폰 Google 메시지(PC 웹)에 입력해 둠 · 확인하고 보내기만 누르면 됩니다</div>
          </div>
        </section>
      )}

      {todo.length > 0 && (
        <section id="todo" className="space-y-2">
          <h2 className="hd-h">오늘 할 일 <span className="pill warn">{todo.length}</span></h2>
          {todo.map((p) => <PoCard key={p.po} p={p} today={today} compact ev={evBy.get(p.po)} />)}
        </section>
      )}

      {reship.length > 0 && (
        <section id="reship" className="space-y-2">
          <h2 className="hd-h">재발송 진행 중 <span className="pill hd-pill-reship">{reship.length}</span></h2>
          {reship.map((p) => <PoCard key={p.po} p={p} today={today} compact inq={inqByPo.get(p.po)} ev={evBy.get(p.po)} />)}
        </section>
      )}

      <details id="moving" className="card hd-fold">
        <summary><span className="font-semibold">순조롭게 진행 중</span> <span className="pill">{moving.length}</span><span className="flex-1" /><span className="note">펼치기</span></summary>
        <div className="mt-2 divide-y divide-[var(--line)]">{moving.map((p) => <PoRow key={p.po} p={p} />)}</div>
      </details>

      <details id="done" className="card hd-fold">
        <summary><span className="font-semibold">배송 완료</span> <span className="pill pos">{done.length}</span><span className="flex-1" /><span className="note">펼치기</span></summary>
        <div className="mt-2 divide-y divide-[var(--line)]">{done.slice(0, 60).map((p) => <PoRow key={p.po} p={p} />)}</div>
      </details>

      <details className="card hd-fold">
        <summary><span className="font-semibold">주고받은 기록</span> <span className="pill">{events.length}</span><span className="flex-1" /><span className="note">메일·문의·UPS</span></summary>
        <div className="mt-2"><Log ev={events.slice(0, 40)} showPo /></div>
      </details>

      <details className="card hd-fold">
        <summary><span className="font-semibold">작업 기록</span><span className="flex-1" /><span className="note">최근 {runs.length}회</span></summary>
        <div className="mt-2 space-y-1 text-[13px]">{runs.slice(0, 20).map((r) => (
          <div key={r.id} className="flex gap-2"><span className={r.ok ? "hd-ok" : "hd-bad"}>{r.ok ? "●" : "●"}</span><span className="tabular-nums shrink-0">{kst(r.run_at)}</span><span className="note truncate">{r.summary || (r.kind === "manual" ? "수동" : "")}</span></div>
        ))}</div>
      </details>
      <details className="card hd-fold">
        <summary><span className="font-semibold">휴대폰 알림</span><span className="flex-1" /><span className="note">확인 필요가 생기면 한 번 알림</span></summary>
        <div className="mt-2 text-[13px] space-y-2">
          <p className="note">문제가 새로 생길 때만 보냅니다(같은 문제는 한 번). 휴대폰은 이 화면을 홈 화면에 추가한 뒤 켜면 잘 옵니다. 기기마다 한 번씩 켜 주세요.</p>
          <PushToggle pub={vs.ok ? vs.v.publicKey : null} label="확인 필요(빨간색)·문의·보낼 고객 문자가 새로 생기면 알림이 옵니다." />
        </div>
      </details>
      <p className="note px-1">PO 트래커 기준 · 매시간 작업(24시간, 매시 30분)이 끝날 때마다 갱신 · 마지막 갱신 {pos[0] ? kst(pos.reduce((m, p) => (p.synced_at > m ? p.synced_at : m), pos[0].synced_at)) : "-"}</p>
    </main>
  );
}

const rank = (p: HdPo) => (p.flags.some((f) => f.level === "red") ? 0 : 1);

function kst(iso: string) {
  const k = new Date(Date.parse(iso) + 9 * 3600e3);
  return `${k.getUTCMonth() + 1}/${k.getUTCDate()} ${String(k.getUTCHours()).padStart(2, "0")}:${String(k.getUTCMinutes()).padStart(2, "0")}`;
}
function ago(iso: string) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60e3);
  if (m < 60) return `${m}분 전`;
  if (m < 48 * 60) return `${Math.round(m / 60)}시간 전`;
  return `${Math.round(m / 1440)}일 전`;
}

function RunLine({ last, stale }: { last: HdRun | null; stale: boolean }) {
  if (!last) return <div className="hd-bad text-sm font-semibold mt-1">매시간 작업 기록이 아직 없습니다</div>;
  const bad = Object.entries(last.checks || {}).filter(([, c]) => c && c.ok === false);
  return (
    <div className="mt-1 space-y-1">
      <div className={"text-sm " + (stale ? "hd-bad font-semibold" : "")}>
        {stale ? "⚠ 매시간 작업이 90분 넘게 안 돌았습니다 · " : last.kind === "manual" ? "수동 갱신 " : "매시간 작업 "}마지막 {kst(last.run_at)} ({ago(last.run_at)})
      </div>
      {stale && <div className="note">회사 PC가 켜져 있는지, Claude 앱이 열려 있는지 확인해 주세요.</div>}
      <div className="flex flex-wrap gap-1">
        {Object.entries(last.checks || {}).map(([k, c]) => (
          <span key={k} className={"pill " + (c?.ok === false ? "neg" : "pos")}>{c?.ok === false ? "✕" : "✓"} {CHECK_LABEL[k] || k}</span>
        ))}
      </div>
      {bad.map(([k, c]) => <div key={k} className="hd-bad text-[13px]">{CHECK_LABEL[k] || k}: {c.msg || "확인 필요"}</div>)}
    </div>
  );
}

function Kpi({ n, l, sub, tone, href }: { n: number; l: string; sub?: string; tone?: "bad" | "ok"; href: string }) {
  return (
    <a href={href} className={"hd-kpi " + (tone || "")}>
      <b className="tabular-nums">{n}</b><span>{l}</span>{sub && <span className="note">{sub}</span>}
    </a>
  );
}

const items = (p: HdPo) => p.items.map((i) => `${i.sku}×${i.qty}`).join(", ");
const ups = (t: string) => `https://www.ups.com/track?loc=en_US&tracknum=${t}`;

function Steps({ p }: { p: HdPo }) {
  const cur = stageIdx(p.stage);
  const lvl = p.flags.some((f) => f.level === "red") ? "red" : p.flags.some((f) => f.level === "ask") ? "ask" : p.flags.length ? "amber" : "";
  return (
    <div className="hd-steps" aria-label={`단계: ${STAGES[cur]?.label || p.stage}`}>
      {STAGES.map((s, i) => (
        <span key={s.key} className={"st " + (i < cur || p.stage === "delivered" ? "done" : i === cur ? "cur " + lvl : "")}>
          <i /><em>{s.short}</em>
        </span>
      ))}
    </div>
  );
}

function FlagLine({ f, hideNext }: { f: HdFlag; hideNext?: boolean }) {
  return (
    <div className={"hd-flag " + f.level}>
      <div className="font-semibold">{f.level === "ask" ? "문의 필요 · " : ""}{f.text}</div>
      {!hideNext && <div className="text-[13px]">→ {f.next}</div>}
    </div>
  );
}

function Meta({ p }: { p: HdPo }) {
  return (
    <div className="note flex flex-wrap gap-x-2 gap-y-0.5">
      <span>주문 {md(p.order_date)}</span>
      {p.ship_by && <span>Ship By {md(p.ship_by)}</span>}
      <span>{p.state}{p.addr_type === "Commercial" ? " · 상업" : ""}</span>
      {p.warehouse && <span>{p.warehouse} 창고</span>}
      {p.weight_lb ? <span>{Math.round(p.weight_lb)} lb</span> : null}
    </div>
  );
}

function PoCard({ p, today, compact, inq, ev }: { p: HdPo; today: string; compact?: boolean; inq?: HdInquiry; ev?: HdEvent[] }) {
  const late = p.ship_by && p.ship_by < today && (p.stage === "request" || p.stage === "awaiting");
  return (
    <article id={`po-${p.po}`} className="card hd-po space-y-2">
      <div className="flex items-baseline gap-2 flex-wrap">
        <b className="text-[15px] tabular-nums">{p.po}</b>
        <span className="text-[13px] text-[var(--fg-2)]">{items(p)}</span>
        {late && <span className="pill neg">Ship By 지남</span>}
      </div>
      {isReship(p) && <ReshipBanner p={p} />}
      <Meta p={p} />
      {p.flags.map((f) => <FlagLine key={f.code} f={f} hideNext={!!inq} />)}
      {inq && <InqLine q={inq} today={today} />}
      {!compact && <Steps p={p} />}
      {(p.ups_status || p.tracking.length > 0) && (
        <div className="text-[13px] flex flex-wrap gap-x-2 gap-y-1 items-center">
          {p.ups_status && <span>UPS: {p.ups_status}{p.ups_last_scan ? <span className="note"> (조회 {md(p.ups_last_scan)})</span> : null}</span>}
          {p.ups_eta && !p.delivered_on && <span className={p.ups_eta < today ? "pill warn" : "pill"}>예상 {md(p.ups_eta)}</span>}
        </div>
      )}
      {p.tracking.length > 0 && (
        <div className="hd-trklist">
          <span className="note">트래킹 {p.tracking.length}개 · 누르면 UPS 조회</span>
          <div>{p.tracking.map((t, i) => <a key={t} href={ups(t)} target="_blank" rel="noreferrer" className="hd-trk tabular-nums">{p.tracking.length > 1 ? `${i + 1}. ` : ""}{t}</a>)}</div>
        </div>
      )}
      <EvFold ev={ev} />
    </article>
  );
}

// 재발송 건 (Dennis 12/10): 트래커 비고에 '재발송'이 있으면 재발송으로 보고, 새 트래킹은 마지막 트래킹
const isReship = (p: HdPo) => /재발송/.test(p.note || "");
const reshipInfo = (p: HdPo) => {
  const m = (p.note || "").match(/재발송\s*(\d{1,2}\/\d{1,2})/);
  return { date: m ? m[1] : "", trk: p.tracking.length > 1 ? p.tracking[p.tracking.length - 1] : p.tracking[0] };
};

function ReshipBanner({ p }: { p: HdPo }) {
  const r = reshipInfo(p);
  return (
    <div className="hd-reship">
      <span className="tag">재발송</span>
      <span>{r.date ? `${r.date} 다시 보냄` : "다시 보내는 중"}</span>
      {r.trk && <a href={ups(r.trk)} target="_blank" rel="noreferrer" className="hd-trk tabular-nums">새 트래킹 {r.trk}</a>}
    </div>
  );
}

function PoRow({ p }: { p: HdPo }) {
  const st = STAGES[stageIdx(p.stage)];
  const took = p.shipped_on && p.delivered_on ? daysBetween(p.shipped_on, p.delivered_on) : null;
  return (
    <div id={`po-${p.po}`} className="hd-row py-2 flex items-center gap-2 text-[13px]">
      <div className="min-w-0 flex-1">
        <div className="flex gap-2 items-baseline">{isReship(p) && <span className="hd-tag-reship">재발송</span>}<b className="tabular-nums">{p.po}</b><span className="truncate text-[var(--fg-2)]">{items(p)}</span></div>
        <div className="note">{p.state} · {p.stage === "delivered" ? `완료 ${md(p.delivered_on)}${took != null ? ` (${took}일)` : ""}` : `${p.ups_status || st?.label || ""}${p.ups_eta ? ` · 예상 ${md(p.ups_eta)}` : ""}`}</div>
      </div>
      {p.tracking[0] && <a href={ups(p.tracking[p.tracking.length - 1])} target="_blank" rel="noreferrer" className="hd-trk shrink-0">UPS</a>}
    </div>
  );
}

function InqLine({ q, today }: { q: HdInquiry; today: string }) {
  const days = q.asked_on ? daysBetween(q.asked_on, today) : null;
  return (
    <div className="text-[13px] secnote">
      <b>문의</b> {q.asked_to}{q.asked_on ? ` · ${md(q.asked_on)}` : ""} · {q.status === "draft" ? "임시보관함" : `답 기다리는 중${days != null ? ` ${days}일째` : ""}`}
      {q.next_action && <div className="note">→ {q.next_action}</div>}
    </div>
  );
}

// 문의 메모 (Dennis 12/10: 한 덩어리라 복잡) → 가장 최근 한 줄만 보이고, 나머지는 접어서 한 줄씩
function NoteFold({ text }: { text: string | null }) {
  const parts = (text || "").split(/\s+\/\s+/).map((x) => x.trim()).filter(Boolean);
  if (!parts.length) return null;
  const latest = parts[parts.length - 1];
  const older = parts.slice(0, -1).reverse();
  return (
    <div className="hd-note">
      <div className="lt"><span className="lb">최근</span>{latest}</div>
      {older.length > 0 && (
        <details>
          <summary className="tog">지난 메모 {older.length}</summary>
          <ul>{older.map((x, i) => <li key={i}>{x}</li>)}</ul>
        </details>
      )}
    </div>
  );
}

function InqCard({ q, today, ev }: { q: HdInquiry; today: string; ev?: HdEvent[] }) {
  const days = q.asked_on ? daysBetween(q.asked_on, today) : null;
  const draft = q.status === "draft";
  return (
    <article className="card hd-po space-y-1.5">
      <div className="flex items-baseline gap-2 flex-wrap">
        <span className="pill acc">문의</span>
        <b className="text-[14px]">{q.topic}</b>
      </div>
      <div className="note flex flex-wrap gap-x-2">
        {q.asked_to && <span>{q.asked_to}</span>}
        {q.asked_on && <span>{draft ? "작성" : "문의"} {md(q.asked_on)}</span>}
      </div>
      <div className={"hd-flag " + (draft ? "amber" : days != null && days >= 3 ? "red" : "ask")}>
        <div className="font-semibold">{draft ? "메일이 아직 임시보관함에 있음" : `답 기다리는 중${days != null ? ` (${days}일째)` : ""}`}</div>
        {q.next_action && <div className="text-[13px]">→ {q.next_action}</div>}
      </div>
      <NoteFold text={q.note} />
      <EvFold ev={ev} />
    </article>
  );
}

const KIND: Record<string, string> = { mail_out: "보냄", mail_in: "받음", ups: "UPS", rithum: "Rithum", invoice: "인보이스", note: "메모", ticket: "티켓" };

/** PO 카드 안 '기록' — 최근 것이 위. 없으면 '창고와 주고받은 기록 없음' */
function EvFold({ ev }: { ev?: HdEvent[] }) {
  if (!ev?.length) return <div className="note">주고받은 기록 없음</div>;
  return (
    <details className="hd-ev">
      <summary className="tog">기록 {ev.length} · 마지막 {kst(ev.reduce((m, e) => (e.at > m ? e.at : m), ev[0].at))}</summary>
      <Log ev={ev} />
    </details>
  );
}

const WD = ["일", "월", "화", "수", "목", "금", "토"];
function dayKey(iso: string) {
  const d = new Date(new Date(iso).getTime() + 9 * 3600e3);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} (${WD[d.getUTCDay()]})`;
}
function hm(iso: string) {
  const d = new Date(new Date(iso).getTime() + 9 * 3600e3);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

// 주고받은 기록 (Dennis 12/10: 너무 붙어 있어 안 읽힘 → 날짜별로 나누고 한 건씩 칸으로)
function Log({ ev, showPo }: { ev: HdEvent[]; showPo?: boolean }) {
  if (!ev.length) return <div className="note">기록이 없습니다.</div>;
  const days: [string, HdEvent[]][] = [];
  const sorted = [...ev].sort((a, b) => b.at.localeCompare(a.at));   // 최신이 위
  for (const e of sorted) {
    const k = dayKey(e.at);
    if (!days.length || days[days.length - 1][0] !== k) days.push([k, []]);
    days[days.length - 1][1].push(e);
  }
  return (
    <div className="hd-log2">
      {days.map(([d, list]) => (
        <div key={d} className="day">
          <div className="dh">{d} <span className="note">(한국 시간)</span></div>
          {list.map((e) => (
            <div key={e.id} className={`it ${e.kind}`}>
              <div className="top">
                <span className="t tabular-nums">{hm(e.at)}</span>
                <span className="k">{KIND[e.kind] || e.kind}</span>
                {showPo && e.po && <b className="tabular-nums">{e.po}</b>}
                {e.who && <span className="w">{e.who}</span>}
              </div>
              <div className="ti">{e.title}</div>
              {e.body && <div className="bd">{e.body}</div>}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function md(s: string | null) { return s ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}` : ""; }
