# Android 기기 테스트

llama.rn은 네이티브 모듈이라 **Expo Go로는 안 된다.** 두 가지 빌드가 있다.
- **preview**: 앱만 설치하면 혼자 동작 (PC 서버 불필요). 일반 테스트용
- **development**: PC의 `npx expo start`에 연결해 코드 수정이 바로 반영. 개발용

## 삼성 '보안위험 자동차단'(Auto Blocker) 주의
- 켜져 있으면 **USB 명령(adb)과 Play 스토어 밖 APK 설치가 막힌다** → 테스트 동안만 끄기: 설정 → 보안 및 개인정보 보호 → 보안위험 자동차단
- 설치가 끝난 앱의 실행·모델 로딩·로컬 저장은 영향 없음 (외부 통신·권한 우회가 필요 없는 구조)
- 일반 사용자 배포는 Play 스토어(내부 테스트 트랙 포함)로 하면 켜진 상태에서도 설치됨

## 한 번에 설치: `install_preview.bat` (preview, Expo 계정·서버 불필요)
1. 휴대폰: (삼성) 보안위험 자동차단 끄기 → 설정 → 휴대전화 정보 → 빌드번호 7번 탭 → 개발자 옵션 → **USB 디버깅** 켜기 → PC에 USB 연결 후 허용
2. PC: **Android Studio** 설치(처음 1회, SDK·JDK 포함) + Node.js
3. `C:\HIS2`에서 `git pull` 후 `install_preview.bat` 더블클릭
   - npm install → `expo prebuild`(android 폴더 생성) → `gradlew assembleRelease`(로컬 빌드, 처음 10분+) → `dist\his-preview.apk` → USB 설치 → 모델 파일 복사 여부 질문
   - 서명: 디버그 키(테스트용). EAS 빌드와 서명이 달라 서로 바꿔 설치하면 기존 앱 삭제 필요
4. 옵션
   - `install_preview.bat install`: 빌드 생략, `dist\his-preview.apk`만 다시 설치
   - `install_preview.bat eas`: Android Studio 없을 때 EAS 클라우드 빌드(Expo 계정 필요, 10~40분)
5. adb가 없으면 APK 파일 위치를 알려줌 → 휴대폰으로 옮겨 열어 설치

## 개발용 빌드 (development)

### 방법 A: EAS 클라우드 빌드 (Android Studio 불필요)
```powershell
cd C:\HIS2
git pull
npm install
npx eas-cli@latest login            # Expo 계정 (무료)
npx eas-cli@latest init             # 처음 1회: 프로젝트 연결
npx eas-cli@latest build -p android --profile development
```
- 빌드가 끝나면 APK 다운로드 링크/QR이 나옴 → 휴대폰에서 열어 설치 (출처를 알 수 없는 앱 설치 허용 필요)
- 무료 플랜은 대기열 때문에 수십 분 걸릴 수 있음

### 방법 B: 로컬 빌드 (Android Studio 설치 필요)
```powershell
npm install
npx expo run:android --device       # 휴대폰 USB 연결 + USB 디버깅 켜기
```

### 앱 실행 (development만)
```powershell
npx expo start --dev-client
```
- PC와 휴대폰을 같은 Wi-Fi에 연결 → 설치한 HIS 앱에서 PC 서버 선택(또는 QR)
- 코드 수정은 다시 빌드할 필요 없이 바로 반영됨. 네이티브 패키지를 추가했을 때만 재빌드

## 모델 넣기 (4.6GB)
1. PC의 `C:\HIS2\audition\models\gemma-4-E4B-it-Q4_K_M.gguf`를 휴대폰 `Download` 폴더에 복사 (`install_preview.bat`이 물어봄)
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
