// 이 앱의 DB(homedant-hd-ops) — 공개 키 + 서버 토큰으로 정해진 함수만 부른다(서비스 역할 키 없음). 서버 전용.
import "server-only";
import { createClient } from "@supabase/supabase-js";

function env() {
  const url = process.env.HD_SUPABASE_URL, key = process.env.HD_SUPABASE_KEY, token = process.env.HD_APP_TOKEN;
  if (!url || !key || !token) throw new Error("HD_SUPABASE_URL / HD_SUPABASE_KEY / HD_APP_TOKEN 환경변수가 없습니다");
  return { url, key, token };
}

export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { url, key, token } = env();
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.rpc(fn, { p_token: token, ...args });
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}
