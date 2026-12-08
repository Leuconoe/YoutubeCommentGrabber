# YoutubeCommentGrabber

[![유용하셨다면 커피 한잔](https://img.shields.io/badge/%EC%9C%A0%EC%9A%A9%ED%95%98%EC%85%A8%EB%8B%A4%EB%A9%B4%20%EC%BB%A4%ED%94%BC%20%ED%95%9C%EC%9E%94-FFDD00?logo=buymeacoffee&logoColor=black)](https://marpple.shop/kr/gamza_chicken/membership/support)

유튜브 영상 댓글을 수집해 이벤트 참여 여부를 판정하고 XLSX(엑셀)로 저장하는 정적 웹 페이지입니다. 서버 없이 브라우저에서 동작합니다.

- **키워드**: 쉼표 구분, 하나라도 포함되면 O
- **퀴즈**: 한 줄에 한 문제, 같은 줄의 쉼표는 허용 정답 (예: `체리 스위치, 2번`). 모든 줄을 맞혀야 O
- 띄어쓰기·대소문자 무시 (`체리스위치` = `체리 스위치`)
- **구독 여부**: `구독` / `미구독` / `비공개` (구독 목록을 비공개로 둔 사람은 확인 불가, 유튜브 정책)

## 사용법

1. **https://leuconoe.github.io/YoutubeCommentGrabber/** 에 접속합니다. (또는 `index.html`을 내려받아 브라우저로 열기)
2. API 키, 영상 링크, 키워드/퀴즈 정답을 입력하고 **수집 시작**.
3. 결과 표 위의 검색(유저명·코멘트)과 키워드/퀴즈/구독 선택으로 화면에서 걸러 볼 수 있습니다.
4. **XLSX 다운로드** (필터와 상관없이 전체). 첫 행에 필터가 걸려 있고 틀 고정되어 있습니다.

열: `index, 작성일, 유저명, 코멘트` + 입력한 항목만 `키워드 / 퀴즈 / 구독`

- 대댓글은 수집하지 않습니다 (최상위 댓글만).
- API 키는 입력하면 브라우저(localStorage)에 자동 저장되고 Google API로만 전송됩니다. 쿠키와 달리 서버(GitHub Pages)로 전송되지 않습니다. 공용 PC에서는 **저장된 키 지우기**를 누르세요.

## API 키 발급 방법 (무료, 5분)

1. [Google Cloud Console](https://console.cloud.google.com/)에 구글 계정으로 로그인합니다.
2. 상단의 프로젝트 선택 메뉴 → **새 프로젝트** → 이름 입력(예: `comment-grabber`) → **만들기**.
3. 만든 프로젝트가 선택된 상태에서 [YouTube Data API v3 라이브러리 페이지](https://console.cloud.google.com/apis/library/youtube.googleapis.com)로 이동해 **사용**을 누릅니다.
4. [사용자 인증 정보](https://console.cloud.google.com/apis/credentials) → **사용자 인증 정보 만들기** → **API 키**. 생성된 키를 복사해 페이지에 붙여 넣습니다.
5. (권장) 생성된 키의 **수정** → **API 제한사항**에서 **키 제한** → `YouTube Data API v3`만 선택 → 저장.
   키가 유출돼도 다른 Google API에는 쓰일 수 없게 됩니다.

6. (선택) GitHub Pages 주소에서만 쓸 거라면 **애플리케이션 제한사항** → **웹사이트** → `https://leuconoe.github.io/*` 추가.
   단, 이 제한을 걸면 `index.html`을 파일로 직접 열었을 때는 리퍼러가 없어 요청이 거부됩니다.

### 할당량

결제 등록 없이 하루 **10,000 units**가 무료로 제공됩니다 (태평양 시간 자정에 초기화).

| 작업 | 비용 |
|---|---|
| 댓글 100개 수집 | 1 unit |
| 구독 확인 (작성자 1명) | 1 unit |
| 영상 정보 조회 | 1 unit |

예: 댓글 3,000개 / 작성자 2,500명 → 약 2,530 units.

페이지의 API 키 칸 아래에 **오늘 사용량과 추정 잔여량**이 표시됩니다. 유튜브 API가 잔여 할당량을 알려 주지 않아 이 브라우저에서 호출한 횟수를 직접 센 값입니다 (키별 집계, 같은 키를 다른 곳에서 쓴 양은 반영 안 됨). 정확한 값은 [Cloud Console 할당량 페이지](https://console.cloud.google.com/apis/api/youtube.googleapis.com/quotas)에서 확인하세요.

## 개발

판정·XLSX 로직은 (외부 라이브러리 없음) `core.js`에 있고, 자체검사는 `node core.js`로 실행합니다.
