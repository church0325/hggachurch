# 새교회01 (id: new01) — 이 교회 전용 자료

노회·총회는 **서식 게시판이 아니라 바깥 주소로 연결만** 하는 독립 프로젝트다.

- `church.config.json` — 참고용 사본. 실제 설정은 `app/src/church.config.json`(저장소에 커밋됨)이다.
- `seed.json` — 비어 있는 시작 내용 + 상단 노회·총회 주소(관리자 '교회 기본 설정 → 상단 메뉴'에서 바꾼다)
- `images/`(있을 때) — 시드가 쓰는 이미지. 설정이 가리키는 `/media/site/<이름>.webp` 와 게시글 사진

## 올리기
```
cd app && pnpm install
pnpm emulators        # 다른 터미널(Java 21 이상 필요)
pnpm seed             # 에뮬레이터에 시작 내용 넣기
pnpm dev
```
실서비스에 넣는 방법은 `docs/01-operations.md`.
