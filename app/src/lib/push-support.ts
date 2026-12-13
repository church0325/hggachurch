/** 알림을 받을 수 없을 때 이유별 안내. 기기에서 확인한 값만으로 판단한다 */
export type PushEnv = { ios: boolean; standalone: boolean; sw: boolean; push: boolean; notification: boolean };

export function unsupportedHelp(e: PushEnv): { text: string; diag: string } {
  const yn = (b: boolean) => (b ? "예" : "아니오");
  const diag = `진단: 앱으로 열림 ${yn(e.standalone)} · 서비스워커 ${yn(e.sw)} · 푸시 ${yn(e.push)} · 알림 ${yn(e.notification)}`;
  if (e.ios && !e.standalone) return { diag, text: "아이폰은 홈 화면에 설치한 앱에서만 알림을 받을 수 있습니다. Safari에서 공유 버튼 → “홈 화면에 추가”를 누르고, “웹 앱으로 열기”를 켠 채 추가한 뒤 그 아이콘으로 열어 주세요." };
  if (e.ios) return { diag, text: "앱으로 열렸지만 알림 기능이 없습니다. iOS 16.4 이상인지 확인하고, 홈 화면의 아이콘을 지운 뒤 다시 추가해 주세요." };
  return { diag, text: "이 브라우저에서는 알림을 받을 수 없습니다. Chrome, Edge, Samsung 인터넷 같은 브라우저에서 열어 주세요." };
}
