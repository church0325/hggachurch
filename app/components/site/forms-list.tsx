import { FORM_EXTS, categoryBySlug, downloadName, type FormExt } from "../../src/lib/forms";
import type { FormRow } from "../../src/content/forms";
import { RowGlide } from "./row-glide";

const LABEL: Record<FormExt, string> = { hwp: "HWP", pdf: "PDF", hwpx: "HWPX" };
const TITLE: Record<FormExt, string> = { hwp: "한글 파일(편집용)", pdf: "PDF(보기·인쇄용)", hwpx: "한글 최신 형식(편집용)" };

/** 서식 목록 표: 번호 · 제목 · 파일(hwp/pdf/hwpx 내려받기 단추). 좁은 화면에서는 카드로 쌓인다 */
export function FormsList({ rows, showCategory }: { rows: FormRow[]; showCategory?: boolean }) {
  return (
    <RowGlide><div className="fm-table" role="table" aria-label="서식 목록">
      <div className="fm-head" role="row"><span role="columnheader">번호</span><span role="columnheader">제목</span><span role="columnheader">파일</span></div>
      {rows.map((r) => (
        <div className="fm-row" role="row" key={r.id}>
          <span className="fm-code" role="cell">{r.code}</span>
          <span className="fm-title" role="cell"><strong>{r.title}</strong>{showCategory && <em className="fm-cat">{categoryBySlug(r.category)?.label}</em>}{r.note && <small>{r.note}</small>}</span>
          <span className="fm-files" role="cell">
            {FORM_EXTS.map((ext) => {
              const f = r.files.find((x) => x.ext === ext);
              return f
                ? <a key={ext} className={`fm-chip ${ext}`} href={`/files/${f.id}`} download={downloadName(r.code, r.title, ext)} title={TITLE[ext]} aria-label={`${r.title} ${LABEL[ext]} 내려받기`}>{LABEL[ext]}</a>
                : <span key={ext} className="fm-chip off" aria-hidden="true">{LABEL[ext]}</span>;
            })}
          </span>
        </div>
      ))}
    </div></RowGlide>
  );
}
