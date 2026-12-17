# 함께가는교회 누리집 (tcc-site)

Next.js 16 + Firebase(App Hosting · Firestore · Cloud Storage) 단일 교회 사이트.

```
cd app
pnpm install
pnpm emulators   # 다른 터미널, Java 21+
pnpm seed && pnpm dev
```

한 명령으로: `cd app && npm run dev:all`(에뮬레이터 + 처음 한 번 시드 + 개발 서버 3001, 끝낼 때 Ctrl+C, 데이터는 `app/emulator-data/`에 보관).

- 설정: `app/src/church.config.json` · 시작 내용: `seeds/church/seed.json`
- 문서: `docs/01-operations.md`(운영) · `02-backup-design.md`(백업) · `03-architecture.md`(구조) · `05-independent-firebase-plan.md`(전환 계획·기록)
- 시험: `pnpm test` / 에뮬레이터 포함 `pnpm test:emu` · 타입: `pnpm typecheck`
