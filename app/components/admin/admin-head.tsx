/** 관리자 화면 공통 머리: 돌아가기 링크, 제목, 설명, 오른쪽 단추 */
export function AdminHead({ back, title, desc, children }: { back?: { href: string; label: string }[]; title: string; desc?: string; children?: React.ReactNode }) {
  return (
    <>
      {back && <p className="adm-back">{back.map((b) => <a key={b.href} href={b.href}>{b.label}</a>)}</p>}
      <div className="adm-head">
        <div><h1>{title}</h1>{desc && <p>{desc}</p>}</div>
        {children}
      </div>
    </>
  );
}

const PATHS: Record<string, string> = {
  bulletin: "M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7",
  news: "M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 9h7M7 13h7",
  gallery: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9h.01",
  settings: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
  push: "M6 17V11a6 6 0 1 1 12 0v6l2 2H4zM10 21h4",
  backup: "M12 4v11M7 11l5 5 5-5M5 20h14",
  page: "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
};

export function AdminIcon({ name }: { name: string }) {
  return (
    <span className="adm-icon" aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name] ?? PATHS.news} /></svg>
    </span>
  );
}
