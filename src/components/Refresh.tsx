"use client";
import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";

// 새로고침 버튼 (Dennis 12/7: 앱을 껐다 켜지 않고 최신 판매·출고를 보게).
// 앱으로 다시 돌아왔을 때(백그라운드 → 화면)도 자동으로 한 번 새로 읽는다.
export function Refresh() {
  const router = useRouter();
  const [busy, start] = useTransition();
  const go = () => start(() => router.refresh());
  useEffect(() => {
    const on = () => { if (document.visibilityState === "visible") start(() => router.refresh()); };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, [router]);
  return (
    <button className="btn hd-refresh !py-1 !px-2 text-xs" onClick={go} disabled={busy} aria-label="새로고침">
      <svg className={busy ? "spin" : ""} viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 12a9 9 0 1 1-2.64-6.36" /><path d="M21 3v6h-6" />
      </svg>
      <span>{busy ? "불러오는 중" : "새로고침"}</span>
    </button>
  );
}
