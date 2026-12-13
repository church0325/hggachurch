import { FORM_EXTS, downloadName, type FormExt } from "../../src/lib/forms";
import type { RemoteCategory, RemoteForm } from "../../src/lib/forms-source";
import { RowGlide } from "./row-glide";

const LABEL: Record<FormExt, string> = { hwp: "HWP", pdf: "PDF", hwpx: "HWPX" };
const TITLE: Record<FormExt, string> = { hwp: "한글 파일(편집용)", pdf: "PDF(보기·인쇄용)", hwpx: "한글 최신 형식(편집용)" };

/** 노회 서식 사이트에서 받은 목록. 글자는 React 가 이스케이프하고, 링크는 검증된 https 주소만 쓴다. 디자인은 FormsList 와 같다 */
export function FormsListRemote({ rows, categories, showCategory }: { rows: RemoteForm[]; categories: RemoteCategory[]; showCategory?: boolean }) {
  return (
    <RowGlide><div className="fm-table" role="table" aria-label="서식 목록">
      <div className="fm-head" role="row"><span role="columnheader">번호</span><span role="columnheader">제목</span><span role="columnheader">파일</span></div>
      {rows.map((r) => (
        <div className="fm-row" role="row" key={r.id}>
          <span className="fm-code" role="cell">{r.code}</span>
          <span className="fm-title" role="cell"><strong>{r.title}</strong>{showCategory && <em className="fm-cat">{categories.find((c) => c.slug === r.category)?.label}</em>}{r.note && <small>{r.note}</small>}</span>
          <span className="fm-files" role="cell">
            {FORM_EXTS.map((ext) => {
              const f = r.files[ext];
              return f
                ? <a key={ext} className={`fm-chip ${ext}`} href={f.url} download={downloadName(r.code, r.title, ext)} rel="noopener noreferrer" title={TITLE[ext]} aria-label={`${r.title} ${LABEL[ext]} 내려받기`}>{LABEL[ext]}</a>
                : <span key={ext} className="fm-chip off" aria-hidden="true">{LABEL[ext]}</span>;
            })}
          </span>
        </div>
      ))}
    </div></RowGlide>
  );
}
