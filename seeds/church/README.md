# 새교회01 (id: new01) — 이 교회 전용 자료

`sync-template.mjs`가 건드리지 않는 폴더. 노회·총회는 **서식 게시판이 아니라 바깥 주소로 연결만** 하는 독립 프로젝트다.

- `church.config.json` — id `new01` → Worker `church-new01`, D1 `church-new01-db`, R2 `church-new01-media`
- `seed.json` — 비어 있는 시작 내용 + 상단 노회·총회 주소(관리자 '교회 기본 설정 → 상단 메뉴'에서 바꾼다)
- 노회 서식 게시판(`/forms`)은 이 프로젝트에서 항상 꺼져 있다(sync-template 패치).

## 올리기
```
cd app && pnpm install
node scripts/use-church.mjs ../seeds/church/church.config.json
pnpm db:migrate:local && pnpm seed   # 시드 방법은 docs/12-operations.md
```
