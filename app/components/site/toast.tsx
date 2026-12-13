/** 화면 아래 가운데에 잠깐 뜨는 알림(스크린리더에도 읽힘). 보이는 시간은 부르는 쪽이 정한다 */
export function Toast({ text, href, linkLabel }: { text: string; href?: string; linkLabel?: string }) {
  return (
    <div className="toast" role="status" aria-live="polite">
      <span>{text}</span>
      {href && <a href={href}>{linkLabel ?? "바로 가기"}</a>}
    </div>
  );
}
