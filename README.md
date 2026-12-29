# 놀러 가는 날 동선

저장한 장소들을 바탕으로, 하루에 방문할 카테고리와 순서를 정하면 카테고리마다 한 곳이 들어간 전체 동선과 구간별 교통편을 한 화면에서 보여 주는 웹 앱이에요. 대학생 장이서가 놀러 갈 때 직접 저장한 장소(상호명·주소)를 바탕으로 사용해요.

## 무엇을 하는 앱인가요

- 입력은 두 단계예요. ① 장소 등록: 네 가지 카테고리(식당·카페·요리주점·놀거리) 중 하나를 고르고, 그 카테고리에 이미 저장된 장소를 확인한 뒤 네이버 지도 공유 링크를 붙여 저장해요. ② 동선 요청: 방문 날짜, 출발 위치(기본은 집), 포함할 카테고리와 순서를 정해요.
- 출력은 선택한 카테고리마다 한 곳이 들어간 동선 한 건과, 구간마다 기본 이동 수단 하나와 표준 소요 시간이 붙은 교통편이에요.
- 기준은 집에서 첫 장소까지 1시간 이내, 이어지는 장소 사이 1km 이내예요. 저장 목록에 있는 장소만 쓰고, 실시간 교통·새 장소 검색·추천·예약 확인·자동 분류는 쓰지 않아요. 여러 수단을 조합하는 최적화도 하지 않아요. 전체 여행 시간은 합산하지 않아요.
- 성공 기준의 현재 값은 `topic.html`에서 아직 확인되지 않은 상태예요.

## 누가 쓰나요

대학생 장은서예요. 놀러 갈 때 저장한 장소들을 바탕으로 전체 동선을 짜는 사람이에요.

## 폴더 구성

```text
.
├── .gitignore
├── README.md
├── app/
│   └── index.html          # 동선 앱(장소 등록·동선 요청·결과 화면)
├── helper/
│   ├── start.bat           # Windows 도우미 실행(더블클릭)
│   ├── server.ps1          # localhost:8750 도우미 서버
│   └── .gitignore          # config.json 제외
├── naver-check/
│   ├── run.bat             # 링크 추출 확인 실행
│   ├── check.ps1           # 링크 추출 확인 코드
│   └── .gitignore          # result.json 제외
├── sample/
│   └── input-1.txt         # 입력 예시(네이버 저장 목록 링크)
├── work/
│   ├── tasks.md            # 작업 계획·기준표
│   ├── step1-plan.md       # 1단계 계획
│   ├── step3-eval.md       # 3단계 채점 결과
│   ├── index-step1-backup.html
│   ├── index-step2-backup.html
│   ├── dashboard-backup.html
│   └── unused-config-template.json  # 도우미 설정 템플릿
├── agents/
│   ├── plan-agent.md
│   ├── dev-agent.md
│   ├── review-agent.md
│   ├── eval-agent.md
│   └── doc-agent.md
├── agents-plan.md          # 에이전트 계획표
├── agents-memo.txt         # 사용자 메모
├── topic.html              # 과제 주제·요구사항
├── draft.md                # 문서 초안
├── dev_task.md             # 개발 과제(8단계)
├── index.html              # 현황판
├── logic.js                # 동선 계산 로직(앱 안에 같은 로직이 들어 있어요)
└── README.md               # 이 소개 글
```

`naver-check/result.json`은 링크 추출 결과를 저장하는 자동 생성 파일이라 이 저장소에는 올라가지 않아요.

## 실행 방법

1. `app/index.html`을 브라우저로 직접 열어요. 앱 자체는 빌드나 서버 없이 열리는 단일 HTML 파일이에요.
2. 네이버 지도 공유 링크로 저장 장소를 불러오거나 이동 시간을 조회하려면 Windows에서 `helper/start.bat`을 더블클릭해요. `helper/server.ps1`이 `http://localhost:8750`에서 로컬 도우미를 시작하고 앱을 자동으로 열어요.
3. 도우미는 내 사용자 폴더의 `route-config.json`을 사용해요. 파일이 없으면 새로 만들고 메모장으로 열어요. 여기에 ODsay 키와 집 위치(`homeLink` 또는 `homeLat`·`homeLng`)를 넣어야 이동 시간을 조회할 수 있어요. 값이 없으면 앱에서 안내가 나와요.
   - 동선 결과의 "추천 이유 보기"(Solar AI 설명)를 쓰려면 같은 파일의 `solarKey`에 Upstage Solar API 키를 넣어요. 모델은 기본 `solar-mini-4-5`이고, 바꾸려면 `solarModel`에 모델 이름을 넣어요. 키는 도우미(서버)만 쓰고 화면에는 나오지 않아요. 키가 없으면 버튼을 눌렀을 때 안내가 나와요. 설명에는 화면에 표시된 동선(장소·순서·구간 수단·시간·기준 통과 여부)만 보내요.
4. 도우미를 끄려면 그 창을 닫아요.
5. 링크 추출 확인은 `naver-check/run.bat`으로 따로 실행할 수 있어요. 앱 실행과는 별개예요.

## 현재 상태

- 성공 기준 측정값: 아직 (`topic.html`)
- 로드맵 Day 4~6: 예정 (`index.html`)
- GitHub Pages 공개 주소: 아직 (켜지 않았어요)
