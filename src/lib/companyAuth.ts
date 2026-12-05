// 회사 계정 로그인(사내 Supabase Auth `ai_data_hub`) — 서버·브라우저·proxy가 같이 쓰는 값과 규칙.
// 가이드: 스피드랙 사내 앱 로그인·계정 센터 연동 가이드(ms-account.vercel.app/app-guide.md)
// - 로그인 확인만 회사 계정으로 한다. 앱 데이터는 이 앱의 Supabase에 그대로 있고, 앱 서버가 로그인 확인 뒤 대신 읽는다.
// - 키·주소는 코드에 적지 않는다(Vercel 환경변수). 값이 없으면 대신 쓸 값 없이 바로 에러.

/** 회사 로그인 Supabase 주소·공개 키. NEXT_PUBLIC_ 값은 빌드 때 그대로 들어가므로 이름을 직접 적어 읽는다 */
export function authEnv() {
  const url = process.env.NEXT_PUBLIC_AUTH_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_AUTH_SUPABASE_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_AUTH_SUPABASE_URL / NEXT_PUBLIC_AUTH_SUPABASE_KEY 가 설정되지 않았습니다.");
  return { url, key };
}

// 세션 쿠키 이름은 Supabase가 프로젝트 주소로 정한다(sb-<회사 프로젝트>-auth-token) — 앱 DB의 예전 로그인 쿠키와 겹치지 않는다

export const INACTIVE_MESSAGE = "비활성화된 계정입니다. 관리자에게 문의해 주세요.";

type Claims = { user_metadata?: { status?: string; full_name?: string } | Record<string, unknown>; app_metadata?: { must_change_password?: boolean } | Record<string, unknown>; [k: string]: unknown };

/** 퇴사·비활성 — user_metadata.status가 있고 ONLINE이 아니면 막는다(막는 쪽으로만 쓰는 보조 신호. 실제 차단은 회사 쪽 계정 차단) */
export function isInactive(c: Claims | null | undefined) {
  const s = (c?.user_metadata as { status?: unknown } | undefined)?.status;
  return typeof s === "string" && s !== "" && s !== "ONLINE";
}
/** 첫 로그인 비밀번호 변경 필요 — app_metadata에서만 본다(user_metadata 아님) */
export function mustChangePassword(c: Claims | null | undefined) {
  return (c?.app_metadata as { must_change_password?: unknown } | undefined)?.must_change_password === true;
}
/** 표시 이름: full_name → 이메일 앞부분 */
export function displayName(c: Claims | null | undefined, email: string) {
  const n = (c?.user_metadata as { full_name?: unknown } | undefined)?.full_name;
  return typeof n === "string" && n.trim() ? n.trim() : email.split("@")[0];
}

/** 계정 센터 화면 주소 — 비밀번호 찾기·처음 로그인(reset) / 비밀번호 변경(change). 바꾼 뒤 [앱으로 돌아가기]로 이 앱의 고정 주소에 돌아온다 */
export function accountCenterUrl(path: "reset" | "change", origin?: string): string | null {
  const center = (process.env.NEXT_PUBLIC_ACCOUNT_CENTER_URL || "").replace(/\/+$/, "");
  if (!center) return null;
  const app = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");
  const back = `${app || origin || (typeof window !== "undefined" ? window.location.origin : "")}/`;
  return `${center}/${path}?return=${encodeURIComponent(back)}`;
}

/** 회사 로그인 오류 → 한국어 안내 (가이드 §6-2) */
export function loginErrorMessage(error: { code?: string; message?: string } | null | undefined): string {
  const m = error?.message || ""; const c = error?.code || "";
  if (c === "user_banned" || /banned/i.test(m)) return INACTIVE_MESSAGE;
  if (c === "invalid_credentials" || /invalid login credentials/i.test(m)) return "이메일 또는 비밀번호가 올바르지 않습니다.";
  if (c === "email_not_confirmed" || /email not confirmed/i.test(m)) return "이메일 인증이 완료되지 않았습니다. 관리자에게 문의해 주세요.";
  if (c === "over_request_rate_limit" || /rate limit/i.test(m)) return "시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.";
  if (/failed to fetch|network/i.test(m)) return "서버에 연결되지 않습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.";
  return "로그인하지 못했습니다. 잠시 후 다시 시도해 주세요.";
}
