"use server";
import { viewer } from "@/lib/auth";
import { rpc } from "@/lib/db";
import { validSub } from "@/lib/webpush";
import { sendTestHd } from "@/lib/hdPush";

// 휴대폰 알림 등록·해제·테스트 — 볼 수 있는 사람만
export async function savePushSub(s: { endpoint: string; p256dh: string; auth: string }, ua: string) {
  if (!(await viewer())) return { ok: false, error: "로그인이 필요합니다" };
  if (!validSub(s)) return { ok: false, error: "브라우저가 준 알림 정보 형식이 맞지 않습니다" };
  try { await rpc("hd_sub_save", { p_endpoint: s.endpoint, p_p256dh: s.p256dh, p_auth: s.auth, p_ua: String(ua || "") }); return { ok: true }; }
  catch (e) { return { ok: false, error: "저장 실패: " + (e instanceof Error ? e.message : String(e)) }; }
}
export async function removePushSub(endpoint: string) {
  if (!(await viewer())) return { ok: false, error: "로그인이 필요합니다" };
  try { await rpc("hd_sub_delete", { p_endpoint: String(endpoint) }); return { ok: true }; }
  catch (e) { return { ok: false, error: "해제 실패: " + (e instanceof Error ? e.message : String(e)) }; }
}
export async function hasPushSub(endpoint: string) {
  if (!(await viewer())) return { ok: false, on: false };
  try { return { ok: true, on: await rpc<boolean>("hd_sub_has", { p_endpoint: String(endpoint) }) }; } catch { return { ok: false, on: false }; }
}
export async function sendTestPush(endpoint: string) {
  if (!(await viewer())) return { ok: false, error: "로그인이 필요합니다" };
  try { return await sendTestHd(String(endpoint)); } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
}
