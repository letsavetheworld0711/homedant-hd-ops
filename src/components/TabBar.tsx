"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

// 아래 탭 두 개: 주문 · 출고 (로그인 화면에서는 숨김)
// prefetch: 지금 탭을 보는 동안 다른 탭을 통째로 미리 불러 둬서 누르면 바로 바뀐다
const TABS = [
  { href: "/", l: "주문", icon: <><path d="M6 6h15l-1.5 9h-12z" /><path d="M6 6 5 3H2" /><circle cx="9" cy="20" r="1.5" /><circle cx="18" cy="20" r="1.5" /></> },
  { href: "/ship", l: "출고", icon: <><path d="M1 5h13v11H1zM14 9h4l3 3v4h-7z" /><circle cx="5.5" cy="18.5" r="2" /><circle cx="17.5" cy="18.5" r="2" /></> },
];

export function TabBar() {
  const p = usePathname();
  if (p.startsWith("/login")) return null;
  return (
    <nav className="hd-tabbar" aria-label="화면 이동">
      {TABS.map((t) => {
        const on = t.href === "/" ? p === "/" : p.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} prefetch className={on ? "on" : ""} aria-current={on ? "page" : undefined}>
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{t.icon}</svg>
            <span>{t.l}</span>
          </Link>
        );
      })}
    </nav>
  );
}
