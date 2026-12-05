# HOMEDANT 홈디포 출고 현황

홈디포 미국 온라인(HD.com 드롭십) 출고 현황을 휴대폰에서 보는 개인용 앱. VOC 플랫폼에서 분리(2026-12-05).

- 로그인: 회사 계정(사내 Supabase Auth). 볼 수 있는 사람은 `HD_VIEWERS`(기본 조승균)뿐.
- 데이터: 별도 Supabase 프로젝트 `homedant-hd-ops`. 매시간 작업(회사 PC)이 PO 트래커를 `hd_ops_sync.py`로 SQL로 만들어 올린다.
- 앱 서버는 서비스 역할 키를 쓰지 않는다. 공개 키 + `HD_APP_TOKEN`으로 정해진 DB 함수(`hd_*`)만 부른다.
- 고객 이름·주소·전화는 DB에 없다(주 state 까지만). 고객 문자는 법인폰 Google 메시지 웹에서만, 앱엔 상태만.

환경변수: `NEXT_PUBLIC_AUTH_SUPABASE_URL`, `NEXT_PUBLIC_AUTH_SUPABASE_KEY`, `NEXT_PUBLIC_ACCOUNT_CENTER_URL`, `HD_SUPABASE_URL`, `HD_SUPABASE_KEY`, `HD_APP_TOKEN`, `HD_VIEWERS`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`.
