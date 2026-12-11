import type { NextConfig } from "next";

// 보안 헤더 — iframe 금지, 형식 추측 금지, 외부로 주소 안 넘김, 기기 권한 차단, HTTPS 고정, 검색엔진 색인 금지
const SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
];

const nextConfig: NextConfig = {
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
  poweredByHeader: false,
  // 탭 전환 속도: 한 번 본 탭(또는 미리 불러온 탭)은 60초 동안 휴대폰에 둔 것을 바로 보여 준다.
  // 데이터는 매시간 갱신이라 충분히 새것. 새로고침 버튼·앱 복귀 시 자동 새로고침은 그대로 서버에서 새로 읽는다.
  experimental: { staleTimes: { dynamic: 60, static: 60 } },
  env: {
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : ""),
  },
  async headers() { return [{ source: "/:path*", headers: SECURITY_HEADERS }]; },
};

export default nextConfig;
