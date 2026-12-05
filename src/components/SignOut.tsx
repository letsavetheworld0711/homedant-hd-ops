"use client";
import { authBrowser } from "@/lib/supabaseBrowser";

export function SignOut() {
  return (
    <button className="btn !py-1 !px-2 text-xs" onClick={async () => { await authBrowser().auth.signOut({ scope: "local" }); location.href = "/login"; }}>로그아웃</button>
  );
}
