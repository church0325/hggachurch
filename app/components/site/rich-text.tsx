import { parseRich } from "../../src/content/rich";

/** 굵게·링크·문단만 그린다. 글을 HTML로 해석하지 않으므로 어떤 글자가 들어와도 스크립트가 실행되지 않는다 */
export function RichText({ text }: { text: string | undefined }) {
  return (
    <>
      {parseRich(text).map((p, i) => (
        <p key={i}>
          {p.map((t, j) =>
            t.t === "br" ? <br key={j} /> :
            t.t === "b" ? <strong key={j}>{t.v}</strong> :
            t.t === "a" ? <a key={j} href={t.href} {...(/^https?:/i.test(t.href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{t.v}</a> :
            <span key={j}>{t.v}</span>,
          )}
        </p>
      ))}
    </>
  );
}
