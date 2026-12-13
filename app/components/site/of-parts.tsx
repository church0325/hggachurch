/** 온라인 헌금·안내 페이지 구역이 함께 쓰는 카드 장식 부품 */
/** 잎 가지 장식(선 그림). 모서리·제목 옆에 쓴다 */
export function Sprig({ className }: { className?: string }) {
  return (
    <svg className={`of-sprig ${className ?? ""}`} viewBox="0 0 64 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" aria-hidden="true">
      <path d="M2 14c14 0 30-2 60-9" />
      <path d="M14 13c0-5 3-8 6-9 0 5-2 8-6 9Zm10-2c1-5 4-7 8-8-1 5-3 8-8 8Zm11-3c2-4 5-6 9-6-1 5-4 7-9 6ZM13 14c3 3 6 3 9 2-2-3-5-3-9-2Zm12-2c3 3 7 3 10 1-3-3-6-3-10-1Z" />
    </svg>
  );
}

export const Divider = () => <div className="of-div" aria-hidden="true"><span /><i>♥</i><span /></div>;
