"use client";
import { usePathname } from "next/navigation";

// 탭을 누르면 바로 보이는 뼈대 화면 — 서버가 화면을 다 만들 때까지 멈춘 것처럼 보이지 않게.
// 이 파일이 있어야 아래 탭 링크가 다른 탭을 미리 불러온다(동적 화면은 loading 없으면 미리 불러오지 않음).
export default function Loading() {
  const p = usePathname();
  const title = p.startsWith("/ship") ? "출고" : "주문";
  return (
    <main className="hd mx-auto w-full max-w-[720px] px-3 md:px-6 hd-top hd-tabpad space-y-3" aria-busy="true" aria-label="불러오는 중">
      <section className="card">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-bold">{title}</h1>
          <span className="flex-1" />
          <span className="note">불러오는 중…</span>
        </div>
        <div className="hd-sk mt-2" style={{ height: 14, width: "70%" }} />
      </section>
      <div className="hd-kpis" style={{ gridTemplateColumns: `repeat(${title === "출고" ? 4 : 3}, minmax(0, 1fr))` }}>
        {Array.from({ length: title === "출고" ? 4 : 3 }, (_, i) => <div key={i} className="hd-kpi hd-sk" style={{ height: 72 }} />)}
      </div>
      {[150, 110, 110].map((h, i) => <div key={i} className="card hd-sk" style={{ height: h }} />)}
    </main>
  );
}
