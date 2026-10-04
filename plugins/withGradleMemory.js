// Gradle JVM 메모리 상향: llama.rn C++ 소스 빌드 + R8에서 기본값(-Xmx2048m, Metaspace 512m)이면 OutOfMemoryError: Metaspace.
// prebuild --clean 때마다 android/gradle.properties가 다시 생성되므로 config plugin으로 적용 (로컬·EAS 공통).
const { withGradleProperties } = require('expo/config-plugins');

const PROPS = {
  'org.gradle.jvmargs': '-Xmx4096m -XX:MaxMetaspaceSize=1536m -Dfile.encoding=UTF-8',
  'kotlin.daemon.jvmargs': '-Xmx2048m -XX:MaxMetaspaceSize=768m',
};

module.exports = (config) =>
  withGradleProperties(config, (c) => {
    for (const [key, value] of Object.entries(PROPS)) {
      c.modResults = c.modResults.filter((p) => !(p.type === 'property' && p.key === key));
      c.modResults.push({ type: 'property', key, value });
    }
    return c;
  });
