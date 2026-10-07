// 배터리 상태 읽기 → 기기 티어 갱신 (agent/DeviceTier). expo-battery는 네이티브 모듈 → 동적 import (테스트·웹에서 안전)
import { getPerf } from './llm';
import { deviceTier, setTier, speedRatio, type Power, type Tier } from './agent/DeviceTier';

export async function refreshTier(): Promise<Tier> {
  let power: Power = { battery: null, charging: false, lowPower: false };
  try {
    const B = await import('expo-battery');
    const s = await B.getPowerStateAsync();
    power = {
      battery: s.batteryLevel >= 0 ? s.batteryLevel : null,
      charging: s.batteryState === B.BatteryState.CHARGING || s.batteryState === B.BatteryState.FULL,
      lowPower: s.lowPowerMode,
    };
  } catch {}
  const { tier, why } = deviceTier(power, speedRatio(getPerf()));
  setTier(tier, why, power);
  return tier;
}
