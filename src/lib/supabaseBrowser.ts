"use client";
import { createBrowserClient } from "@supabase/ssr";
import { authEnv } from "@/lib/companyAuth";

/** 회사 계정 로그인·로그아웃에만 쓴다. 앱 데이터는 브라우저가 직접 읽지 않는다 */
export function authBrowser() {
  const { url, key } = authEnv();
  return createBrowserClient(url, key);
}
