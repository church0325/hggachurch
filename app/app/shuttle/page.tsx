import { permanentRedirect } from "next/navigation";

export const dynamic = "force-dynamic";

/** 옛 셔틀버스 화면: 차량운행은 이제 교회소개 > 오시는 길의 탭이다(예전에 만든 메뉴·주소가 끊기지 않게 영구 이동) */
export default function Shuttle() {
  permanentRedirect("/about/location?tab=shuttle");
}
