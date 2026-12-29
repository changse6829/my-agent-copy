# Vercel 배포 가이드

## 구성

- `app/index.html`: 정적 앱. Vercel이 `/`와 `/index.html`에 이 파일을 보여 줘요.
- `api/*.js`: `/api/import`, `/api/place`, `/api/hours`, `/api/time`, `/api/explain`, `/api/home`, `/api/mapconfig` 서버 함수예요.
- `lib/`: 네이버·ODsay·Solar·사용량 계산을 공용 모듈로 옮긴 코드예요.
- `helper/server.ps1`: 로컬 전용 도우미예요. Vercel 배포와 함께 계속 쓸 수 있어요.

Vercel은 정적 파일과 서버 함수를 함께 배포해요. `vercel.json`이 루트 앱을 `/`에 연결하고, `/api/*`는 함수로 보내요.

## 배포

1. GitHub 저장소를 Vercel에 연결해요. Framework는 `Other`, Root Directory는 저장소 루트, Build Command는 비워 두고 Output Directory도 비워 둬요.
2. Vercel → Settings → Environment Variables에 아래 값을 Production/Preview/Development 모두에 넣어요.
3. Deploy를 눌러요. 배포 후 `https://<프로젝트>.vercel.app/`를 열어요.
4. 네이버 지도 Client ID를 쓰는 경우 Naver Cloud Platform의 콘솔에서 허용된 웹 도메인에 Vercel 주소와 커스텀 도메인을 추가해요. 로컬 helper를 계속 쓰려면 `http://localhost:8750`도 추가해요.

## 환경변수

| 이름 | 필수 | 설명 |
| --- | --- | --- |
| `ODAY_API_KEY` | 예 | ODsay API 키예요. |
| `HOME_LINK` 또는 `HOME_LAT`·`HOME_LNG` | 예 | 집 위치예요. 링크는 네이버 저장 목록 링크이고, 첫 번째 장소를 집으로 써요. 좌표만 쓸 때는 `HOME_LAT`·`HOME_LNG`를 넣어요. |
| `NAVER_MAP_CLIENT_ID` | 지도용 | 네이버 지도 Client ID예요. 비밀 키는 아니지만 도메인 제한이 있어요. |
| `SOLAR_API_KEY` | 설명 기능용 | Upstage Solar API 키예요. |
| `SOLAR_MODEL` | 선택 | 기본은 `solar-mini-4-5`예요. |
| `UPSTASH_REDIS_REST_URL`·`UPSTASH_REDIS_REST_TOKEN` | 제한 기능용 | ODsay 하루 30회를 전역으로 세는 저장소예요. 또는 Vercel KV의 `KV_REST_API_URL`·`KV_REST_API_TOKEN`을 넣어요. |
| `ODAY_DAILY_LIMIT` | 선택 | 기본 30이에요. |
| `ODAY_STOP_AT` | 선택 | 기본 28이에요. 이 횟수에서 멈춰요. |

`Upstash Redis` 또는 `Vercel KV`를 만들지 않으면 `/api/time`과 `/api/home`이 저장소 미설정 오류를 낼 수 있어요. ODsay 시간과 사용량 표시는 이 저장소가 필요해요.

## 확인

1. `/`를 열고 내장 예시 장소로 기본 동선을 만들어요. 링크 없이 계산되는 부분이 동작하는지 봐요.
2. 네이버 지도 공유 링크를 붙여 장소를 추가해요. `helper` 없이 `/api/import`가 동작해야 해요.
3. 장소의 영업 요일이 반영되는지, 날짜를 바꿔 휴무 제외가 되는지 확인해요.
4. 동선을 만들고 결과 아래 "추천 이유 보기"를 눌러 Solar 설명이 나오는지 확인해요.
5. "ODsay 오늘 조회 n/30" 표시가 올라가는지 확인해요.

## 주의

- 네이버 페이지 읽기는 비공식 경로예요. 화면이 바뀌면 장소 추가·영업 요일이 실패할 수 있어요.
- ODsay 30회/일과 Solar 사용량은 API 키 기준으로 함께 소모돼요. 공개 배포에서는 사용량 제한이 곧 비용·쿼터 제한이므로, 필요하면 로그인이나 요청 제한을 추가해요.
- Vercel 함수 실행 시간은 최대 30초로 설정했어요. 네이버·ODsay 응답이 느리면 호출이 잘릴 수 있어요.
- 로컬 `helper/start.bat`는 그대로 두고, 공개 주소에서는 이 배포를 쓰면 돼요. 키 값은 절대 저장소에 커밋하지 마세요.