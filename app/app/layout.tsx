import type { Metadata, Viewport } from "next";
import { church, featureOn, readableOn } from "../src/church";
import { PwaRegister } from "../components/site/pwa-register";
import { SiteFooter } from "../components/site/site-footer";
import { ToTop } from "../components/site/to-top";
import { AdminUi } from "../components/admin/admin-ui";
import { getPublishedLogo, getSite } from "../src/db/site";
import { iconVersion } from "../src/lib/icons";
import { getOrigin } from "../src/lib/origin";
import { SiteHeader } from "../components/site/site-header";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const [site, origin, logo] = await Promise.all([getSite(), getOrigin(), getPublishedLogo()]);
  const v = iconVersion(logo);
  const title = site.tagline ? `${site.name} - ${site.tagline}` : site.name;
  return {
    metadataBase: new URL(origin),
    title: { default: site.name, template: `%s | ${site.name}` },
    description: site.tagline,
    openGraph: { type: "website", locale: "ko_KR", siteName: site.name, title, description: site.tagline, ...(site.logo ? { images: [{ url: site.logo.src, alt: site.logo.alt }] } : {}) },
    twitter: { card: "summary", title, description: site.tagline },
    icons: { icon: [{ url: `/icons/32.png?v=${v}`, sizes: "32x32", type: "image/png" }], ...(featureOn("pwa") ? { apple: `/icons/180.png?v=${v}` } : {}) },
    ...(featureOn("pwa") ? { manifest: "/manifest.webmanifest", appleWebApp: { capable: true, title: site.name, statusBarStyle: "default" as const }, other: { "apple-mobile-web-app-capable": "yes" } } : {}),
    // 아이폰 Safari가 전화번호·주소·메일 모양의 글자를 React가 시작되기 전에 링크로 바꾸면 서버 HTML과 달라져 hydration 오류가 난다
    formatDetection: { telephone: false, address: false, email: false },
  };
}

export function generateViewport(): Viewport {
  return featureOn("pwa") ? { themeColor: church.theme.primary } : {};
}

// 저장된 글자 크기를 화면이 그려지기 전에 적용(깜빡임 방지). 기본은 "1"(첫 번째, 15px). 값은 1·2만 받고 예전에 저장된 3·4는 "2"로
const sizeScript = `try{var s=localStorage.getItem("text-size");document.documentElement.dataset.textSize=/^[12]$/.test(s)?s:/^[34]$/.test(s)?"2":"1"}catch(e){document.documentElement.dataset.textSize="1"}`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const t = church.theme;
  const sans = '"Pretendard Variable", Pretendard, system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  const serif = 'Georgia, "Noto Serif KR", "Apple SD Gothic Neo", serif';
  const vars = {
    "--primary": t.primary, "--accent": t.accent, "--bg": t.background,
    "--on-primary": readableOn(t.primary), "--font": t.font === "serif" ? serif : sans,
  } as React.CSSProperties;
  return (
    <html lang="ko" style={vars} data-text-size="1" suppressHydrationWarning>
      <head>
        <link rel="stylesheet" href="/fonts/pretendard.css" />
        <script dangerouslySetInnerHTML={{ __html: sizeScript }} />
      </head>
      <body>
        <a href="#main" className="skip">본문 바로가기</a>
        {(featureOn("pwa") || featureOn("push")) && <PwaRegister />}
        <AdminUi />
        <SiteHeader />
        {children}
        <SiteFooter />
        <ToTop />
      </body>
    </html>
  );
}
