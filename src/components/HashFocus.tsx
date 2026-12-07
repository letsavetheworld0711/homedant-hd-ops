"use client";
import { useEffect } from "react";

// 주문 탭에서 넘어온 #po-XXXX 카드로 이동: 접힌 묶음 안에 있으면 펼치고, 잠깐 강조한다.
export function HashFocus() {
  useEffect(() => {
    const go = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (!id.startsWith("po-")) return;
      const el = document.getElementById(id);
      if (!el) return;
      const d = el.closest("details");
      if (d && !d.open) d.open = true;
      requestAnimationFrame(() => {
        el.scrollIntoView({ block: "start", behavior: "smooth" });
        el.classList.remove("hd-hit");
        void el.offsetWidth;
        el.classList.add("hd-hit");
      });
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);
  return null;
}
