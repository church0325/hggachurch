// 바인딩 이름은 wrangler.template.jsonc와 일치해야 한다
declare global {
  interface CloudflareEnv {
    DB: D1Database;
    MEDIA: R2Bucket;
    SESSION_SECRET?: string;
    PIN_PEPPER?: string;
    /** 웹 푸시 옵션을 켠 교회만(배포 스크립트가 등록) */
    VAPID_PUBLIC_KEY?: string;
    VAPID_PRIVATE_KEY?: string;
  }
}
export {};
