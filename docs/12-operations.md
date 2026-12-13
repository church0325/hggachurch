# 12. 운영 문서 — 개설, 업데이트, 백업, 삭제

작성일: 2026-12-03. 표시가 **(미시험)** 인 절차는 명령의 형식만 확인했고 끝까지 실행해 보지 않았다.

> **단일 교회 프로젝트 안내**: 이 문서는 템플릿에서 가져온 것이라 여러 교회를 운영하는 절차(서브모듈·`new-church`·운영자 도구)가 섞여 있다.
> 이 프로젝트에서는 앱 폴더(`app/`)에서 `pnpm provision ../seeds/church/church.config.json --seed ../seeds/church/seed.json`, `pnpm deploy:church ../seeds/church/church.config.json`을 직접 실행하고,
> 템플릿 갱신은 `node sync-template.mjs`(계획) → `--apply`로 한다. §1.1·§1.2·§2의 서브모듈 절차와 운영자 도구(§8)는 해당 없음.

## 0. 전제
- 작업 컴퓨터: Node(시험: 26.7.0), pnpm 12(시험: 12.25.1), git, 템플릿 저장소 `church-template`(비공개) 접근 권한. 더 낮은 pnpm은 확인하지 않았다.
- 교회별 토큰: `~/.config/church/<id>.env`(권한 600)에 `CLOUDFLARE_API_TOKEN=`, `CLOUDFLARE_ACCOUNT_ID=`. **저장소에 넣지 않는다.**
- 아래에서 "교회 폴더"는 `church-<id>`, "앱 폴더"는 그 안의 `vendor/template/app`.
- 앱 폴더에서 `wrangler`를 직접 쓸 때는 토큰을 **괄호(하위 셸) 안에서만** 읽는다. 아래 `<wrangler 명령>` 자리에 §3~§6의 명령을 넣는다.
  `(set -a; source ~/.config/church/<id>.env; set +a; <wrangler 명령>)`
  괄호 없이 읽으면 토큰이 셸에 남아 **다른 교회 작업이 이 교회 계정으로** 갈 수 있다. 스크립트는 셸의 값이 교회 토큰 파일과 다르면 멈춘다.

## 1. 새 교회 개설
### 1.1 템플릿 준비(버전이 새로 나올 때만)
`git tag vX.Y.Z` 후 `git push origin main vX.Y.Z`. **태그를 올리지 않으면 `new-church`가 실패한다.**

### 1.2 교회 폴더 만들기 (템플릿의 `app/`에서)
```
pnpm new-church <id> --name "교회이름"
```
id는 영문 소문자로 시작(2~31자). 옆 폴더에 `church-<id>`가 생긴다. 옵션: `--tag`, `--template <주소|경로>`, `--dir <상위폴더>`.
출력된 `gh repo create …` 명령으로 비공개 저장소를 만든다. **(미시험)**

### 1.3 교회 담당자 단계와 배포
교회 폴더의 `README.md` 순서를 따른다: Cloudflare 계정·서브도메인·R2·멤버 초대·토큰(수동) → `church.config.json` 입력·커밋 → `pnpm provision` → `pnpm deploy:church` → 초기 PIN `000000` 변경 → 내용 입력. (2026-12-03 시험 계정에서 `provision`·`deploy:church` 확인. 템플릿 `v0.1.1` 이상을 쓴다. 담당자 수동 단계와 관리자 로그인은 미시험)

- 새 사이트는 빈 상태다. 홈은 히어로·바로가기·바닥글만 보이고, 내용 없는 페이지는 "준비 중입니다."
- 배포 직후 PIN을 바꾸기 전에는 누구나 `000000`으로 들어올 수 있다. 바로 바꾼다.

### 원격 작업이 거절될 때
`provision`·`deploy:church`는 다음이면 원격에 아무것도 하지 않는다: 템플릿이 릴리스 태그가 아님 / 교회 저장소에 커밋된 템플릿 버전과 다름 / 템플릿 폴더에 고친·추가한 파일 / `(입력 필요)`가 남음 / JSON 형식 오류. 메시지의 안내를 따른다. 템플릿 수정은 템플릿 저장소에서 하고 새 태그를 낸다.

## 2. 업데이트 (교회별로 하나씩)
2026-12-03에 배포 전 교회를 올려 확인(태그는 로컬에서 받음). 운영 중인 사이트를 올리는 것과 GitHub에서 새 태그 받기는 **미시험**.
교회 폴더에서:
```
git -C vendor/template fetch --tags
git -C vendor/template checkout vX.Y.Z
git add vendor/template && git commit -m "chore: 템플릿 vX.Y.Z"
pnpm provision        # 항상 실행. 새 마이그레이션을 적용하며 이미 있는 자원·내용은 그대로
pnpm deploy:church
```
`church.config.json`에 새 항목이 필요한지는 릴리스 설명을 본다. 한 교회를 확인한 뒤 다음 교회를 올린다.

### 다른 컴퓨터에서
처음에는 `git clone --recurse-submodules <교회 저장소>`, 이후 받을 때는 `git pull && git submodule update --init`. 서브모듈을 받으려면 템플릿 저장소 접근 권한이 필요하다. 토큰 파일은 따로 옮긴다. **(미시험)**

## 3. 되돌리기 **(미시험)**
- **코드:** 교회 폴더에서 이전 태그를 checkout → 커밋 → `pnpm deploy:church`.
- 급하면 앱 폴더에서 `pnpm exec wrangler rollback --name church-<id>`(직전 배포로). 저장소와 어긋나므로 뒤에 태그도 맞춘다.
- **DB:** 코드를 되돌려도 마이그레이션은 되돌아가지 않는다. 데이터를 특정 시점으로 돌리려면(무료 플랜 7일)
  `pnpm exec wrangler d1 time-travel info church-<id>-db --timestamp <RFC3339>` 로 확인한 뒤
  `pnpm exec wrangler d1 time-travel restore church-<id>-db --timestamp <RFC3339>`. 그 뒤의 글·수정은 사라지므로 먼저 백업(§6)한다. 마이그레이션 적용 전 시점으로 돌렸다면 교회 폴더에서 `pnpm provision`을 다시 실행하거나, 코드도 그때의 태그로 맞춘다.

## 4. 토큰 갱신 (90일) **(미시험)**
만료 전에 교회 계정에서 같은 권한의 토큰을 새로 만들고 `~/.config/church/<id>.env`의 값을 바꾼다. 확인: 교회 폴더에서 `pnpm deploy:church`의 첫 단계가 통과. 옛 토큰은 삭제한다. 사이트 동작에는 영향이 없다(배포에만 쓴다).

## 5. 비밀값 교체 **(미시험)**
배포 스크립트는 비밀값이 **없을 때만** 만든다. 바꾸려면 앱 폴더에서 `pnpm exec wrangler secret delete <이름> --name church-<id>` 후 교회 폴더에서 `pnpm deploy:church`.

| 이름 | 바꾸면 |
|---|---|
| `SESSION_SECRET` | 지금 코드는 세션에 쓰지 않는다(헬스체크가 있는지만 확인). 바꿔도 영향 없음 |
| `PIN_PEPPER` | **관리자가 모두 로그아웃되고, 기존 PIN으로 로그인할 수 없다.** 아래 PIN 초기화가 필요 |
| `VAPID_PUBLIC_KEY`·`VAPID_PRIVATE_KEY` (둘 다 삭제) | **모든 알림 구독이 무효.** 교인이 다시 신청해야 한다 |

### PIN을 잊었을 때 (초기화, 명령 확인함)
```
pnpm exec wrangler d1 execute church-<id>-db --remote --command "UPDATE users SET pin_hash=NULL, must_change_pin=1, pin_fails=0, locked_until=NULL WHERE id='admin-1'; DELETE FROM sessions WHERE user_id='admin-1';"
```
PIN이 `000000`이 되고 로그인해 있던 기기가 모두 로그아웃된다(분실한 기기 포함). **즉시 로그인해 바꾼다.**

## 6. 백업과 복원
설계: `13-backup-design.md`.

### 6.1 받기 (교회 관리자, 컴퓨터 권장)
관리자 홈 → **백업 내려받기** → "기본 자료"와 연도별 "사진"을 누른다. 연도 사진은 "마지막 변경" 날짜가 **가진 파일 이름의 날짜보다 이전**일 때만 건너뛴다(같은 날이면 다시 받는다).
- **`.zip` 그대로 보관한다.** 맥 Safari의 "안전한 파일 열기"는 압축을 풀어 버리며, 다시 압축한 파일은 복원에 쓸 수 없다. 그 설정을 끄거나 Chrome에서 받는다.
- 파일에는 교인의 이름·사진이 있을 수 있다. 저장소에 넣지 않는다.
- 담지 않는 것: 관리자 PIN, 로그인 기록, 알림 구독, 저장 전 초안, 이전 버전.

### 6.2 복원 (개발자, 교회 폴더에서) **(원격 미시험: 로컬에서만 확인)**
새로 만든 자원이면 먼저 `pnpm provision`과 `pnpm deploy:church`.
```
pnpm restore ~/backup/backup-<id>-base-날짜.zip ~/backup/backup-<id>-photos-*.zip
```
- 사이트에 내용이 있으면 거절한다. 바꾸려면 `--replace`: 현재 DB를 교회 폴더의 `restore-safety-<시각>.sql`로 내보낸 뒤 바꾼다(PIN 정보가 들어 있다).
- "받은 파일에 없는 사진"이 나오면 연도 파일이 빠진 것이다.
- 사진을 하나씩 올려 수백 장이면 수십 분 걸린다. 업로드는 각각 3번까지 시도하고, 멈추면 다시 실행한다(처음부터 올린다).
- 알림 구독은 새 자원에서는 교인이 다시 신청해야 하고, 새 관리자 PIN은 `000000`이다.
- `v0.2.0` 전에 만든 교회 폴더에는 `package.json`의 `restore` 명령과 `.gitignore`의 `backup-*.zip`, `restore-safety-*.sql` 항목을 직접 넣는다.

### 6.3 DB만 내보내기 (개발자)
```
mkdir -p ~/backup && pnpm exec wrangler d1 export church-<id>-db --remote --output ~/backup/<id>-$(date +%Y%m%d).sql
```
PIN 해시와 알림 구독이 들어 있다. 사진은 포함되지 않는다.

## 7. 삭제 (되돌릴 수 없음)
먼저 백업한다. 교회 폴더에서:
```
node vendor/template/app/scripts/teardown.mjs church.config.json          # 삭제 대상만 보여 줌
node vendor/template/app/scripts/teardown.mjs church.config.json --yes    # Worker, D1, R2 삭제
```
(`teardown`은 2026-12-03 시험 교회 삭제에서 템플릿의 `app/`에서 실행해 확인했다. 2026-12-03 교회 폴더에서의 실행도 확인.) 이후 토큰 파일 삭제, 토큰 폐기, 멤버 초대 해제.

