"use client";
import { useState } from "react";

// 최근 14일 막대 (Dennis 12/7: 주문 수 / 판매 수량 탭으로 바꿔 보기)
type Day = { day: string; n: number; qty: number; amt: number };
const md = (s: string) => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;

export function Chart14({ days, today }: { days: Day[]; today: string }) {
  const [k, setK] = useState<"n" | "qty">("n");
  const max = Math.max(1, ...days.map((x) => x[k]));
  const total = days.reduce((s, x) => s + x[k], 0);
  const unit = k === "n" ? "건" : "개";
  return (
    <section className="card space-y-2">
      <div className="flex items-center gap-2">
        <h2 className="font-semibold text-[15px]">최근 14일</h2>
        <span className="note tabular-nums">합계 {total}{unit}</span>
        <span className="flex-1" />
        <div className="hd-seg" role="tablist" aria-label="보기 기준">
          <button role="tab" aria-selected={k === "n"} className={k === "n" ? "on" : ""} onClick={() => setK("n")}>주문</button>
          <button role="tab" aria-selected={k === "qty"} className={k === "qty" ? "on" : ""} onClick={() => setK("qty")}>수량</button>
        </div>
      </div>
      <div className="hd-bars" role="img" aria-label={`최근 14일 일별 ${k === "n" ? "주문 수" : "판매 수량"}`}>
        {days.map((x) => (
          <div key={x.day} className={"b" + (x.day === today ? " today" : "")} title={`${md(x.day)} ${x.n}건 · ${x.qty}개`}>
            <em className="tabular-nums">{x[k] || ""}</em>
            <i style={{ height: `${(x[k] / max) * 80}%` }} />
            <span>{+x.day.slice(8, 10)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
