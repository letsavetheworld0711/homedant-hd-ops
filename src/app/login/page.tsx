"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { authBrowser } from "@/lib/supabaseBrowser";
import { accountCenterUrl, loginErrorMessage, INACTIVE_MESSAGE } from "@/lib/companyAuth";

const DOMAIN = "speedrack.kr";

// 회사 계정으로 로그인. 볼 수 있는 사람(HD_VIEWERS)이 아니면 로그인돼도 화면이 열리지 않는다.
function LoginForm() {
  const router = useRouter(); const sp = useSearchParams();
  const [email, setEmail] = useState(""); const [pw, setPw] = useState(""); const [busy, setBusy] = useState(false);
  const e0 = sp.get("e");
  const [err, setErr] = useState(e0 === "inactive" ? INACTIVE_MESSAGE : e0 === "change" ? "비밀번호를 먼저 바꿔야 합니다." : e0 === "noaccess" ? "이 앱은 지정된 사람만 볼 수 있습니다." : "");
  const reset = accountCenterUrl("reset");
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    let error: { message?: string; code?: string } | null = null;
    const id = email.trim(); const full = id.includes("@") ? id : `${id}@${DOMAIN}`;
    try { ({ error } = await authBrowser().auth.signInWithPassword({ email: full, password: pw })); } catch (x) { error = x as Error; }
    setBusy(false);
    if (error) { setErr(loginErrorMessage(error)); return; }
    router.replace("/"); router.refresh();
  }
  return (
    <main className="min-h-screen flex items-start md:items-center justify-center p-5">
      <form onSubmit={submit} className="w-full max-w-sm space-y-3 card">
        <h1 className="flex flex-col items-center gap-3 mb-3 text-center">
          <img src="/homedant-logo.png" alt="HOMEDANT" className="h-5 w-auto" />
          <span className="text-[21px] font-bold leading-none tracking-tight">홈디포 출고</span>
        </h1>
        <p className="note text-center">회사 아이디로 로그인하세요.</p>
        <div className="relative">
          <input className={`input ${email.includes("@") ? "" : "!pr-28"}`} type="text" inputMode="email" placeholder="아이디" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" autoCapitalize="none" spellCheck={false} />
          {!email.includes("@") && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted pointer-events-none" aria-hidden="true">@{DOMAIN}</span>}
        </div>
        <input className="input" type="password" placeholder="비밀번호" value={pw} onChange={(e) => setPw(e.target.value)} required autoComplete="current-password" />
        {err && <div className="text-sm text-bad" role="alert">{err}</div>}
        <button className="btn pri w-full justify-center" disabled={busy}>{busy ? "확인 중…" : "로그인"}</button>
        {reset && <div className="note text-center"><a href={reset} className="underline">비밀번호를 잊으셨나요?</a></div>}
      </form>
    </main>
  );
}

export default function LoginPage() { return <Suspense><LoginForm /></Suspense>; }
