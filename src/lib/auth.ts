// 로그인은 회사 계정(사내 Supabase Auth)으로만 확인하고, 볼 수 있는 사람은 HD_VIEWERS(이메일, 쉼표 구분)뿐이다.
// 기본값 조승균(Dennis 12/5). 이 앱의 데이터는 별도 Supabase(homedant-hd-ops)에 있고 서버만 읽는다.
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import { authEnv, isInactive, mustChangePassword } from "@/lib/companyAuth";

export function viewers(): string[] {
  return (process.env.HD_VIEWERS || "harv0711@speedrack.kr").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
}

export async function authServer() {
  const { url, key } = authEnv();
  const cookieStore = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll(list) { try { list.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); } catch { /* proxy가 갱신 */ } },
    },
  });
}

/** 로그인했고 볼 수 있는 사람이면 이메일, 아니면 null */
export const viewer = cache(async (): Promise<string | null> => {
  if (process.env.NODE_ENV !== "production" && process.env.HD_MOCK_FILE) return "mock"; // 로컬 화면 확인용
  const { data } = await (await authServer()).auth.getClaims();
  const c = data?.claims as (Record<string, unknown> & { sub?: string; email?: string }) | undefined;
  const email = typeof c?.email === "string" ? c.email.trim().toLowerCase() : "";
  if (!c?.sub || !email || isInactive(c) || mustChangePassword(c)) return null;
  return viewers().includes(email) ? email : null;
});
