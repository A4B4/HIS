# Android 기기 테스트

llama.rn은 네이티브 모듈이라 **Expo Go로는 안 된다.** 기본은 preview(앱만 설치하면 혼자 동작).
- 경량 설정: arm64-v8a 전용(8GB+ 폰은 전부 해당), R8 축소·리소스 축소, 네이티브 모듈 최소(llama.rn·file-system·document-picker·notifications·safe-area·svg)

## 삼성 '보안위험 자동차단'(Auto Blocker) 주의
- 켜져 있으면 **USB 명령(adb)과 Play 스토어 밖 APK 설치가 막힌다** → 테스트 동안만 끄기: 설정 → 보안 및 개인정보 보호 → 보안위험 자동차단
- 설치가 끝난 앱의 실행·모델 로딩·로컬 저장은 영향 없음 (외부 통신·권한 우회가 필요 없는 구조)
- 일반 사용자 배포는 Play 스토어(내부 테스트 트랙 포함)로 하면 켜진 상태에서도 설치됨

## 한 번에 설치: `install_preview.bat` (preview, Expo 계정·서버 불필요)
1. 휴대폰: (삼성) 보안위험 자동차단 끄기 → 설정 → 휴대전화 정보 → 빌드번호 7번 탭 → 개발자 옵션 → **USB 디버깅** 켜기 → PC에 USB 연결 후 허용
2. PC: **Android Studio** 설치(처음 1회, SDK·JDK 포함) + Node.js + **Python 3**(설치 시 "Add python.exe to PATH" 체크)
   - llama.rn 0.13 rc는 C++ 소스 빌드 강제 → Python 스크립트 사용. BAT가 UTF-8 강제(한글 Windows cp949 오류 방지), CPU 변형 4개만 빌드(base·v8·dotprod·dotprod+i8mm, GPU/Hexagon 제외)
3. `C:\Project\HIS2\install_preview.bat` 더블클릭 (이 폴더 코드 그대로 빌드, git pull 안 함)
   - npm install → `expo prebuild`(android 폴더 생성 — app.json·package.json·plugins·assets가 바뀐 경우만, 아니면 기존 폴더 재사용) → `gradlew assembleRelease --build-cache`(로컬 빌드, 처음·네이티브 설정 변경 후 20~40분, 이후엔 바뀐 부분만) → `dist\his-preview.apk` → USB 설치 → 모델 파일 복사 여부 질문
   - 서명: 디버그 키(테스트용). EAS 빌드와 서명이 달라 서로 바꿔 설치하면 기존 앱 삭제 필요
4. 옵션
   - `install_preview.bat install`: 빌드 생략, `dist\his-preview.apk`만 다시 설치
   - `install_preview.bat clean`: android 폴더 강제 재생성 후 빌드 (빌드가 이상할 때)
   - 오래 걸리는 진짜 원인 = llama.cpp C++ 캐시(`node_modules\llama.rn\android\.cxx`)가 무효화될 때: 폴더 이동, `rnllamaVariants` 변경, llama.rn 버전 변경. 이때만 전체 재컴파일
   - `install_preview.bat eas`: Android Studio 없을 때 EAS 클라우드 빌드(Expo 계정 필요, 10~40분)
5. adb가 없으면 APK 파일 위치를 알려줌 → 휴대폰으로 옮겨 열어 설치

## 개발용 (코드 수정 즉시 반영, 선택)
```powershell
npm install
npx expo run:android --device       # 디버그 빌드 + PC Metro 연결 (Android Studio 필요)
```
- expo-dev-client는 앱 경량화로 제거됨. 디버그 빌드가 PC Metro에 직접 붙음. 코드 수정 즉시 반영, 네이티브 패키지 추가 때만 재빌드

## 모델 넣기 (4.6GB)
1. PC의 `C:\Project\HIS2\audition\models\gemma-4-E4B-it-Q4_K_M.gguf`를 휴대폰 `Download` 폴더에 복사 (`install_preview.bat`이 물어봄)
2. 앱 → 설정(톱니) → AI 모델 → **기기 파일에서 가져오기** → 파일 선택
3. "준비 완료" 표시 후 대화. 첫 답장은 모델 로딩 때문에 오래 걸림
- 앱 안 다운로드 버튼은 배포용 주소 확정 전이라 실패할 수 있음

## 측정해서 알려줄 것
설정 → AI 모델 아래 성능 줄:
- `load` 모델 로딩 시간
- `prompt` 프롬프트 토큰 수와 처리 시간 (첫 말풍선까지 대기의 대부분)
- `gen` 생성 속도 (tok/s)
- `last error`가 있으면 그 내용
그리고 휴대폰 기종, 대화 몇 번 후 발열·앱 종료 여부.

## 일정 안부 알림 확인
1. 대화창에 "1시에 회의 있어"처럼 일정 + 시각을 보냄 (안부는 끝나고 20분 뒤. 회의는 1시간으로 계산)
2. 처음 한 번 알림 권한 허용
3. 앱을 닫고 기다리면 "새 메시지가 왔어요" 알림 → 누르면 안부 톡이 연타로 도착
- 23시~8시에는 보내지 않고 다음 날 8:30으로 미룸

## GPU 가속 (실험)
- 설정 > AI 모델 > GPU 가속 켜기 → 다음 답장 때 모델 재로드
- Adreno OpenCL은 **Q4_0 / Q6_K** 형식만 가속 → `gemma-4-E4B-it-Q4_0.gguf`를 PC에서 받아 폰 Download에 복사 → 설정 > 기기 파일에서 가져오기
- 진단 파일의 `stats.lib`에 `opencl`이 들어가야 GPU 변형이 로드된 것, `gpuReason`은 GPU를 못 쓴 이유
