import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authEnv, isInactive, mustChangePassword, accountCenterUrl } from "@/lib/companyAuth";

// 회사 계정 세션 확인 + 볼 수 있는 사람(HD_VIEWERS, 기본 조승균)만 통과
const VIEWERS = (process.env.HD_VIEWERS || "harv0711@speedrack.kr").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);

export async function proxy(request: NextRequest) {
  if (process.env.NODE_ENV !== "production" && process.env.HD_MOCK_FILE) return NextResponse.next({ request }); // 로컬 화면 확인용
  const { url, key } = authEnv();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims?.sub ? data.claims : null;
  const p = request.nextUrl.pathname;
  const isLogin = p.startsWith("/login");
  const isPublicApi = p === "/api/dispatch"; // DB 예약 작업이 부름 · 받는 값 없음 · 건수만 돌려줌
  const go = (to: string | URL) => { const r = NextResponse.redirect(to); response.cookies.getAll().forEach((c) => r.cookies.set(c)); return r; };
  const toLogin = (e?: string) => { const u = request.nextUrl.clone(); u.pathname = "/login"; u.search = ""; if (e) u.searchParams.set("e", e); return u; };

  if (isPublicApi) return response;
  if (claims && (isInactive(claims) || mustChangePassword(claims))) {
    const change = mustChangePassword(claims) && !isInactive(claims);
    await supabase.auth.signOut({ scope: "local" });
    const center = change ? accountCenterUrl("change", request.nextUrl.origin) : null;
    if (center) return go(center);
    return isLogin ? response : go(toLogin(change ? "change" : "inactive"));
  }
  const email = typeof claims?.email === "string" ? claims.email.toLowerCase() : "";
  if (claims && !VIEWERS.includes(email)) {
    await supabase.auth.signOut({ scope: "local" }); // 다른 직원 계정이면 이 브라우저에서 바로 로그아웃
    if (p.startsWith("/api/")) return NextResponse.json({ error: "권한이 없습니다." }, { status: 403 });
    return isLogin ? response : go(toLogin("noaccess"));
  }
  if (!claims && !isLogin) {
    if (p.startsWith("/api/")) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    return go(toLogin());
  }
  if (claims && isLogin) { const u = request.nextUrl.clone(); u.pathname = "/"; u.search = ""; return go(u); }
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|sw\\.js$|manifest\\.webmanifest$|.*\\.(?:svg|png|jpg|jpeg|webp|ico|woff2?)$).*)"] };
