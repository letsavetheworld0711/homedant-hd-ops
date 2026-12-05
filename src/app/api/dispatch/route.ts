import { NextResponse } from "next/server";
import { dispatchHd } from "@/lib/hdPush";

// 알림 보내기 — 로그인 없이 부르는 주소(DB 예약 작업이 '보낼 알림이 있을 때만' 5분마다 부른다).
// 받는 값이 없고, 몇 번을 불러도 알림 한 건은 한 번만 보낸다. 응답에는 건수만.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST() {
  try {
    const r = await dispatchHd();
    return NextResponse.json({ ok: r.ok, alerts: r.alerts, sent: r.sent }, { status: r.ok ? 200 : 503 });
  } catch { return NextResponse.json({ ok: false }, { status: 500 }); }
}
