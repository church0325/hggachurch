/** 차량 운행표를 화면용으로: 맨 앞에 "순서" 열을 자동 번호로 붙이고, 빈 칸은 "-" */
export function shuttleRows(t: { head: string[]; rows: string[][] }): { head: string[]; rows: string[][] } {
  return {
    head: ["순서", ...t.head],
    rows: t.rows.map((r, i) => [String(i + 1), ...t.head.map((_, c) => (r[c]?.trim() ? r[c] : "-"))]),
  };
}
