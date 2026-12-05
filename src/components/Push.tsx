"use client";
import { useEffect, useState } from "react";
import { savePushSub, removePushSub, hasPushSub, sendTestPush } from "@/app/push-actions";

// 홈디포 출고 알림(브라우저 알림) — 이 휴대폰·이 브라우저에서 켜고 끄기. 허용은 본인이 직접 누른다.

const supported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
function keyBytes(b64u: string) {
  const s = b64u.replace(/-/g, "+").replace(/_/g, "/"); const raw = atob(s + "=".repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
const toB64u = (buf: ArrayBuffer | null | undefined) => (buf ? btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : "");

async function localSub() {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg ? reg.pushManager.getSubscription() : null;
}

/** 허용 받기 → 서비스 워커 등록 → 구독 → 서버 저장. 저장이 실패하면 실패로 돌려준다(성공처럼 보이지 않게) */
async function subscribe(pub: string): Promise<{ ok: true; endpoint: string } | { ok: false; error: string; denied?: boolean }> {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return perm === "denied" ? { ok: false, denied: true, error: "브라우저에서 이 사이트 알림이 차단됐습니다." } : { ok: false, error: "알림 허용 창에서 '허용'을 누르지 않았습니다. 다시 눌러 주세요." };
  try {
    const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (sub && toB64u(sub.options?.applicationServerKey) !== pub) { await sub.unsubscribe(); sub = null; } // 알림 키가 바뀐 경우
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(pub) });
    const j = sub.toJSON();
    const r = await savePushSub({ endpoint: j.endpoint || "", p256dh: j.keys?.p256dh || "", auth: j.keys?.auth || "" }, navigator.userAgent);
    if (!r.ok) return { ok: false, error: `${r.error} · 다시 눌러 주세요.` };
    return { ok: true, endpoint: j.endpoint || "" };
  } catch (e) {
    return { ok: false, error: `알림 등록 실패(${e instanceof Error ? e.message : String(e)}) · 다시 눌러 주세요.` };
  }
}

type St = "loading" | "ios_home" | "unsupported" | "nokey" | "denied" | "off" | "on";

async function detect(pub: string | null): Promise<{ st: St; endpoint?: string }> {
  if (!supported()) {
    // 아이폰·아이패드: 사파리에서 '홈 화면에 추가'한 웹앱으로 열어야 알림이 된다(iOS 16.4+)
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    return { st: ios && !standalone ? "ios_home" : "unsupported" };
  }
  if (!pub) return { st: "nokey" };
  if (Notification.permission === "denied") return { st: "denied" };
  const sub = await localSub().catch(() => null);
  if (!sub || Notification.permission !== "granted" || toB64u(sub.options?.applicationServerKey) !== pub) return { st: "off" };
  const r = await hasPushSub(sub.endpoint).catch(() => ({ ok: false, on: false }));
  return r.on ? { st: "on", endpoint: sub.endpoint } : { st: "off" };
}

/** 내 계정 화면 — 이 기기에서 알림 켜기·끄기·테스트 */
export function PushToggle({ pub, label }: { pub: string | null; label: string }) {
  const [st, setSt] = useState<St>("loading"); const [ep, setEp] = useState("");
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  useEffect(() => { detect(pub).then((r) => { setSt(r.st); setEp(r.endpoint || ""); }); }, [pub]);

  const on = async () => {
    setBusy(true); setMsg(null);
    const r = await subscribe(pub as string);
    if (r.ok) { setSt("on"); setEp(r.endpoint); setMsg({ t: "이 기기에서 알림을 켰습니다. 테스트 알림으로 확인해 보세요." }); }
    else { if (r.denied) setSt("denied"); setMsg({ t: r.error, bad: true }); }
    setBusy(false);
  };
  const off = async () => {
    setBusy(true); setMsg(null);
    const r = await removePushSub(ep);
    if (!r.ok) { setMsg({ t: `${r.error} · 다시 눌러 주세요.`, bad: true }); setBusy(false); return; }
    await (await localSub().catch(() => null))?.unsubscribe().catch(() => false);
    setSt("off"); setEp(""); setMsg({ t: "이 기기의 알림을 껐습니다." }); setBusy(false);
  };
  const test = async () => {
    setBusy(true); setMsg(null);
    const r = await sendTestPush(ep);
    if (r.ok) setMsg({ t: "테스트 알림을 보냈습니다. 몇 초 안에 안 뜨면 아래 '안 뜰 때'를 확인하세요." });
    else { setMsg({ t: r.error || "보내기 실패", bad: true }); if (r.error?.includes("다시 눌러")) setSt("off"); }
    setBusy(false);
  };

  return (
    <div className="card text-sm space-y-2">
            <p className="note">{label}</p>
      {st === "loading" && <p className="note">확인 중…</p>}
      {st === "ios_home" && (
        <div className="space-y-1">
          <p><b>아이폰은 홈 화면 앱에서만 알림을 받을 수 있습니다.</b></p>
          <ol className="list-decimal pl-5 space-y-0.5">
            <li>이 주소를 <b>사파리</b>로 엽니다.</li>
            <li>아래쪽 공유 버튼(네모에 위 화살표) → <b>홈 화면에 추가</b> → 추가.</li>
            <li>홈 화면에 생긴 <b>홈디포 출고</b> 아이콘으로 열고, 회사 아이디로 한 번 더 로그인합니다.</li>
            <li>이 칸에서 <b>알림 받기</b>를 누르고 &lsquo;허용&rsquo;을 누릅니다.</li>
          </ol>
          <p className="note">iOS 16.4 이상이 필요합니다(설정 → 일반 → 정보 → iOS 버전).</p>
        </div>
      )}
      {st === "unsupported" && <p>이 브라우저는 알림을 지원하지 않습니다. 아이폰은 iOS 16.4 이상에서 홈 화면 앱으로, 안드로이드·PC는 크롬에서 켜 주세요.</p>}
      {st === "nokey" && <p>알림 준비 중입니다. 알림 키가 아직 등록되지 않았습니다.</p>}
      {st === "denied" && <p>이 브라우저에서 이 사이트 알림이 <b>차단</b>돼 있습니다. 주소창 왼쪽 아이콘 → 사이트 설정 → 알림을 &lsquo;허용&rsquo;으로 바꾼 뒤 이 화면을 새로 고치세요.</p>}
      {st === "off" && <button className="btn pri" disabled={busy} onClick={on}>{busy ? "켜는 중…" : "이 기기에서 알림 받기"}</button>}
      {st === "on" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="pill pos">이 기기에서 받는 중</span>
          <button className="btn" disabled={busy} onClick={test}>테스트 알림 보내기</button>
          <button className="btn" disabled={busy} onClick={off}>알림 끄기</button>
        </div>
      )}
      {msg && <p className={`text-xs ${msg.bad ? "text-bad" : "text-ok"}`} role="status">{msg.t}</p>}
      <details className="note"><summary className="cursor-pointer">안 뜰 때</summary>
        <ul className="list-disc pl-4 mt-1 space-y-0.5">
          <li>컴퓨터·브라우저마다 따로 켭니다. 다른 컴퓨터에서도 받으려면 거기서 한 번 더 켜세요.</li>
          <li>아이폰: 설정 → 알림 → 홈디포 출고가 켜져 있어야 합니다. 안드로이드: 설정 → 앱 → Chrome → 알림.</li>
          <li>&lsquo;방해 금지&rsquo;가 꺼져 있어야 합니다.</li>
        </ul>
      </details>
    </div>
  );
}
