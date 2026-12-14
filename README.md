# 함께가는교회 누리집 (tcc-site)

Next.js 16 + Firebase(App Hosting · Firestore · Cloud Storage) 단일 교회 사이트.

```
cd app
pnpm install
pnpm emulators   # 다른 터미널, Java 21+
pnpm seed && pnpm dev
```

- 설정: `app/src/church.config.json` · 시작 내용: `seeds/church/seed.json`
- 문서: `docs/01-operations.md`(운영) · `02-backup-design.md`(백업) · `03-architecture.md`(구조) · `05-independent-firebase-plan.md`(전환 계획·기록)
- 시험: `pnpm test` / 에뮬레이터 포함 `pnpm test:emu` · 타입: `pnpm typecheck`
