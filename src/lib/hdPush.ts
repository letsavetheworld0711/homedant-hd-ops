// 홈디포 출고 알림 — hd_alerts에 쌓인 '확인 필요'를 이 앱에 등록된 휴대폰으로 보낸다(한 사람용 앱이라 구독 전부).
// 같은 문제는 hd_ops_sync가 alert_key로 한 번만 넣는다. DB 함수가 먼저 '보내는 중'으로 잡은 것만 보낸다.
// 여러 건이 한꺼번에 쌓이면 한 알림으로 묶는다.
import { rpc } from "@/lib/db";
import { sendPush, vapidStatus, type PushSub } from "@/lib/webpush";

type Alert = { id: number; level: string; title: string; body: string | null; url: string };
type Sub = PushSub & { id: string; fail_count: number };

export async function dispatchHd(): Promise<{ ok: boolean; note: string; alerts: number; sent: number }> {
  const vs = vapidStatus(); if (!vs.ok) return { ok: false, note: vs.reason, alerts: 0, sent: 0 };
  // 밤(한국 22:00~08:00)에는 보내지 않고 쌓아 둔다 → 08:00 첫 발송 때 한 번에 모아서 (Dennis 12/11)
  const kstHour = (new Date().getUTCHours() + 9) % 24;
  if (kstHour >= 22 || kstHour < 8) return { ok: true, note: "밤 시간, 아침에 모아서 보냄", alerts: 0, sent: 0 };
  const list = await rpc<Alert[]>("hd_alerts_claim");
  if (!list?.length) return { ok: true, note: "보낼 알림 없음", alerts: 0, sent: 0 };
  const subs = await rpc<Sub[]>("hd_subs");
  const payload = list.length === 1
    ? { title: list[0].title, body: list[0].body || "", url: "/ship", tag: `hd-${list[0].id}`, sticky: list[0].level !== "amber" }
    : { title: `홈디포 출고 확인 필요 ${list.length}건`, body: list.slice(0, 4).map((a) => (a.body || a.title).split("\n")[0]).join("\n") + (list.length > 4 ? `\n외 ${list.length - 4}건` : ""), url: "/ship", tag: `hd-batch-${list[0].id}`, sticky: true };
  let sent = 0; const errors: string[] = [];
  await Promise.all((subs || []).map(async (s) => {
    const r = await sendPush(s, payload, vs.v);
    if (r.ok) sent++; else errors.push(`${r.status} ${r.error || ""}`.trim());
    await rpc("hd_sub_mark", { p_id: s.id, p_ok: r.ok, p_gone: !!r.gone, p_error: r.ok ? null : `${r.status} ${r.error || ""}` });
  }));
  const result = { state: sent ? "sent" : "failed", at: new Date().toISOString(), subs: (subs || []).length, sent, errors: errors.slice(0, 3) };
  await rpc("hd_alerts_done", { p_ids: list.map((a) => a.id), p_result: result });
  return { ok: true, note: sent ? "보냄" : "받을 휴대폰 없음/실패", alerts: list.length, sent };
}

/** 이 브라우저로 테스트 알림 */
export async function sendTestHd(endpoint: string) {
  const vs = vapidStatus(); if (!vs.ok) return { ok: false, error: vs.reason };
  const subs = await rpc<Sub[]>("hd_subs");
  const s = (subs || []).find((x) => x.endpoint === endpoint);
  if (!s) return { ok: false, error: "이 브라우저가 등록돼 있지 않습니다. 알림을 다시 눌러 주세요." };
  const r = await sendPush(s, { title: "홈디포 출고 테스트 알림", body: "이 휴대폰으로 확인 필요 알림이 옵니다.", url: "/ship", tag: "hd-test" }, vs.v);
  if (r.gone) await rpc("hd_sub_mark", { p_id: s.id, p_ok: false, p_gone: true, p_error: null });
  return r.ok ? { ok: true } : { ok: false, error: `보내기 실패(${r.status})` };
}
