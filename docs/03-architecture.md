# 03. 백엔드·DB 구성 정리 (Firebase 기준, 2026-12-14)

> 코드를 읽어 확인한 현재 구조다. 전환 계획과 결정 배경은 `05-independent-firebase-plan.md`, 운영 절차는 `01-operations.md`, 백업은 `02-backup-design.md`를 본다.

## 1. 한눈에 보기

**별도 백엔드 서버가 없다.** Next.js 앱 하나가 Node 서버(Firebase App Hosting)에서 화면과 서버 역할을 함께 한다. 데이터는 Firestore, 사진·영상은 Cloud Storage에 둔다. Firebase 프로젝트 id는 `hggachurch`.

```
방문자·관리자 브라우저
        │
        ▼
Firebase App Hosting(Cloud Run)  ← Next.js 16(App Router, React 19), output: "standalone"
   ├─ 서버 컴포넌트 ─ getDb() ──▶ Firestore   (글·설정·계정·세션)
   ├─ 서버 액션(쓰기) ─────────▶ Firestore
   ├─ /api/admin/upload ───────▶ Cloud Storage (사진·영상)
   └─ /media/<키> ◀────────────── Cloud Storage (Range 응답 포함)
```
브라우저는 Firestore·Storage를 직접 부르지 않는다. 보안 규칙(`firestore.rules`, `storage.rules`)은 **전부 거부**이고, 서버만 서비스 계정으로 접근한다.

## 2. 실행 구조

| 항목 | 내용 |
|---|---|
| 프레임워크 | Next.js 16.4.6, React 19, TypeScript. 이 버전은 기존 지식과 다르므로 `app/node_modules/next/dist/docs/`를 먼저 읽는다(`app/AGENTS.md`) |
| 배포 | Firebase App Hosting(`apphosting.yaml`, `firebase.json`). 빌드는 `next build`(standalone) |
| 읽기 | 서버 컴포넌트가 저장소를 직접 읽는다. 대부분 `force-dynamic`. 설정·목록은 인스턴스 메모리에 30초 캐시(`src/server/cache.ts`) |
| 쓰기 | 서버 액션(`src/content/actions.ts` 등). 저장하면 같은 인스턴스의 캐시는 즉시 비운다 |
| API 라우트 | `api/admin/upload`, `api/admin/backup`, `api/push/subscribe`, `api/health` |
| 개발 서버 | `pnpm emulators`(Firestore·Storage 에뮬레이터, Java 21+) + `pnpm dev`. `.env.local`이 에뮬레이터 주소와 로컬 비밀값을 담는다(`pnpm dev`가 자동 생성) |

## 3. 저장소 계층 (`src/server/`)

앱 코드는 Firestore를 직접 부르지 않고 `Store`·`MediaStore` 인터페이스(`src/server/store.ts`)만 쓴다.

| 파일 | 역할 |
|---|---|
| `store.ts` | `Store`(get·list·count·set·merge·delete·batch·tx)와 `MediaStore`(get·head·put·delete·list) 계약 |
| `firestore-store.ts` / `storage-media.ts` | 운영·에뮬레이터 구현(`@google-cloud/firestore`, `@google-cloud/storage`) |
| `memory-store.ts` | 시험·`STORE=memory` 용 메모리 구현 |
| `cache.ts`, `clock.ts`, `audit.ts` | 짧은 캐시, 단조 증가 시각·문서 id 도우미, 감사 기록 |

접근 입구는 `src/db/client.ts`의 `getDb()`·`getMedia()`·`getEnv()` 세 개뿐이다(`getEnv()`는 비밀값을 환경변수에서 읽는다).

## 4. 컬렉션 (`src/db/schema.ts`의 `C`)

| 컬렉션 | 문서 id | 내용 |
|---|---|---|
| `settings` | 설정 키(`/`→`~`) | `{ value }` — 인사말·헌금·히어로·메뉴 등 |
| `lists` | 목록 키 | `{ items: [...] }` — 목록 전체가 한 문서 |
| `drafts` | 편집 키 | 저장 전 초안 `{ value, version, baseHash, pagePath }` |
| `revisions` | 무작위 | 이전 버전(항목당 최근 20개) |
| `posts` | 무작위 | 글 + `images[]`·`cover`·`photoCount`·`service`를 **한 문서에 비정규화** |
| `media` | 저장소 키(`/`→`~`) | 업로드 파일 정보 + `refs`(글에 붙은 횟수, 정리용) |
| `boardMeta` | 게시판 id | 연도 탭 집계 `{ years, services }` — 글을 쓰고 지울 때 다시 만든다 |
| `users` | `admin-1` | PIN 해시·잠금 상태(관리자 1명) |
| `sessions` | 쿠키 토큰의 해시 | `expireAt`에 TTL 정책을 걸어 만료 문서를 자동 삭제 |
| `pushSubscriptions` | endpoint의 SHA-256 | 알림 구독 |
| `pushLog`, `auditLog` | 무작위 | 알림 발송 기록, 감사 기록 |

필요한 복합 색인은 `firestore.indexes.json`에 있다(글 목록·말씀나눔 구분·이전/다음 글, 이전 버전). **에뮬레이터는 색인을 검사하지 않으므로** 색인 배포를 잊으면 운영에서만 오류가 난다(`01-operations.md` §1).

콘텐츠는 **게시본과 초안을 분리**해서 저장한다. 편집하면 `drafts`에 쌓이고 "저장"을 눌러야 `settings`/`lists`로 게시된다(`src/content/store.ts`). 항목마다 입력 규칙이 있고 서버에서 다시 검증한다(`src/content/registry.ts`).

## 5. 인증

- 관리자 **PIN 로그인**(Firebase Auth를 쓰지 않음). 세션은 `sessions` 문서, 쿠키 토큰은 `PIN_PEPPER`를 섞어 해시한다(`src/lib/auth`).
- 5회 실패 시 15분 잠금. PIN 초기화는 `pnpm reset-pin`.
- 푸시 알림은 Web Push(`src/lib/webpush.ts`, `push-store.ts`). 방문자 로그인은 없다.

## 6. 비밀값·환경변수

| 이름 | 종류 | 비고 |
|---|---|---|
| `PIN_PEPPER`, `SESSION_SECRET` | Secret Manager | 한 번 만들고 **다시 만들지 않는다**(바꾸면 PIN·세션 무효) |
| `VAPID_PRIVATE_KEY` | Secret Manager | 푸시를 켠 경우 |
| `VAPID_PUBLIC_KEY`, `FIREBASE_PROJECT`, `STORAGE_BUCKET` | 일반 환경변수 | `apphosting.yaml` |
| Firestore·Storage 접근 | 서비스 계정(ADC) | 코드에 키 파일 없음 |

## 7. 교회 설정과 운영

- 교회 설정은 `app/src/church.config.json`(저장소에 커밋). `seeds/church/seed.json`이 첫 내용.
- 스크립트(`app/scripts/`): `seed`, `restore`, `reset-pin`, `secrets`.
- 백업: 관리자가 `/admin/backup`에서 연도별 ZIP으로 받고, 개발자가 `pnpm restore`로 복원(`02-backup-design.md`).

## 8. 확인하지 못한 것

- App Hosting의 Next.js 16.4 지원, 서울 리전 부재에 따른 지연, 25MB 영상 업로드의 요청 크기 한도는 **실제 배포 전까지 미확인**(`05-…` §8·§9의 스파이크).
- 복합 색인·TTL 정책의 실서비스 동작, Firestore 무료 읽기 한도(일 5만) 대비 실제 사용량.
- Cloud Storage 업로드는 에뮬레이터에서 resumable 방식만 확인했다(multipart는 에뮬레이터가 거절).
