// 웹 푸시용 VAPID 키(교회마다 따로). 공개키는 65바이트 비압축 점(base64url), 비밀키는 32바이트(base64url)
import { generateKeyPairSync } from "node:crypto";

export function generateVapid() {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const jwk = privateKey.export({ format: "jwk" });
  const pub = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, "base64url"), Buffer.from(jwk.y, "base64url")]);
  return { VAPID_PUBLIC_KEY: pub.toString("base64url"), VAPID_PRIVATE_KEY: jwk.d };
}
