// 홈디포 출고 현황(Dennis 12/5, VOC 플랫폼에서 분리) — 회사 PC의 PO 트래커를 매시간 작업이 이 앱 DB에 올린 것을 읽는다.
// 볼 수 있는 사람: HD_VIEWERS(기본 조승균)만. 고객 이름·주소·전화는 DB에 없다(주 state 까지만).
import { viewer } from "@/lib/auth";
import { rpc } from "@/lib/db";

export type HdFlag = { code: string; level: "red" | "amber" | "ask"; text: string; next: string };
export type HdPo = {
  po: string; order_date: string | null; ship_by: string | null; items: { sku: string; qty: number }[]; qty: number;
  state: string | null; addr_type: string | null; warehouse: string | null; ship_via: string | null; weight_lb: number | null;
  request: string | null; request_sent_at: string | null; shipped_on: string | null; tracking: string[]; rithum: string | null;
  invoice: string | null; ups_status: string | null; ups_last_scan: string | null; ups_eta: string | null; amount: number | null; delivered_on: string | null;
  stage: Stage; flags: HdFlag[]; note: string | null; synced_at: string;
};
export type HdRun = { id: number; run_at: string; kind: string; ok: boolean; checks: Record<string, { ok: boolean; msg?: string }>; summary: string | null };
export type HdInquiry = { id: string; po: string | null; topic: string; asked_to: string | null; asked_on: string | null; status: string; next_action: string | null; note: string | null };
/** 고객 문자 상태 — 번호·이름·문안은 앱에 없다(Google 메시지 웹에만, Dennis 12/5) */
export type HdSms = { id: string; po: string | null; reason: string | null; status: string; created_at: string | null; sent_at: string | null };
export type HdEvent = { id: number; po: string | null; at: string; kind: string; who: string | null; title: string; body: string | null };
export type Stage = "request" | "awaiting" | "rithum" | "invoice" | "transit" | "delivered" | "cancelled";

/** 단계 — PO가 지금 어디에 있는지(택배 조회처럼). 순서대로 */
export const STAGES: { key: Stage; label: string; short: string }[] = [
  { key: "request", label: "출고 요청 전", short: "요청" },
  { key: "awaiting", label: "창고 출고 대기", short: "출고" },
  { key: "rithum", label: "Rithum 입력 대기", short: "Rithum" },
  { key: "invoice", label: "인보이스 대기", short: "인보이스" },
  { key: "transit", label: "배송 중", short: "배송" },
  { key: "delivered", label: "배송 완료", short: "완료" },
];
export const stageIdx = (s: Stage) => STAGES.findIndex((x) => x.key === s);

export const CHECK_LABEL: Record<string, string> = { pc: "회사 PC", chrome: "Chrome", rithum: "Rithum", scm: "SCM", outlook: "Outlook", excel: "PO 트래커", ups: "UPS" };

type Dash = { pos: HdPo[]; runs: HdRun[]; inquiries: HdInquiry[]; events: HdEvent[]; sms: HdSms[] };

/** 화면에 필요한 것 전부 — 볼 수 없는 사람이면 아무것도 읽지 않는다 */
export async function loadHd(): Promise<Dash | null> {
  // 로그인 확인과 DB 읽기를 동시에 시작(왕복 한 번 절약). 볼 수 없는 사람이면 읽은 것은 버리고 아무것도 돌려주지 않는다.
  const data = rpc<Dash>("hd_dashboard");
  data.catch(() => {}); // 확인 실패로 버릴 때 처리 안 된 에러가 남지 않게
  if (!(await viewer())) return null;
  const d = await data;
  return {
    ...d,
    pos: (d.pos || []).map((x) => ({ ...x, weight_lb: x.weight_lb == null ? null : Number(x.weight_lb), amount: x.amount == null ? null : Number(x.amount), flags: x.flags || [], tracking: x.tracking || [] })),
  };
}

/** 근무 시간(한국 평일 08:30~18:30)에 매시간 작업이 90분 넘게 안 돌았으면 멈춘 것으로 본다 */
export function runStale(lastRunIso: string | null, now = Date.now()) {
  const k = new Date(now + 9 * 3600e3);
  const mins = k.getUTCHours() * 60 + k.getUTCMinutes();
  const work = mins >= 9 * 60 + 40 && mins <= 18 * 60 + 30; // 주말도 매시간 작업이 돈다(Dennis 12/6)
  return work && (!lastRunIso || now - new Date(lastRunIso).getTime() > 90 * 60e3);
}

const DAY = 864e5;
/** 미국 동부 오늘(YYYY-MM-DD) */
export const etToday = (now = Date.now()) => new Date(now - 5 * 3600e3).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
