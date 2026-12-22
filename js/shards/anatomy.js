// 굽는 도구와 실행 코드가 함께 쓰는 몸의 치수
import { clamp, lerp, smooth } from './build.js';

export const LEN = 36;          // 용: 머리 관절에서 꼬리 끝까지
export const radius = s => {
  const u = clamp(s / LEN);
  return lerp(.66, 1.06, smooth(0, .26, u)) * Math.pow(Math.max(0, 1 - Math.pow(u, 2.1)), .82) + .035;
};
