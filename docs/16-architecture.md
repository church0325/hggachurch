# 16. 백엔드·DB 구성 정리 (2026-12-08, v0.2.13 기준)

> 코드를 읽어 확인한 현재 구조를 한곳에 모은 문서다. 결정 배경은 `02-infra-decision.md`, 백업은 `13-backup-design.md`, 운영 절차는 `12-operations.md`, 진행 상태는 `10-handoff.md`를 본다.

## 1. 한눈에 보기

**별도 백엔드 서버가 없다.** Next.js 앱 하나가 Cloudflare Workers 위에서 화면과 서버 역할을 함께 한다. 데이터는 Cloudflare D1(SQLite), 사진·영상은 R2에 둔다. **교회 1곳마다 Worker·D1·R2를 따로 만든다.**

```
방문자·관리자 브라우저
        │
        ▼
Cloudflare Worker  ← Next.js 16(App Router, React 19) + @opennextjs/cloudflare
   ├─ 서버 컴포넌트 ── Drizzle ORM ──▶ D1  (DB 바인딩: 글·설정·계정)
   ├─ 서버 액션(쓰기) ─────────────▶ D1
   ├─ /api/admin/upload ───────────▶ R2  (MEDIA: 사진·영상)
   └─ Next 캐시 ───────────────────▶ D1(태그 캐시) + R2(증분 캐시)
```

## 2. 실행 구조

| 항목 | 내용 |
|---|---|
| 프레임워크 | Next.js 16.4.6, React 19, TypeScript. 이 버전은 기존 지식과 다르므로 `app/node_modules/next/dist/docs/`를 먼저 읽는다(`app/AGENTS.md`) |
| 배포 어댑터 | `@opennextjs/cloudflare` (`cf:build`, `cf:deploy`), 설정 `wrangler.template.jsonc`·`open-next.config.ts` |
| 읽기 | 서버 컴포넌트가 DB를 직접 읽는다. 많은 페이지가 `force-dynamic`이라 요청마다 읽는다. 별도 REST 서버는 없다 |
| 쓰기 | 서버 액션(`app/admin/actions.ts` 등) |
| API 라우트 | `api/admin/upload`(업로드), `api/admin/backup`(백업), `api/push`(푸시 구독), `api/health`(상태 확인) 정도 |
| 개발 서버 | `next dev` + `initOpenNextCloudflareForDev()`(`next.config.ts`)로 D1·R2를 로컬에서 시뮬레이션한다 |

## 3. 저장소 (Cloudflare 바인딩)

`wrangler.template.jsonc`의 `{{ID}}`·`{{DB_ID}}`는 교회를 만들 때 채워진다.

| 바인딩 | 서비스 | 용도 |
|---|---|---|
| `DB` | D1 | 앱 데이터 전부 |
| `NEXT_TAG_CACHE_D1` | D1(같은 DB) | Next 태그 캐시 — 게시하면 목록이 갱신되게 함 |
| `MEDIA` | R2 | 사진·영상·업로드 파일 |
| `NEXT_INC_CACHE_R2_BUCKET` | R2 | Next 증분 캐시 |
| `ASSETS` | Workers 정적 자산 | `.open-next/assets` |
| `WORKER_SELF_REFERENCE` | 서비스 바인딩 | Worker가 자기 자신을 호출 |

- 접속 문자열 같은 비밀값 없이 **바인딩으로만** 접근한다.
- Neon 대신 D1을 고른 이유(`02-infra-decision.md`): 교회 1곳은 데이터가 작고, 콜드 스타트가 없고, 운영 대상이 Cloudflare 한 곳으로 끝난다. Neon으로 가도 캐시용 D1이 남는다는 점도 있었다.

## 4. DB 접근 방식

- **Drizzle ORM**(`drizzle-orm/d1`). 접근 입구는 `src/db/client.ts`의 `getDb()` 하나다.
- 코드 파일은 용도별로 나뉜다.

| 파일 | 맡은 것 |
|---|---|
| `src/db/schema.ts` | 테이블 정의 |
| `src/db/content.ts` | 설정(`getSetting`)·목록(`getList`) |
| `src/db/posts.ts` | 게시글·사진 |
| `src/db/site.ts` | 메뉴·로고 등 사이트 공통 |

- 마이그레이션: `migrations/0000_init.sql`, `0001_steep_shocker.sql`. 만들기는 `pnpm db:generate`, 적용은 `wrangler d1 migrations apply`(`db:migrate:local`). 로컬 초기화는 `pnpm db:reset:local`(PIN 000000, 첫 로그인에서 변경 강제).
- 도메인 DB 이전을 염두에 두고 접근을 한 계층에 모아 두었다(`02-infra-decision.md` §1). 두 DB를 동시에 지원하지는 않는다.

## 5. 테이블 (`src/db/schema.ts`, 12개)

| 묶음 | 테이블 | 설명 |
|---|---|---|
| 계정·보안 | `users`, `sessions`, `audit_log` | 관리자 계정·세션·감사 기록 |
| 푸시 알림 | `push_subscriptions`, `push_log` | 구독과 발송 기록 |
| 편집 콘텐츠 | `site_settings` | 키 하나 = JSON 값 하나(인사말·헌금·히어로·안내 페이지 등) |
| | `blocks` | 페이지·블록별 `published` / `draft` |
| | `list_items` | 목록 항목(예배 시간 등). `list_key`·`sort`·`status`(active/deleted), `published` / `draft` |
| | `content_drafts` | 인라인 편집 초안(키당 한 행, 게시하면 삭제) |
| | `revisions` | 되돌리기용 기록 |
| 글·사진 | `posts`, `media`, `post_media` | 게시판 글, 파일 정보, 글과 사진 연결 |

콘텐츠는 **게시본과 초안을 분리**해서 저장한다. 편집하면 초안에 쌓이고 "저장"을 눌러야 게시된다. 항목마다 입력 규칙이 있고 서버에서 다시 검증한다(`src/content/registry.ts`, 편집 가능한 항목은 이 목록에 있는 키만 받는다).

## 6. 인증

- 관리자 **PIN 로그인**, 세션은 DB(`sessions`)에 저장한다(`src/lib/auth`). 첫 로그인에서 PIN을 바꾸게 하고, 변경 이력은 `audit_log`에 남는다.
- 푸시 알림은 Web Push(`src/lib/webpush.ts`, `push-store.ts`).
- 방문자 로그인은 없다.

## 7. 교회 설정과 운영

| 구분 | 내용 |
|---|---|
| 교회 설정 | `seeds/<교회>/` (저장소에는 `seeds/_example`만 있음). 앱이 읽는 `src/church.config.json`은 `use-church` 스크립트가 만드는 **git 밖 생성 파일**이다 |
| 게시판 | `BOARD_IDS`(`src/church.ts`)와 `scripts/use-church.mjs`의 목록이 같아야 하고, 교회마다 `boards`에서 최대 5개를 켠다 |
| 스크립트 | `new-church`, `provision`, `deploy:church`, `teardown`, `restore` (`app/scripts/`) |
| 백업 | 관리자가 `/admin/backup`에서 글·설정·사진을 연도별 ZIP으로 받고, 개발자가 `restore`로 복원. 자동 백업은 없음(설계의 비목표). D1 자체 복구(무료 7일)에도 기댄다 |

## 8. 지금 환경

- **원격에 배포한 교회 사이트는 없다.** 실제로 도는 것은 로컬 개발 서버(3000번)뿐이다.
- 3000번의 데이터는 `app/.wrangler/state/v3/` 아래 로컬 SQLite(D1)·R2 시뮬레이션 파일이다. 사용자가 직접 입력한 데이터이므로 요청 없이 끄거나 고치지 않는다.

## 9. 확인하지 못한 것

- 테이블별 컬럼 상세와 각 서버 액션의 동작은 이번 정리에서 읽지 않았다. 필요하면 `src/db/schema.ts`와 `app/admin/actions.ts`를 직접 본다.
- D1 용량·요금 수치는 `02-infra-decision.md`에 적힌 값이며, 그 문서도 공식 요금표로 재검증되지 않았다고 밝히고 있다.
- Cloudflare 원격 백업·복원 시험은 아직 하지 않았다(`10-handoff.md` 남은 일 1번).
