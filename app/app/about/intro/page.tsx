import { PageShell } from "../../../components/site/page-template";
import { LineIcon } from "../../../components/site/line-icon";
import { Sprig, Divider } from "../../../components/site/of-parts";
import { getSite } from "../../../src/db/site";
import type { IconName } from "../../../src/lib/quick-icon";

export const dynamic = "force-dynamic";
export const metadata = { title: "교회소개" };

type Item = { title: string; icon: IconName; lines: string[] };

/** 교회 안내 1~6번(고정 문구). 문장 단위로 나눠 한 줄씩 보여 준다 */
const ITEMS: Item[] = [
  {
    title: "교회의 설립 및 교단", icon: "landmark",
    lines: [
      "함께가는교회는 1997년 3월 2일에 설립되었습니다.",
      "속해 있는 교단은 한국교회의 최대 교단인 대한예수교장로회 합동측(총신대학원, 충현교회, 사랑의교회, 수영로교회 등) 교단입니다.",
      "함께가는교회는 성경을 성령으로 영감된 하나님의 말씀으로 믿으며, 교회의 신학적 입장은 존 칼빈 선생을 중심으로 형성된 개혁주의 신학노선을 따르고 있습니다.",
    ],
  },
  {
    title: "교회의 교리", icon: "book-open",
    lines: [
      "함께가는교회 성도들은 주 예수 그리스도가 하나님의 구원 계획에 따라 세상에 사람의 몸으로 나시고 십자가 대속의 죽음을 통해 인간 구원을 이루신 구세주이심을 굳게 믿습니다.",
      "그리고 예수 그리스도 외에 다른 구원자나 중보자가 일체 없음을 분명히 믿습니다. 그래서 예수 외에 다른 구원자나 중보자를 주장하는 이단 사이비의 주장을 철저히 거부합니다.",
      "또한 성령님의 인격성을 믿으며, 성령께서 주의 백성들을 돕기 위해 오셨고, 지금도 각양 은사를 교회 성도들에게 주시어 교회를 세워가신다고 믿습니다.",
      "성령의 은사들 곧 방언, 병고침, 예언 등이 실재한다고 믿으며, 오늘날도 교회 안에서 성령께서 이러한 은사를 그의 뜻대로 각 교회와 성도들에게 주권적으로 베풀어주신다고 믿으며, 주의깊은 분별력을 가지고 현실의 영적 현상을 판단하고자 합니다.",
    ],
  },
  {
    title: "교회의 사역", icon: "bell",
    lines: [
      "함께가는교회의 설교 사역은 성경의 각 권 말씀을 자세히 풀어 가르치는 성경 강해를 기본으로 합니다.",
      "또한 성도들이 영적으로 무장하도록 늘 기도에 힘씁니다. 그래서 성도들이 신앙적으로 무장하여 세상에서 덕을 세우고, 신앙의 향기를 발할 수 있도록 돕는 것을 지향합니다.",
      "그리고 주일학교, 중고등부, 청년부 등 다음 세대가 순결한 믿음과 더불어 성숙한 인격을 가진 하나님의 일꾼들로 잘 자라가도록 힘써 돕습니다.",
      "또한 깊어지는 말세의 현실 속에서 소란스럽지 않게 온 성도가 고요하고 평안하게 각자의 부르심의 자리에서 믿음과 생활을 잘 지켜가는 것을 지향합니다.",
    ],
  },
  {
    title: "교회의 사회 문화적 입장", icon: "users",
    lines: [
      "함께가는교회는 동성애적인 풍조에 대해 성경적 진리에 바탕하여 분명하게 거부합니다.",
      "또한 모든 종교가 다 구원이 있다고 주장하는 종교다원주의를 확고하게 반대합니다.",
      "또한 교회가 세속 정치에 깊이 관여하는 것은 신중히 생각하며, 복음 진리와 기도로써 세상을 바꾸어가는 영적 사역에 더 무게감을 둡니다.",
      "그리고 성도들로 하여금 교회의 직분에만 전념하는 것이 아니라 가정의 사역과 세상에서의 일터 소명도 소중히 여기는 균형 있는 신앙 생활을 지향합니다.",
    ],
  },
  {
    title: "선교와 사회 봉사", icon: "globe",
    lines: [
      "함께가는교회는 지역 사회 복음 전도 및 해외 선교사들을 기도와 물질로 돕는 사역을 계속하며,",
      "가난한 이웃과 교회의 성도들을 위해서도 사랑의 섬김과 물질과 기도로 헌신하기를 계속합니다.",
    ],
  },
  {
    title: "교회의 비전과 목표", icon: "footprints",
    lines: [
      "함께가는교회와 성도들은 주님이 다시 오시는 재림의 그 날을 기다리며 주님을 따르는 그의 제자의 길을 끝까지 걸어갈 것을 간절히 소망하며 서로 격려하는 믿음의 공동체로 끝까지 굳건히 서 있을 것입니다.",
    ],
  },
];

export default async function Intro() {
  const site = await getSite();
  return (
    <PageShell title="교회소개" pathname="/about/intro">
      <div className="of intro-poster">
        <section className="intro-hero" aria-labelledby="intro-h">
          <span className="of-church"><Sprig className="l" /><LineIcon name="church" /><Sprig className="r" /></span>
          <h2 id="intro-h">{site.name}</h2>
          <Divider />
          <p>교회 안내</p>
        </section>

        <ol className="intro-cards">
          {ITEMS.map((it, i) => (
            <li key={it.title} className="of-card intro-card">
              <span className="intro-no" aria-hidden="true">{i + 1}</span>
              <span className="of-badge"><LineIcon name={it.icon} /></span>
              <h3><span className="sr-only">{i + 1}. </span>{it.title}</h3>
              <Divider />
              <div className="intro-body">{it.lines.map((l, j) => <p key={j}>{l}</p>)}</div>
            </li>
          ))}
        </ol>

        <figure className="intro-verse">
          <blockquote>“하나님이 세상을 이처럼 사랑하사 독생자를 주셨으니 이는 그를 믿는 자마다 멸망하지 않고 영생을 얻게 하려 하심이라”</blockquote>
          <figcaption>요한복음 3:16</figcaption>
        </figure>
      </div>
    </PageShell>
  );
}
