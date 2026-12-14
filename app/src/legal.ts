/**
 * 개인정보처리방침·이용약관 기본 문안(템플릿). 교회가 실제 운영 방식에 맞는지 반드시 검토해야 한다(법률 자문이 아님).
 * 교회가 직접 쓴 문안은 site_settings의 legal:privacy / legal:terms 로 덮어쓴다. 치환: {name} {phone} {address}
 * 형식: "## 제목", "- 목록", 빈 줄로 문단 구분.
 */
export const PRIVACY_TEMPLATE = `## 1. 수집하는 개인정보

{name} 누리집은 방문자에게 회원가입이나 개인정보 입력을 요구하지 않으며, 일반 방문자의 개인정보를 수집하지 않습니다.

관리자 로그인 시에는 서비스 보호를 위해 다음 정보가 기록됩니다.

- 로그인 성공·실패 시각과 횟수
- 접속 기기 종류(브라우저 정보)

## 2. 쿠키와 기기 저장소

- 관리자 로그인 유지를 위한 세션 쿠키(관리자에게만 발급, 로그아웃하거나 기한이 지나면 사라집니다)
- 글자 크기 설정(방문자 기기에만 저장되며 서버로 전송되지 않습니다)

## 3. 개인정보의 보관과 이용

기록된 접속 정보는 보안 점검과 문제 확인 목적으로만 사용하며 제3자에게 제공하지 않습니다.

## 4. 게시물에 포함된 개인정보

교회 소식과 사진에는 교인의 이름이나 모습이 포함될 수 있습니다. 게시된 내용의 수정·삭제를 원하시면 아래 연락처로 알려 주세요. 확인 후 지체 없이 조치합니다.

## 5. 서비스 운영 위탁

누리집은 클라우드 서비스(Google Firebase)에서 운영되며, 서비스 제공을 위해 필요한 범위에서 데이터가 저장·전송됩니다.

## 6. 문의

- 교회: {name}
- 주소: {address}
- 전화: {phone}`;

export const TERMS_TEMPLATE = `## 1. 목적

이 약관은 {name} 누리집(이하 "누리집")의 이용 조건과 운영에 관한 기본 사항을 정합니다.

## 2. 이용

누리집의 예배 안내, 교회 소식, 주보, 갤러리는 누구나 자유롭게 볼 수 있습니다. 관리 기능은 교회가 지정한 관리자만 사용할 수 있습니다.

## 3. 저작권

누리집의 글, 사진, 주보 등은 {name}에 권리가 있거나 사용 허락을 받은 자료입니다. 교회의 허락 없이 영리 목적으로 복제하거나 배포할 수 없습니다. 교회 안에서의 신앙생활과 나눔을 위한 이용은 자유롭게 하실 수 있습니다.

## 4. 게시물

게시물에 대한 수정·삭제 요청은 아래 연락처로 알려 주세요. 교회는 누리집의 질서를 해치거나 타인의 권리를 침해하는 내용을 알게 되면 게시를 중단할 수 있습니다.

## 5. 면책

교회는 천재지변, 서비스 제공업체의 장애 등 불가항력으로 누리집을 이용할 수 없게 된 경우 책임을 지지 않습니다. 누리집의 정보는 예고 없이 바뀔 수 있습니다.

## 6. 문의

- 교회: {name}
- 주소: {address}
- 전화: {phone}`;

export type LegalBlock = { type: "h"; text: string } | { type: "ul"; items: string[] } | { type: "p"; text: string };

export function fill(template: string, v: { name: string; phone?: string; address?: string }): string {
  return template.replaceAll("{name}", v.name).replaceAll("{phone}", v.phone ?? "-").replaceAll("{address}", v.address ?? "-");
}

export function parseLegal(text: string): LegalBlock[] {
  return text.trim().split(/\n{2,}/).map((b): LegalBlock => {
    if (b.startsWith("## ")) return { type: "h", text: b.slice(3).trim() };
    const lines = b.split("\n").map((l) => l.trim());
    if (lines.every((l) => l.startsWith("- "))) return { type: "ul", items: lines.map((l) => l.slice(2)) };
    return { type: "p", text: lines.join(" ") };
  });
}
