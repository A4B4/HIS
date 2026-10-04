# Android 기기 테스트

llama.rn은 네이티브 모듈이라 **Expo Go로는 안 된다.** 두 가지 빌드가 있다.
- **preview**: 앱만 설치하면 혼자 동작 (PC 서버 불필요). 일반 테스트용
- **development**: PC의 `npx expo start`에 연결해 코드 수정이 바로 반영. 개발용

## 한 번에 설치: `install_preview.bat` (preview)
1. 휴대폰: 설정 → 휴대전화 정보 → 빌드번호 7번 탭 → 개발자 옵션 → **USB 디버깅** 켜기 → PC에 USB 연결 후 허용
2. `C:\HIS2\install_preview.bat` 더블클릭
   - 패키지 설치 → Expo 로그인(처음 1회) → EAS 프로젝트 연결(처음 1회) → 클라우드 빌드(10~40분) → APK 다운로드(`dist\his-preview.apk`) → USB로 설치 → 모델 파일 복사 여부 질문
   - 처음 빌드 때 "Generate a new Android Keystore?"에 **Y**
   - `install_preview.bat skip`: 빌드 생략, 마지막으로 완료된 빌드만 다시 설치
3. adb가 없으면 APK 파일 위치와 다운로드 링크를 알려줌 → 휴대폰에서 열어 설치
4. 처음 실행 후 `app.json`에 `projectId`가 추가됨 → `git commit` & `git push` 해두면 다음부터 충돌 없음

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
