// 번외 짧은 게임 3종 — 차 뿌수기 · 멀리 던지기 · 와장창. 목록(BONUS)은 첫 화면 메뉴도 가져다 쓴다.
export const BONUS = [
  { id: 'car', name: '차 뿌수기', sub: '45초 동안 줄줄이 들어오는 차를 부순다', unit: 'won', seconds: 45, rule: '가운데 차를 때려 부수면 더 비싼 다음 차가 들어온다' },
  { id: 'throw', name: '멀리 던지기', sub: '기회 5번 · 빙빙 돌려 가장 멀리', unit: 'm', seconds: 0, rule: '동료를 잡고 꾹 눌러 돌리다가 거리선 쪽을 볼 때 놓는다' },
  { id: 'glass', name: '와장창', sub: '30초 동안 유리란 유리는 다 깬다', unit: 'count', seconds: 30, rule: '쉬지 않고 이어 깨면 배수가 오른다 · 다 깨면 새 유리가 끼워진다' },
];
export const bonusOf = (id) => BONUS.find((b) => b.id === id) || null;
