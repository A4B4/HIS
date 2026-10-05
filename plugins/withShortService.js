// 답장 생성 중 앱이 백그라운드로 가도 멈추지 않게: react-native-background-actions 서비스에 Android 14+ shortService 타입 선언.
// (Android 12+ 캐시 앱 프리저가 백그라운드 JS·추론을 멈춤 — 실기기 확인 2026-10-05)
const { withAndroidManifest } = require('expo/config-plugins');

const SERVICE = 'com.asterinet.react.bgactions.RNBackgroundActionsTask';

module.exports = (config) =>
  withAndroidManifest(config, (c) => {
    const manifest = c.modResults.manifest;
    manifest.$['xmlns:tools'] = manifest.$['xmlns:tools'] || 'http://schemas.android.com/tools';
    const app = manifest.application[0];
    app.service = (app.service || []).filter((s) => s.$['android:name'] !== SERVICE);
    app.service.push({ $: { 'android:name': SERVICE, 'android:foregroundServiceType': 'shortService', 'android:exported': 'false', 'tools:node': 'merge' } });
    return c;
  });
