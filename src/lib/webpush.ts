// 브라우저 알림(Web Push) 발송 — 표준 그대로: 메시지 암호화 RFC 8291(aes128gcm) + 보내는 쪽 확인 RFC 8292(VAPID).
// 외부 라이브러리 없이 Node 기본 crypto만 쓴다. 키는 Vercel 환경변수(VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY)에만 있다.
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from "crypto";

export type PushSub = { endpoint: string; p256dh: string; auth: string };
export type Vapid = { publicKey: string; privateKey: string; subject: string };
export type VapidStatus = { ok: true; v: Vapid } | { ok: false; reason: string };

const b64u = (b: Uint8Array) => Buffer.from(b).toString("base64url");
const unb64u = (s: string) => Buffer.from(s.trim().replace(/=+$/, ""), "base64url");

/** 환경변수의 알림 키 — 없거나 형식이 틀리거나 두 키가 짝이 아니면 ok=false(발송하지 않음) */
export function vapidStatus(): VapidStatus {
  const pubS = (process.env.VAPID_PUBLIC_KEY || "").trim(), privS = (process.env.VAPID_PRIVATE_KEY || "").trim();
  if (!pubS || !privS) return { ok: false, reason: "알림 키가 등록되지 않았습니다" };
  const pub = unb64u(pubS), priv = unb64u(privS);
  if (pub.length !== 65 || pub[0] !== 4 || priv.length !== 32) return { ok: false, reason: "알림 키 형식이 맞지 않습니다" };
  try {
    const e = createECDH("prime256v1"); e.setPrivateKey(priv);
    if (!e.getPublicKey().equals(pub)) return { ok: false, reason: "공개 키와 비공개 키가 짝이 아닙니다" };
  } catch { return { ok: false, reason: "알림 키 형식이 맞지 않습니다" }; }
  const app = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");
  const subject = (process.env.VAPID_SUBJECT || "").trim() || (app.startsWith("https://") ? app : "https://homedant-hd-ops.vercel.app");
  return { ok: true, v: { publicKey: b64u(pub), privateKey: b64u(priv), subject } };
}

/** 받을 수 있는 알림 서버(브라우저 회사의 푸시 서버)만 — 아무 주소로나 서버가 요청을 보내지 않게 */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /^web\.push\.apple\.com$/, /\.push\.apple\.com$/];
export function validSub(s: { endpoint?: unknown; p256dh?: unknown; auth?: unknown }): s is PushSub {
  if (typeof s.endpoint !== "string" || typeof s.p256dh !== "string" || typeof s.auth !== "string") return false;
  if (s.endpoint.length > 1000) return false;
  try {
    const u = new URL(s.endpoint);
    if (u.protocol !== "https:" || !PUSH_HOSTS.some((r) => r.test(u.hostname))) return false;
    const k = unb64u(s.p256dh), a = unb64u(s.auth);
    return k.length === 65 && k[0] === 4 && a.length === 16;
  } catch { return false; }
}

/** 보내는 쪽 확인 헤더(VAPID JWT, ES256) — 12시간 유효 */
export function vapidHeader(endpoint: string, v: Vapid, nowSec = Math.floor(Date.now() / 1000)) {
  const aud = new URL(endpoint).origin;
  const head = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(Buffer.from(JSON.stringify({ aud, exp: nowSec + 12 * 3600, sub: v.subject })));
  const pub = unb64u(v.publicKey);
  const key = createPrivateKey({ key: { kty: "EC", crv: "P-256", d: v.privateKey, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: "jwk" });
  const sig = sign("sha256", Buffer.from(`${head}.${body}`), { key, dsaEncoding: "ieee-p1363" });
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${v.publicKey}`;
}

/** 메시지 암호화(aes128gcm, 레코드 하나) — 받는 브라우저의 키(p256dh·auth)로만 풀린다 */
export function encryptPayload(sub: PushSub, payload: Buffer) {
  const ua = unb64u(sub.p256dh), authSecret = unb64u(sub.auth);
  const ecdh = createECDH("prime256v1"); const asPub = ecdh.generateKeys();
  const secret = ecdh.computeSecret(ua);
  const ikm = Buffer.from(hkdfSync("sha256", secret, authSecret, Buffer.concat([Buffer.from("WebPush: info\0"), ua, asPub]), 32));
  const salt = randomBytes(16);
  const cek = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const c = createCipheriv("aes-128-gcm", cek, nonce);
  const ct = Buffer.concat([c.update(Buffer.concat([payload, Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPub.length]), asPub, ct]);
}

export type PushResult = { ok: boolean; gone: boolean; status: number; error?: string };

/** 한 브라우저로 보내기. gone = 브라우저가 구독을 끊음(404·410) → 저장된 구독을 지운다 */
export async function sendPush(sub: PushSub, data: Record<string, unknown>, v: Vapid, ttlSec = 2 * 86400): Promise<PushResult> {
  const payload = Buffer.from(JSON.stringify(data));
  if (payload.length > 3000) return { ok: false, gone: false, status: 0, error: "알림 내용이 너무 깁니다" };
  try {
    const res = await fetch(sub.endpoint, {
      method: "POST",
      headers: { Authorization: vapidHeader(sub.endpoint, v), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: String(ttlSec), Urgency: "normal" },
      body: new Uint8Array(encryptPayload(sub, payload)),
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) return { ok: true, gone: false, status: res.status };
    const text = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 160);
    return { ok: false, gone: res.status === 404 || res.status === 410, status: res.status, error: text || res.statusText };
  } catch (e) {
    return { ok: false, gone: false, status: 0, error: e instanceof Error ? e.message : String(e) };
  }
}
