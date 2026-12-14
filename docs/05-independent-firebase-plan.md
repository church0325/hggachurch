# 17. 독립 사이트화 + Firebase 전환 구현 계획

작성일: 2026-12-14 · 상태: **단계 A 진행 중(§11 참고)** · 기준 코드: 커밋 `88973f5`, Next.js 16.4.6

> 이 문서는 코드를 읽고 확인한 사실과, 아직 확인하지 못한 가정을 구분해서 적는다. 확인하지 못한 것은 §9에 모았고, 구현 전에 §8의 스파이크로 먼저 확인한다.
> 현재 구조는 `16-architecture.md`, 운영 절차는 `12-operations.md`, 백업 설계는 `13-backup-design.md`를 본다. 이 계획이 끝나면 세 문서도 고쳐야 한다(§7.5).

## 0. 한눈에 보기

| 구분 | 현재 | 목표 |
|---|---|---|
| 프로젝트 성격 | 여러 교회가 공유하는 **템플릿**에서 `sync-template.mjs`로 가져온 단일 교회 사본 | 이 교회만의 **독립 저장소**. 업스트림·운영자 개념 없음 |
| 실행·배포 | Cloudflare Workers(`@opennextjs/cloudflare`, wrangler) | **Firebase**(App Hosting 또는 Cloud Run) |
| DB | Cloudflare D1(SQLite) + Drizzle | Firestore *(권장, §3.2에서 결정)* |
| 사진·영상·문서 | R2 버킷(`MEDIA`) | Cloud Storage |
| 비밀값 | `wrangler secret` | Cloud Secret Manager(`apphosting.yaml`로 연결) |
| 로컬 개발 | miniflare가 D1·R2를 흉내 | Firebase Emulator Suite |

**진행 순서(요청하신 우선순위 그대로)**
1. **단계 A — 독립 사이트로 재구성.** Cloudflare 위에서 그대로 돌아가는 상태를 유지하면서 템플릿 흔적을 걷어낸다. 위험이 낮고, 단계 B에서 어차피 버릴 코드를 미리 줄여 준다.
2. **단계 B — Firebase 전환.** 먼저 스파이크로 가정을 확인하고, 데이터 접근을 한 계층으로 모은 뒤 Firestore·Storage로 바꾸고, 마지막에 Cloudflare 코드를 지운다.

**결정이 필요한 것(§10)**: 호스팅 방식, DB 종류, 폴더 구조 평탄화, 서식 게시판 기능 삭제 여부, Firebase 프로젝트 id·과금(Blaze).

---

## 1. 현재 상태 분석

### 1.1 "템플릿" 구조에 묶인 곳 (단계 A의 대상)

| 항목 | 위치 | 하는 일 | 독립 프로젝트에서는 |
|---|---|---|---|
| 업스트림 동기화 | `sync-template.mjs`, `UPSTREAM.json`(약 16KB) | 템플릿 저장소 파일을 가져오고 `seeds/church/`는 건드리지 않음 | **삭제** |
| 교회 설정 복사 | `app/scripts/use-church.mjs` | `seeds/<교회>/church.config.json`을 검증해 `app/src/church.config.json`(git 밖 생성 파일)으로 복사. 설정이 없으면 `seeds/_example`(샘플교회)을 적용. wrangler.jsonc·`.dev.vars`·VAPID 키도 함께 생성 | 설정을 **저장소에 커밋된 파일 하나**로 두고 복사 단계 제거. 검증 로직은 시험으로 옮김 |
| 템플릿 릴리스 검사 | `app/scripts/lib/guard.mjs` | 템플릿이 서브모듈이고 태그에 있는지 검사 | **삭제**(서브모듈 구조가 없음) |
| 예시·골격 시드 | `seeds/_example`(568K), `_example2`, `_skeleton` | 샘플교회 데이터 | **삭제**. 실제 시드만 남김 |
| 중립성 시험 | `test/neutral.test.ts` | 코드에 특정 교회 이름이 없는지, 예시 두 교회 설정이 다른지 검사 | **삭제**(독립 사이트는 교회 이름이 있어야 함) |
| 다교회 식별자 | `church.id` → `church-<id>`, `church-<id>-db` 등 이름 규칙 | 교회별 Worker·D1·R2 이름 | Firebase 프로젝트 id로 대체. `church.id`는 설정에서 제거 가능 |
| 운영자 도구 | (이미 제외됨) `app/ops/`, `new-church` 등 | 여러 교회 관리 | 해당 없음 |
| 선택 기능 스위치 | `church.features`, `boards`(최대 5개), `BOARD_IDS` 이중 관리(`src/church.ts` ↔ `use-church.mjs`) | 교회마다 기능을 켜고 끔 | 단일 교회이므로 **단순화 가능**(선택). 당장은 유지 |
| 노회 서식 게시판 | `app/forms`, `app/admin/forms/*`, `src/content/forms.ts`, `src/lib/forms*.ts`, `scripts/import-forms.mjs`, `post_files` 표 | 이 프로젝트에서는 `presbytery: false`로 **항상 꺼져 있음**(`src/db/site.ts`) | **삭제 권장**(§10 결정 4). Firestore 이전 범위가 줄어든다 |
| 템플릿 문서 | `docs/12`, `13`, `16`, `app/AGENTS.md` | 템플릿 기준 서술(서브모듈·`new-church` 등) | 독립 프로젝트 기준으로 다시 씀 |

### 1.2 Cloudflare에 묶인 곳 (단계 B의 대상)

**좋은 소식: 결합이 얇다.** Cloudflare 바인딩은 `src/db/client.ts`의 `getEnv()`/`getDb()` 두 함수로만 들어온다. `getCloudflareContext`를 직접 부르는 곳은 이 파일과 `app/forms/page.tsx` 둘뿐이다.

| 종류 | 위치 | 비고 |
|---|---|---|
| 어댑터·빌드 | `package.json`의 `@opennextjs/cloudflare`·`wrangler`, `open-next.config.ts`, `wrangler.template.jsonc`, `next.config.ts`의 `initOpenNextCloudflareForDev()` | 전부 제거. `cf:build`·`cf:deploy` 스크립트도 제거 |
| 캐시 | `open-next.config.ts`(R2 증분 캐시 + D1 태그 캐시) | Firebase에서는 불필요. 대부분 페이지가 `force-dynamic`이다 |
| DB 접근 | `getDb()` 사용 파일 **20개**, `drizzle-orm` import 파일 14개 | 아래 §1.3 |
| 저장소(R2) 접근 | `app/media/[...key]`, `app/files/[id]`, `app/icons/[file]`, `app/api/admin/upload`, `upload-file`, `backup-file`, `backup`, `health`, `src/content/{actions,posts,forms,sweep}.ts`, `src/lib/icons.ts` | `MEDIA.get/head/put/delete`와 범위 요청(`range`)을 씀 |
| 비밀값 | `getEnv()`의 `SESSION_SECRET`, `PIN_PEPPER`, `VAPID_*` (`src/cloudflare-env.d.ts`, `session.ts`, `admin/push`, `site-footer.tsx`) | 환경변수/Secret Manager로 |
| 운영 스크립트 | `scripts/{provision,deploy,teardown,restore,seed,import-forms}.mjs`, `scripts/lib/{cf,restore}.mjs` | 전부 Cloudflare API·wrangler 전제. Firebase용으로 새로 씀 |
| 시험 | `test/cf.test.ts`, `provision.test.ts`, `guard.test.ts`, 그리고 SQLite 메모리 DB를 쓰는 `backup`, `forms`, `icons`, `restore` 시험(`helpers-db.ts`) | 삭제 또는 재작성 |
| 마이그레이션 | `migrations/0000~0002`(Drizzle, SQLite SQL) | Firestore에서는 쓰지 않음 |

### 1.3 DB 사용 방식 — 전환 난이도의 핵심

코드를 읽고 확인한 사실:
- **표 14개**(`16-architecture.md`는 12개로 적었으나 `post_files` 등이 이후 추가됨): `users`, `sessions`, `audit_log`, `push_subscriptions`, `push_log`, `site_settings`, `blocks`, `list_items`, `content_drafts`, `revisions`, `posts`, `media`, `post_media`, `post_files`(스키마 기준).
- **관계형 기능을 실제로 쓴다.** `posts ⟕ media` 조인(대표 사진), `post_media ⨝ media` 조인(글의 사진들), 서브쿼리 `count(*)`(사진 수), `substr(date,1,4)`로 `GROUP BY`(연도 탭), `LIKE`(연도 필터·말씀나눔 예배 구분), `limit/offset` 쪽 나누기, `db.batch()`(여러 문장을 한 번에 — 글 저장·초안 저장).
- **`Db` 타입이 드리즐 SQLite에 고정**돼 있다(`src/content/store.ts`의 `BaseSQLiteDatabase`). 시험은 Node 내장 `node:sqlite` 메모리 DB에 마이그레이션 SQL을 적용해 같은 코드를 돌린다.
- 백업(`src/lib/backup.ts`)은 **원시 SQL 문자열**(`SELECT … UNION …`)을 직접 실행한다.

→ Firestore로 가면 `src/db/*`, `src/content/{store,posts,forms,sweep,actions}.ts`, `src/lib/{auth/*,push-store,backup}.ts`, `app/admin/*`·`app/api/*`의 쿼리가 모두 바뀐다. **이것이 전체 작업의 가장 큰 덩어리다.**

---

## 2. 목표 구조

```
저장소 루트(독립 프로젝트)
├── app/ (또는 루트로 평탄화 — §3.6)   Next.js 16 앱
│   ├── src/church.config.json          커밋되는 단일 설정(생성 파일 아님)
│   └── src/server/                     ← 새 "포트" 계층(아래)
│        ├── db/       SiteRepo · ContentRepo · PostRepo · AuthRepo · PushRepo
│        └── storage/  MediaStore (put/get/head/delete/list, range 읽기)
├── firebase.json / .firebaserc / apphosting.yaml / firestore.rules / firestore.indexes.json / storage.rules
├── seeds/church/                        초기 데이터(JSON) — 이 교회 전용
├── scripts/                             seed, restore, reset-pin (Admin SDK 기반)
└── docs/
```

- 앱 코드는 `getDb()`/`getEnv()` 대신 **저장소 인터페이스**(`PostRepo` 등)와 `MediaStore`를 부른다. 구현체는 Firestore·Cloud Storage 하나뿐이지만, 인터페이스가 있으면 **로컬·시험용 메모리 구현**을 둘 수 있어 시험이 빨라지고 이후 교체도 쉽다.
- 서버 쪽 접근은 **Admin SDK 계열 서버 라이브러리만** 쓴다(`@google-cloud/firestore`, `@google-cloud/storage`, 또는 `firebase-admin`). 브라우저에서 Firestore·Storage를 직접 부르지 않으므로 보안 규칙은 "전부 거부"로 둔다(서버 계정만 접근).
- **관리자 인증은 지금의 PIN 방식을 유지**한다(Firebase Auth로 바꾸지 않음). 바꿀 이유가 없고, 바꾸면 범위만 커진다.

---

## 3. 핵심 설계 결정

### 3.1 호스팅 — App Hosting vs Cloud Run + Firebase Hosting

| | A. Firebase App Hosting | B. Cloud Run(서울) + Firebase Hosting 리라이트 |
|---|---|---|
| 방식 | GitHub 연결 → 자동 빌드·롤아웃. Next.js를 직접 지원 | Dockerfile로 직접 배포. Hosting이 앞단 CDN |
| 리전 | 문서상 us-central1, us-east4/5, **asia-east1(대만)**, **asia-southeast1(싱가포르)**, europe-west4. **서울(asia-northeast3) 없음** | Cloud Run은 서울 가능 |
| Next.js 16.4 지원 | **미확인.** 공식 지원 일정표에 15.2.x까지만 보임(§9). 2026-03 블로그는 Next.js 16.2의 안정 Deployment Adapter API를 App Hosting이 이어 갈 기반으로 소개 | 직접 컨테이너를 만들므로 버전 제약 없음 |
| 운영 부담 | 낮음(빌드·롤아웃 자동) | 중간(이미지 빌드·배포 파이프라인을 직접) |
| 비밀값 | `apphosting.yaml` → Secret Manager | Cloud Run 환경변수/Secret Manager |

**권장: 스파이크(§8)로 둘 다 짧게 시험한 뒤 결정.** 기본값은 A이고, 16.4가 막히거나 지연이 문제가 되면 B로 간다. 어느 쪽이든 앱 코드는 같다(둘 다 Node 서버).
참고: 사용자가 한국이라면 서울 리전이 가장 가깝지만, 이 사이트는 대부분 동적(`force-dynamic`)이라 **지연이 대만·싱가포르와 서울의 차이만큼 생길 수 있다**. 체감은 스파이크에서 측정한다.

### 3.2 DB — Firestore vs Cloud SQL vs 외부 SQLite(libSQL)

| | Firestore *(권장)* | Cloud SQL(PostgreSQL) | libSQL(Turso 등, Firebase 밖) |
|---|---|---|---|
| 코드 변경량 | **큼**(데이터 계층 재작성) | 중간(드리즐 PG로 이식) | **작음**(드리즐 SQLite 방언 거의 그대로) |
| 비용 | 무료 한도 내(아래) | 상시 인스턴스 요금 발생 | 무료 티어 있으나 Firebase와 별개 계정 |
| "Firebase 안에서" | ✅ | △(Cloud SQL은 GCP, Firebase Data Connect로 연결 가능) | ❌ |
| 쿼리 능력 | 조인·`LIKE`·`GROUP BY` 없음 → 비정규화 필요 | 그대로 가능 | 그대로 가능 |

**권장: Firestore.** 이유는 Firebase 안에서 끝나고, 소규모 사이트에서 무료 한도 안에 들어가며, 관리 대상이 늘지 않기 때문이다. 대가는 §4의 데이터 재설계다.
- 무료 한도(Firestore 표준): 저장 1GiB, **읽기 일 50,000건, 쓰기 일 20,000건**, 삭제 일 20,000건. 공식 문서 확인함([Quotas](https://docs.cloud.google.com/firestore/quotas)).
- **읽기 한도가 가장 신경 쓸 곳이다.** 지금 코드는 페이지 하나가 `getSetting()`을 여러 번 부른다(키 하나 = 문서 하나). 방문이 늘면 일 5만 건을 넘을 수 있어 §4.3의 완화책(설정 묶음 문서·인스턴스 메모리 캐시)을 처음부터 넣는다. 한도를 넘으면 차단이 아니라 **과금**(Blaze)이다.
- 다른 선택지 영향: libSQL은 코드 변경이 가장 작지만 "Firebase 배포"라는 목표와 어긋난다. 이 결정은 §10에서 확정한다.

### 3.3 파일 저장 — Cloud Storage

- 객체 키 규칙(`posts/…`, `site/…`, 문서)은 **그대로 유지**한다. DB에 저장된 `/media/<key>` 경로가 바뀌지 않으므로 데이터 이전이 쉽다.
- 사진은 지금처럼 **앱의 `/media/[...key]` 라우트가 읽어서 내보낸다**(Range 응답 포함, 사파리 영상 재생용). 구현만 `MediaStore.get(key, {range})`로 바꾼다.
- 업로드 상한(`MAX_UPLOAD` 3MB, `MAX_VIDEO` 25MB, 문서 10MB)은 서버가 요청 본문을 한 번에 받는 구조다. Cloud Run의 요청 크기 제한(문서로 재확인 필요, 알려진 값 32MiB)보다 작아 **현재 상한은 유지 가능**하다.
- Cloud Storage는 Firebase 프로젝트에서 **Blaze(종량제)** 가 필요해졌다고 알려져 있으나, 이번 조사에서 공식 문구로 확인하지 못했다(§9).

### 3.4 캐시·재검증

- 대부분의 페이지가 `force-dynamic`이라 OpenNext 캐시가 사실상 쓰이지 않는다. `revalidatePath("/", "layout")`(`src/content/actions.ts`)는 남겨 두되, 여러 인스턴스에서 캐시가 어긋날 수 있으므로 **`maxInstances`를 작게(예: 2~3) 두고** 정적 캐시에 의존하는 페이지가 없는지 스파이크에서 확인한다.
- `app/sw.js/route.ts`는 `force-static`이다. 서비스 워커 동작은 배포 후 직접 확인한다.

### 3.5 비밀값·환경

| 이름 | 현재 | Firebase |
|---|---|---|
| `PIN_PEPPER`, `SESSION_SECRET`, `VAPID_PRIVATE_KEY` | `wrangler secret` | Secret Manager 비밀 → `apphosting.yaml`의 `secret:` 참조 |
| `VAPID_PUBLIC_KEY` | 비밀값으로 등록 | 공개값이므로 일반 환경변수 |
| Firestore·Storage 접근 | 바인딩 | **서비스 계정 자동 인증**(ADC). 코드에 키 파일 없음 |
| 로컬 | `.dev.vars` | `.env.local` + 에뮬레이터 환경변수 |

- **주의: SSRF.** `src/lib/forms-source.ts`는 관리자가 입력한 주소를 서버가 가져온다. Workers에는 `global_fetch_strictly_public` 보호가 있었지만 Cloud Run에는 없고, 내부 메타데이터 주소(`169.254.169.254`)가 열려 있다. 서식 기능을 지우면 해소되고(§10 결정 4), 남기면 사설·링크로컬 주소 차단을 추가해야 한다.
- `http_ece`(devDependency)는 웹 푸시 시험용 독립 구현이다. `webpush.ts`는 WebCrypto만 쓰므로 Node 22에서도 동작한다.

### 3.6 폴더 구조

- **권장: `app/` 아래 내용을 저장소 루트로 올린다**(단일 프로젝트에서 한 겹이 더 필요 없고, Firebase 설정 파일과 같은 위치가 된다). 대안은 `app/`을 유지하고 App Hosting의 `rootDirectory`를 지정하는 것이다.
- 위험: 파일 이동은 git 이력 추적과 모든 상대경로에 영향을 준다. **단계 A의 마지막, 다른 변경이 없는 커밋 하나로** 한다(`git mv`).

---

## 4. 데이터 모델 (Firestore)

### 4.1 컬렉션 설계

| SQLite 표 | Firestore | 비고 |
|---|---|---|
| `site_settings` (key→JSON) | `settings/{key}` | 문서 하나 = 키 하나. 읽기 횟수를 줄이기 위한 묶음은 §4.3 |
| `list_items` | `lists/{listKey}/items/{id}` (`sort`, `status`, `published`) | "활성 항목만 sort순" → `where status==active orderBy sort` |
| `blocks` | (이전하지 않음) | 앱 코드에서 읽거나 쓰는 곳이 없고 스키마·백업 목록에만 있다(grep 확인). B3에서 한 번 더 확인하고 **폐기** |
| `content_drafts` | `drafts/{contentKey}` | 키당 1문서. 버전 충돌 검사는 트랜잭션 |
| `revisions` | `revisions/{id}` (`entity`, `entityId`, `createdAt`) | 항목당 최근 20개 유지 |
| `posts` + `media` 대표 사진 + `post_media` | `posts/{id}` 한 문서에 **`images[]`, `cover`, `photoCount`를 포함(비정규화)** | 조인·서브쿼리 제거 |
| `media` (sha256 유일) | `media/{sha256}` — **문서 id를 sha256으로** | 유일 제약 대체 |
| `post_files` | (서식 기능 삭제 시 제거) | |
| `users` | `users/admin-1` | 1명 구조 유지 |
| `sessions` | `sessions/{tokenHash}` + `expiresAt` | Firestore **TTL 정책**으로 만료 문서 자동 삭제 |
| `push_subscriptions` | `pushSubscriptions/{sha256(endpoint)}` | endpoint 유일성을 문서 id로 |
| `push_log`, `audit_log` | `pushLog/{id}`, `auditLog/{id}` | 최신순 조회용 색인 |

### 4.2 현재 쿼리 → Firestore 대응

| 현재 SQL | Firestore 방식 |
|---|---|
| 게시판 목록(`board`, `status=published`, `deleted_at IS NULL`, `date desc`, `limit/offset`) | `deletedAt`을 쓰지 않고 **`status`에 `deleted` 값을 포함**(`published`만 조회) + `board, status, date desc` 복합 색인. 쪽 나누기는 `offset`(읽기 비용은 건너뛴 만큼 든다) 대신 **커서(`startAfter`)** 또는, 글이 수백 건 규모이므로 목록 최대 500건을 읽어 메모리에서 자르는 현재 말씀나눔 검색 방식 |
| `like(date, '2026-%')` 연도 필터 | `date >= '2026-' && date < '2027-'` 범위 조건 |
| `substr(date,1,4)` `GROUP BY` 연도 탭 | 글 쓰기·삭제 때 `boards/{board}` 문서의 `years` 맵(연도별 개수)을 **같은 트랜잭션으로 갱신** |
| 전체 개수 `count(*)` | Firestore `count()` 집계(읽기 비용 낮음) |
| 말씀나눔 `like(body, 예배구분)` (본문 JSON 안의 값) | 쓰기 때 `service` 필드를 **따로 저장** → `where service==…` |
| `db.batch([...])` | `WriteBatch` 또는 트랜잭션(한 번에 500건까지) |
| 원시 SQL 백업(`UNION` 등) | 컬렉션별로 읽어 메모리에서 필터(`backup.ts`를 재작성). 소규모라 가능 |
| `inArray(media.storageKey, …)` | 문서 id 조회 묶음(`getAll`) — 키가 id이므로 쿼리 불필요 |

### 4.3 읽기 비용 완화(처음부터 넣는다)
1. `getSetting` 호출을 요청 단위로 묶는다: 사이트 공통 설정(`site`, `menus`, `subpages:*`)을 한 번에 `getAll`로 읽기. 이미 `cache()`(React)로 요청당 1회가 되어 있는 `getSite()`가 있어 구조가 맞는다.
2. 인스턴스 메모리에 **짧은 TTL(예: 30~60초)** 캐시. 관리자가 저장하면 같은 인스턴스는 즉시 비우고, 다른 인스턴스는 TTL 안에 반영된다. 편집 화면(초안 보기)은 캐시를 건너뛴다.
3. 무료 한도 사용량은 배포 후 Firebase 콘솔에서 확인하고, 예산 알림을 건다(§6).

---

## 5. 작업 계획

크기: **S**(반나절 이하) · **M**(1~2일) · **L**(3일 이상). 시간이 아니라 상대 크기다.

### 단계 A — 독립 사이트로 재구성 (Cloudflare 위에서 계속 동작)

완료 기준: 매 작업 끝에 `pnpm typecheck`와 `pnpm test`가 통과하고 로컬 개발 서버가 같은 화면을 낸다.

| # | 작업 | 크기 | 비고 |
|---|---|---|---|
| A0 | 작업 브랜치 생성, 현재 시험 결과를 기준선으로 기록(`pnpm test`, `pnpm typecheck`) | S | 실패하는 시험이 이미 있으면 먼저 기록 |
| A1 | `sync-template.mjs`, `UPSTREAM.json` 삭제 | S | 이후 업스트림 변경은 가져올 수 없다는 점을 이 문서에 명시 |
| A2 | 설정 일원화: `seeds/church/church.config.json` → `app/src/church.config.json`을 **커밋**하고 `.gitignore`의 생성 파일 항목 제거. `use-church.mjs`의 검증 로직은 시험(`test/config.test.ts`)으로 옮기고 스크립트·`predev`/`prebuild` 훅 제거 | M | `wrangler.jsonc`·`.dev.vars` 생성은 단계 B에서 어차피 사라진다 — A에서는 임시로 유지 |
| A3 | `seeds/_example`, `_example2`, `_skeleton`, `guard.mjs`, `neutral.test.ts`, `guard.test.ts` 삭제. 시드는 `seeds/church`만 남김 | S | `seed.mjs`의 기본 경로를 `seeds/church/seed.json`으로 |
| A4 | 교회 정보 반영: 실제 이름·연락처·테마·설립일을 `church.config.json`에 입력 | S | **사용자가 값을 줄 때**(미루기로 한 작업) |
| A5 | 서식 게시판 기능 제거(결정 4가 "삭제"일 때): `app/forms`, `app/admin/forms/*`, `src/content/forms.ts`, `src/lib/forms*.ts`, `scripts/import-forms.mjs`, `post_files` 표(새 마이그레이션으로 삭제), 관련 시험, 메뉴·설정의 `forms_source` 키, `gov-links`는 **유지**(상단 노회·총회 링크) | M | `app/forms/page.tsx`의 `getCloudflareContext` 사용이 함께 사라짐 |
| A6 | `church.id`·`church.features`·`BOARD_IDS` 이중 관리 정리(선택): 게시판 목록을 한 곳에서만 정의 | S | 다음 단계의 설정 이해를 쉽게 함. 급하지 않음 |
| A7 | 문서 정리: `AGENTS.md`(Next.js 안내는 유지, 템플릿 문구 제거), `docs/12·13·16`의 템플릿·서브모듈·운영자 서술 삭제, README 작성 | M | 12번은 단계 B에서 Firebase 기준으로 다시 씀 |
| A8 | **평탄화**(결정 3이 "예"일 때): `app/*` → 루트, `git mv`만 담은 단독 커밋. 경로 참조(`seeds/…`, `../seeds`, 시험의 `import.meta.url` 상대경로, `.gitignore`)를 같은 커밋에서 고침 | M | 다른 변경과 섞지 않는다 |

### 단계 B — Firebase 전환

| # | 작업 | 크기 | 비고 |
|---|---|---|---|
| B0 | **스파이크(§8)** — 호스팅·리전·Next 16.4 지원·업로드·비용 가정 확인. 결과를 이 문서 §9에 반영하고 결정 1·2 확정 | M | **B1 이후 전부가 이 결과에 달려 있다** |
| B1 | **저장소 계층 분리**(Cloudflare 위에서): `MediaStore`와 `*Repo` 인터페이스를 만들고 지금의 D1·R2 구현을 그 뒤로 옮김. 모든 호출처(`getDb`/`getEnv` 20여 곳)를 인터페이스로 교체 | L | **동작 변화 없이** 구조만 바꾼다 — 시험이 계속 통과해야 안전. 이후 B2·B3가 파일 단위로 독립 |
| B2 | `MediaStore`의 Cloud Storage 구현 + 에뮬레이터 연결. `/media`, `/files`, `/icons`, 업로드·백업 라우트 확인(특히 Range 응답) | M | |
| B3 | Firestore 구현: 설정·목록·초안·이전 버전 → 글·사진·연도 → 세션·로그인 잠금 → 푸시·감사 로그 순서. 색인 정의(`firestore.indexes.json`), 규칙(`firestore.rules` = 전부 거부) | L | 한 묶음이 끝날 때마다 해당 시험을 Firestore 에뮬레이터 기준으로 다시 씀 |
| B4 | 시드·백업·복원·PIN 초기화 스크립트를 Admin SDK로 재작성(`scripts/seed`, `restore`, `reset-pin`). 앱 안 백업(`/admin/backup`)과 ZIP 형식은 **그대로 유지**해 기존 백업과 호환 | M | `collectBackup`의 원시 SQL을 컬렉션 읽기로 교체 |
| B5 | 로컬 개발 환경: `firebase emulators:start`(Firestore·Storage) 스크립트, `pnpm dev`가 에뮬레이터 환경변수를 읽도록 구성, 시드 자동 적용 | S | |
| B6 | 배포 구성: `firebase.json`, `.firebaserc`, `apphosting.yaml`(또는 Dockerfile), Secret Manager 등록, 헬스 체크 라우트(`/api/health`)를 Firestore·Storage 확인으로 교체 | M | 비밀값 생성(`PIN_PEPPER` 등)은 스크립트로 한 번만 만들고 **다시 만들지 않는다**(기존 `deploy.mjs`의 원칙 유지) |
| B7 | **첫 배포·검증**(§7): 스테이징 용도로 같은 프로젝트에 올리고 점검 목록 수행. 데이터는 새로 시작(현재 원격에 배포된 사이트가 없음 — `16-architecture.md` §8) | M | 기존 사이트가 생기기 전이라 **데이터 이전 작업은 없다** |
| B8 | Cloudflare 코드 제거: `@opennextjs/cloudflare`·`wrangler`·`drizzle-orm`·`drizzle-kit` 의존성, `open-next.config.ts`, `wrangler.template.jsonc`, `migrations/`, `cloudflare-env.d.ts`, `cf.mjs`·`provision`·`deploy`·`teardown`·기존 `restore`, 관련 시험 | M | `pnpm install` 후 lock 갱신, 빌드·시험 재확인 |
| B9 | 문서 재작성: `12-operations`(개설·배포·롤백·비밀값·PIN 초기화·백업·삭제를 Firebase 기준으로), `13-backup-design`, `16-architecture`, README | M | |

**의존 관계**: A1~A3 → A5 → A8 → (B0) → B1 → B2·B3(병렬 가능) → B4·B5 → B6 → B7 → B8 → B9. A4는 값이 준비되면 언제든.

---

## 6. 비용·운영 전제

- **Blaze(종량제) 필요.** App Hosting은 Blaze를 요구한다([App Hosting 문서](https://firebase.google.com/docs/app-hosting)). 카드 등록이 필요하고, 무료 한도 안이면 청구액은 거의 없지만 **한도 초과·트래픽 급증에 대비한 예산 알림을 반드시 건다**(예: 월 일정 금액 도달 시 이메일).
- `minInstances: 0`이면 첫 요청에 콜드 스타트가 생긴다. `minInstances: 1`은 상시 비용이 든다 — 스파이크에서 체감을 보고 정한다.
- 리전: Firestore·Storage는 서울(`asia-northeast3`)에 둘 수 있으나 App Hosting이 서울을 지원하지 않으면 **앱과 DB 사이 왕복**이 생긴다. 스파이크에서 측정한다(§8).

---

## 7. 검증 계획

### 7.1 자동
- `pnpm typecheck`, `pnpm test` — 단계 A는 현재 시험 그대로, 단계 B는 Firestore·Storage 에뮬레이터 기반으로 `firebase emulators:exec "pnpm test"`.
- 저장소 계층은 **같은 계약 시험을 메모리 구현과 Firestore 구현에 모두** 돌린다(인터페이스를 지켰는지 확인).
- 기존 시험 중 SQL 비의존 시험(검증·파서·인증 암호·웹 푸시 암호화·화면 변환)은 **그대로 유지**한다. 재작성 대상은 `backup`, `forms`(삭제 예정), `icons`, `restore` 시험과 `helpers-db`.

### 7.2 수동 점검(배포 직후와 매 배포마다)
1. 홈·소개·예배·소식·갤러리·주보·말씀나눔 페이지가 열린다.
2. 관리자: PIN 로그인(초기 `000000` → 변경 강제) → 글 작성(사진 업로드) → 저장 → 방문자 화면에 반영.
3. 영상(`.mp4`) 재생 — 특히 **사파리에서 앞뒤로 건너뛰기**(Range 응답).
4. 푸시 알림 구독 → 관리자에서 발송 → 수신.
5. 백업 ZIP 내려받기 → 복원 시험(로컬/에뮬레이터).
6. `/api/health`가 Firestore·Storage 정상을 알린다.
7. 서비스 워커·오프라인 페이지·PWA 설치.

### 7.3 완료 기준
- 저장소에 `cloudflare`·`wrangler`·`opennext`·`drizzle`·`D1`·`R2` 문자열이 코드에 남지 않는다(`grep`으로 확인, 문서의 역사적 언급은 제외).
- 템플릿 관련 파일(`sync-template.mjs`, `UPSTREAM.json`, `seeds/_*`, `guard.mjs`)이 없다.
- 위 수동 점검 7항목이 Firebase에 배포된 주소에서 통과한다.

### 7.5 문서
`12-operations`·`13-backup-design`·`16-architecture`는 이 계획을 따라 B9에서 다시 쓴다. 그 전까지는 이 문서가 목표 상태의 기준이다.

---

## 8. 스파이크 (B0) — 구현 전에 확인할 것

짧은 임시 브랜치에서, 현재 앱을 최소 수정으로 **Firebase에 한 번 올려 본다**(Firestore 연결 없이 홈 정적 부분과 `/api/health`만).

| 확인 항목 | 방법 | 판단 |
|---|---|---|
| App Hosting에서 **Next.js 16.4.6**이 빌드·실행되는가 | `firebase init apphosting` → 배포 | 실패하면 Cloud Run(B안)으로 |
| 사용할 수 있는 리전과 지연 | 가장 가까운 리전(대만/싱가포르)과 서울 Cloud Run을 같은 페이지로 비교 | 체감 지연이 크면 서울 Cloud Run |
| `pnpm` 잠금 파일·`packageManager` 인식, Node 22 이상 | 빌드 로그 | |
| 로컬 디렉터리 소스 배포 가능 여부(GitHub 연결 없이) | `firebase` CLI 옵션 확인 | 불가하면 GitHub 연결을 전제로 설계 |
| 서비스 계정 기본 권한으로 Firestore·Storage 접근 | 헬스 라우트 | |
| 요청 본문 상한(25MB 영상 업로드) | 실제 업로드 | |
| 서비스 워커 `force-static` 응답 | 배포 후 확인 | |

스파이크 결과가 나오면 §3.1·§3.2의 "권장"을 확정으로 바꾸고 §9를 갱신한다.

---

## 9. 확인하지 못한 것·가정

- **App Hosting의 Next.js 16 지원 수준.** 조사한 공식 문서의 지원 일정표에는 15.2.x(active)까지만 있고 16.x는 보이지 않았다. 이 표가 오래된 것인지, 16이 "미리보기(preview)" 상태인지 확인하지 못했다. 2026-03 Firebase 블로그는 Next.js 16.2의 안정 Deployment Adapter API를 기반으로 App Hosting 어댑터를 만든다고 설명한다. 참고: [Frameworks and tooling](https://firebase.google.com/docs/app-hosting/frameworks-tooling), [Next.js Deployment Adapters](https://firebase.blog/posts/2026/03/nextjs-adapters).
- **서울 리전.** App Hosting 문서의 리전 목록에는 서울이 없다([About App Hosting](https://firebase.google.com/docs/app-hosting/about-app-hosting)). 이 목록은 늘어날 수 있다고 문서가 밝힌다. Firebase Hosting → Cloud Run(서울) 리라이트가 가능한지는 이번에 확인하지 못했다.
- **Cloud Run 요청 크기 상한 32MiB**: 알려진 값이지만 이번 조사에서 공식 문서로 재확인하지 못했다.
- **Cloud Storage의 Blaze 요구·무료 한도 수치**: 공식 문구로 확인하지 못했다.
- **Firestore 읽기 사용량 추정**: 실제 페이지당 읽기 수는 코드 읽기만으로 정확히 셀 수 없다. B3 이후 측정한다.
- **`seeds/church`는 "새교회01"(id `new01`) 가짜 데이터**다. 실제 천안함께가는교회 정보는 아직 없다(A4에서 입력).
- **시험 실행**: 이 계획을 세우면서 `pnpm test`·`pnpm typecheck`를 **돌려 보지 않았다.** A0에서 기준선을 먼저 잡는다.

---

## 10. 결정 요청

| # | 결정 | 권장 | 영향 |
|---|---|---|---|
| 1 | 호스팅 | 스파이크 후 결정, 기본 App Hosting | §3.1, B6 |
| 2 | DB | **Firestore** (코드 변경 최소화를 우선하면 libSQL, 그러나 Firebase 밖) | **전체 일정의 가장 큰 변수**, B3 |
| 3 | 폴더 평탄화(`app/` → 루트) | 예, 단계 A 마지막에 | A8 |
| 4 | 노회 서식 게시판 코드 삭제 | 삭제(이 프로젝트에서는 항상 꺼짐, SSRF 위험 제거, 이전 범위 축소) | A5, §3.5 |
| 5 | Firebase 프로젝트 id·과금 계정(Blaze)·예산 알림 금액 | 사용자가 Google 계정에서 생성(결제 정보는 사용자가 직접 입력) | B6 |
| 6 | 교회 정보(이름·연락처·테마·설립일 등) | 값이 정해지면 A4 | 입력 전까지 가짜 값 |

위 6가지 중 **1·2·4**가 정해지면 바로 A1~A5부터 시작할 수 있다. A 단계는 Cloudflare 위에서 끝나므로 1·2·5 없이도 진행 가능하다.

---

## 11. 결정 기록과 진행 상황 (2026-12-14 갱신)

### 11.1 확정된 결정
| 항목 | 결정 | 비고 |
|---|---|---|
| 노회 서식 기능 | **삭제.** 상단 `노회`는 `https://남경기노회.kr`을 새 창으로 여는 링크 | 총회 `https://gapck.org`와 같은 방식. 관리자 설정에서 주소 변경 가능 |
| DB·파일 | **Firestore + Cloud Storage** | 결제(Blaze)는 사용자가 진행 |
| 호스팅 | **App Hosting** | ⚠️ 아래 11.3 |
| 리전 | 서울 | ⚠️ 아래 11.3 |
| 폴더 평탄화(결정 3) | **미정** — A8 직전에 확인 | |

### 11.2 단계 A 진행 표
| # | 작업 | 상태 | 메모 |
|---|---|---|---|
| A0 | 기준선 | ✅ | 시험 317개 중 315 통과, 타입 검사 통과. 실패 2건은 `neutral.test.ts`(폴더 이름의 한글이 URL 인코딩되어 경로를 못 찾음)로 A3에서 삭제 |
| A1 | `sync-template.mjs`, `UPSTREAM.json` 삭제 | ✅ | |
| A2 | 설정 일원화 | ✅ | `app/src/church.config.json`을 커밋하고 `use-church.mjs`를 `dev-setup.mjs`(로컬 생성 파일만 만듦)로 축소. 설정 검증은 `test/config.test.ts`. `provision`·`deploy`·`restore`는 인자 없이 이 설정을 읽음 |
| A3 | 예시·골격 시드, `guard.mjs`, `neutral.test.ts`, `guard.test.ts` 삭제 | ✅ | 예시 시드 내용을 검사하던 시험 케이스도 함께 삭제. `story-board`·`sermon`·`location` 시험은 실제 설정을 기준으로 수정 |
| A4 | 교회 정보 입력 | ⏸ | 사용자가 값을 줄 때 |
| A5 | 서식 기능 제거 | ✅ | 화면·관리자·API·`post_files` 표(마이그레이션 `0003_drop_post_files`)·CSS·시험 정리. 백업·복원에서 서식 파일 항목 제거 |
| A6 | 설정 이중 관리 정리 | ✅(자동) | 게시판 목록 복사본이 있던 `use-church.mjs`가 사라져 한 곳(`src/church.ts`)만 남음. `church.id`·`features`는 B 단계에서 정리 |
| A7 | 문서 정리 | ✅ | README 신설, `12`·`13`·`16` 갱신(12는 B9에서 Firebase 기준으로 다시 씀) |
| A8 | `app/` → 루트 평탄화 | ⏸ | 결정 필요, 별도 커밋으로 진행 |

검증(2026-12-14): `pnpm typecheck` 통과, `pnpm test` 287개 모두 통과(서식·템플릿 전용 시험이 빠져 317 → 287). 로컬 개발 서버에서 `/`, `/about`, `/worship`, `/news`, `/admin/login` 200, `/forms`·`/files/*` 404, 상단 `노회`가 `https://남경기노회.kr`을 `target="_blank"`로 연다.

### 11.3 새로 드러난 충돌: App Hosting과 서울 리전
공식 문서(2026-12-14 확인)의 App Hosting 백엔드 리전 목록에는 **서울(`asia-northeast3`)이 없다**: `us-central1`, `us-east4`, `us-east5`, `asia-east1`(대만), `asia-southeast1`(싱가포르), `europe-west4`. 따라서 "App Hosting + 서울"은 지금은 성립하지 않을 가능성이 크다. 선택지:
1. **Firestore·Storage는 서울, App Hosting 백엔드는 대만(`asia-east1`)** — 앱과 DB 사이 왕복이 생기지만 서울-대만 구간이라 짧다. 스파이크(B0)에서 체감을 측정.
2. App Hosting을 쓰되 서울 지원이 추가될 때까지 위 1번으로 시작.
3. 서울을 우선하면 Cloud Run(서울) + Firebase Hosting으로 전환(계획서 §3.1 B안).
이 결정은 B0 스파이크 전에 확정하지 않는다. **단, Firestore·Storage의 위치는 만든 뒤 바꿀 수 없으므로 서울로 만들어도 무방한지(1번 전제)만 먼저 확인하면 된다.**

---

## 12. 단계 B 진행 기록 (2026-12-14)

프로젝트 id `hggachurch`, 호스팅 App Hosting, DB Firestore(서울), 파일 Cloud Storage로 코드 전환을 마쳤다. 실제 Firebase 프로젝트에는 아직 배포하지 않았다.

| # | 상태 | 메모 |
|---|---|---|
| B1·B3 | ✅ | `src/server/`의 `Store`/`MediaStore` 인터페이스 + Firestore·메모리 구현. 전 호출처 교체. 설정·목록은 문서 1개씩(`settings`, `lists`), 글은 사진을 한 문서에 비정규화, 연도 탭은 `boardMeta` 집계 |
| B2 | ✅ | Cloud Storage 구현(Range 응답 포함). 에뮬레이터에서 영상 구간·ETag 304 확인. 업로드는 resumable 방식(multipart는 에뮬레이터가 거절) |
| B4 | ✅ | `seed`·`restore`·`reset-pin`·`secrets` 스크립트 재작성, 백업 format 2 |
| B5 | ✅ | `pnpm emulators`(Java 21+), `.env.local` 자동 생성 |
| B6 | ✅(파일) | `firebase.json`, `.firebaserc`, `apphosting.yaml`, 규칙(전부 거부), `firestore.indexes.json`(복합 색인·세션 TTL) |
| B7 | ⏸ | **실서비스 첫 배포·점검 미실시** — Blaze·Secret Manager·App Hosting 백엔드 생성은 소유자가 진행(`01-operations.md` §1) |
| B8 | ✅ | `@opennextjs/cloudflare`·`wrangler`·`drizzle*`·마이그레이션·`cf`/`provision`/`deploy`/`teardown`·관련 시험 삭제. `sync-template.mjs`·`UPSTREAM.json`도 삭제(A1이 실제로는 남아 있었음) |
| B9 | ✅ | `01`·`02`·`03` 문서와 README를 Firebase 기준으로 다시 씀 |

검증: `pnpm typecheck` 통과, `pnpm test` 290개 통과(메모리), 에뮬레이터 포함 295개 통과(계약 시험 5종을 메모리·Firestore·Storage 양쪽에 실행). `next build` 성공. 에뮬레이터 대상 개발 서버에서 홈·소개·예배·게시판·관리자 화면 200, `/api/health` firestore·storage ok, 업로드·썸네일·영상 Range·백업 API 동작 확인.

**확인하지 못한 것**: 서버 액션을 통한 로그인·글 저장의 브라우저 클릭 시험(도메인 로직은 시험으로 확인), 복합 색인과 TTL의 실서비스 동작(에뮬레이터는 색인 검사 안 함), App Hosting의 Next 16.4 지원·리전 지연(§9), 소셜/법적 문구의 "Google Firebase" 표기는 `src/legal.ts`에서 바꿨으니 교회 확인 필요.
