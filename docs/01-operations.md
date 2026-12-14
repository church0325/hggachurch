# 01. 운영 문서 — 개설, 배포, 되돌리기, 백업, 삭제 (Firebase 기준)

작성일: 2026-12-14. 표시가 **(미시험)** 인 절차는 명령의 형식만 확인했고 실서비스에서 끝까지 실행해 보지 않았다. 에뮬레이터에서는 시드·복원·PIN 초기화·업로드·Range 응답·백업 API를 확인했다.

## 0. 전제
- 작업 컴퓨터: Node 22 이상(시험: 26.7.0), pnpm 12, git, **Java 21 이상**(Firebase 에뮬레이터), Firebase CLI(`pnpm exec firebase …`, devDependency에 있음).
- Firebase 프로젝트 id: `hggachurch`(`.firebaserc`). 결제(Blaze)와 예산 알림은 소유자가 Google 계정에서 직접 설정한다.
- 명령은 모두 `app/` 폴더에서 실행한다.

## 1. 처음 개설 (실서비스) **(미시험)**
1. Firebase 콘솔에서 프로젝트 `hggachurch` 확인 → Firestore를 **서울(`asia-northeast3`)** 네이티브 모드로 만들기(위치는 만든 뒤 바꿀 수 없다) → Storage 시작(같은 위치) → 요금제 Blaze + 예산 알림.
2. `pnpm exec firebase login` 후 규칙·색인 배포: `pnpm exec firebase deploy --only firestore,storage`
   - **색인 배포를 빼먹으면** 운영에서 글 목록 등이 "The query requires an index" 오류를 낸다(에뮬레이터는 검사하지 않는다).
3. 세션 만료 문서 자동 삭제: `firestore.indexes.json`의 TTL 설정(`sessions.expireAt`)이 위 배포에 포함된다. 콘솔 Firestore → TTL에서 상태 확인.
4. 비밀값을 **한 번만** 만든다: `node scripts/secrets.mjs print`로 값을 만들어 `PIN_PEPPER`, `SESSION_SECRET`(푸시를 쓰면 `VAPID_PRIVATE_KEY`도)를 Secret Manager에 등록한다: `pnpm exec firebase apphosting:secrets:set PIN_PEPPER`. 푸시 공개키는 `apphosting.yaml`의 `VAPID_PUBLIC_KEY` 주석을 풀어 넣는다. **이미 있는 비밀값은 다시 만들지 않는다**(§5).
5. App Hosting 백엔드 만들기: `pnpm exec firebase apphosting:backends:create --project hggachurch` — GitHub 저장소 연결, 루트 디렉터리 `app`, 리전은 서울이 목록에 없으면 대만(`asia-east1`). 이후 `main`에 푸시하면 자동 빌드·롤아웃.
6. 시작 내용 넣기(서비스 계정 권한이 있는 로컬에서): `gcloud auth application-default login` 후 `FIRESTORE_EMULATOR_HOST=`·`STORAGE_EMULATOR_HOST=`가 비어 있는 상태에서 `FIREBASE_PROJECT=hggachurch pnpm seed`. (`.env.local`의 에뮬레이터 설정이 있으면 에뮬레이터로 간다 — 실행 첫 줄의 "대상"을 꼭 확인한다.)
7. 배포된 주소에서 `/api/health`가 `firestore: ok`, `storage: ok`인지 확인 → 관리자 로그인(초기 PIN `000000`, 바로 변경).

배포 직후 PIN을 바꾸기 전에는 누구나 `000000`으로 들어올 수 있다. 바로 바꾼다.

## 2. 로컬 개발
```
pnpm install
pnpm emulators        # 터미널 1: Firestore(8080)·Storage(9199)·UI(4000). Java 21+ 필요
pnpm seed             # 터미널 2: 시작 내용(처음 한 번, 에뮬레이터를 끄면 사라진다)
pnpm dev              # predev 가 .env.local(에뮬레이터 주소·로컬 비밀값)을 만든다
```
- 에뮬레이터 없이 화면만 보려면 `STORE=memory pnpm dev`(저장소가 메모리라 재시작하면 사라지고, `pnpm seed`는 쓸 수 없다).
- 시험: `pnpm test`(메모리 구현), `pnpm test:emu`(에뮬레이터까지 포함).

## 3. 업데이트와 되돌리기
- 업데이트: `main`에 푸시 → App Hosting이 빌드·롤아웃. 규칙·색인이 바뀌었으면 `pnpm exec firebase deploy --only firestore,storage`를 먼저. **(미시험)**
- 코드 되돌리기: Firebase 콘솔 App Hosting → 이전 롤아웃으로 롤백, 또는 `git revert` 후 푸시. **(미시험)**
- 데이터 되돌리기: Firestore 특정 시점 복구(PITR)·예약 백업은 콘솔/gcloud에서 켜야 한다(**기본 꺼짐**). 켜 두지 않았다면 §6의 백업 파일이 유일한 복구 수단이다. 켜기: `gcloud firestore databases update --enable-pitr`. **(미시험)**

## 4. 비용·한도 점검
- 무료 한도(Firestore 표준): 읽기 일 5만, 쓰기 일 2만. 설정·목록은 인스턴스 메모리에 30초 캐시하고 연도 탭은 집계 문서 하나만 읽도록 했지만, **실제 사용량은 배포 후 콘솔에서 확인**한다.
- 예산 알림(결제 → 예산 및 알림)을 반드시 건다. `maxInstances: 2`로 비용 상한을 둔다(`apphosting.yaml`).

## 5. 비밀값 교체 **(미시험)**
`firebase apphosting:secrets:set <이름>`으로 새 값을 넣고 다시 롤아웃한다.

| 이름 | 바꾸면 |
|---|---|
| `SESSION_SECRET` | 지금 코드는 세션에 쓰지 않는다(상태 확인에서 등록 여부만 본다). 바꿔도 영향 없음 |
| `PIN_PEPPER` | **관리자가 모두 로그아웃되고, 기존 PIN으로 로그인할 수 없다.** 아래 PIN 초기화가 필요 |
| `VAPID_PUBLIC_KEY`·`VAPID_PRIVATE_KEY` | **모든 알림 구독이 무효.** 교인이 다시 신청해야 한다 |

### PIN을 잊었을 때 (초기화, 에뮬레이터에서 확인함)
```
pnpm reset-pin
```
PIN이 `000000`이 되고 로그인해 있던 기기가 모두 로그아웃된다(분실한 기기 포함). 실행 첫 줄에 대상(에뮬레이터/실서비스)이 표시된다. **즉시 로그인해 바꾼다.**

## 6. 백업과 복원
설계: `02-backup-design.md`.

### 6.1 받기 (교회 관리자, 컴퓨터 권장)
관리자 홈 → **백업 내려받기** → "기본 자료"와 연도별 "사진"을 누른다. 연도 사진은 "마지막 변경" 날짜가 **가진 파일 이름의 날짜보다 이전**일 때만 건너뛴다(같은 날이면 다시 받는다).
- **`.zip` 그대로 보관한다.** 맥 Safari의 "안전한 파일 열기"는 압축을 풀어 버리며, 다시 압축한 파일은 복원에 쓸 수 없다. 그 설정을 끄거나 Chrome에서 받는다.
- 파일에는 교인의 이름·사진이 있을 수 있다. 저장소에 넣지 않는다.
- 담지 않는 것: 관리자 PIN, 로그인 기록, 알림 구독, 저장 전 초안, 이전 버전.

### 6.2 복원 (개발자) **(실서비스 미시험, 에뮬레이터에서 확인)**
```
pnpm restore ~/backup/backup-<id>-base-날짜.zip ~/backup/backup-<id>-photos-*.zip
```
- 사이트에 내용이 있으면 거절한다. 바꾸려면 `--replace`(먼저 관리자 화면에서 현재 내용을 받아 둔다).
- "받은 파일에 없는 사진"이 나오면 연도 파일이 빠진 것이다.
- 사진을 하나씩 올려 수백 장이면 수십 분 걸린다. 업로드는 각각 3번까지 시도하고, 멈추면 다시 실행한다.
- 알림 구독은 교인이 다시 신청해야 하고, 새로 만든 프로젝트의 관리자 PIN은 `000000`이다.

## 7. 삭제 (되돌릴 수 없음) **(미시험)**
먼저 백업한다. 콘솔에서 App Hosting 백엔드 삭제 → Firestore 데이터베이스 삭제 → Storage 버킷 비우기·삭제 → Secret Manager 비밀 삭제 → (프로젝트를 닫을 때) 프로젝트 종료.
