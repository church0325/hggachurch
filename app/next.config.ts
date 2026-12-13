import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  // 개발 서버에서만: 같은 와이파이의 휴대폰(192.168.x.x 등)이 PC 주소로 접속해 화면을 확인할 수 있게 한다.
  // 막혀 있으면 화면은 나오지만 스크립트가 실행되지 않아 버튼이 동작하지 않는다. 배포(운영)에는 영향이 없다.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
};
export default nextConfig;

// next dev에서도 D1·R2 바인딩(로컬 시뮬레이션)을 쓸 수 있게 한다
initOpenNextCloudflareForDev();
