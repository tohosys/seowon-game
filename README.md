# 서원 게임 No1. 추석 불꽃놀이 - Electron 버전

## 최종 사용자
빌드된 `SeowonGame.exe`만 더블클릭하면 됩니다.
Python은 필요하지 않습니다.

오른쪽 위 달은 장식이며 클릭해도 사진이나 동영상을 열지 않습니다.

## 개발자 PC에서 빌드
Node.js LTS를 설치한 뒤 `build_windows.bat` 실행.
완료 파일: `dist\SeowonGame.exe`

## 개발자 PC에도 아무것도 설치하지 않고 빌드
이 프로젝트를 GitHub 저장소에 올리면 포함된
`.github/workflows/build-windows.yml`이 Windows 서버에서 자동 빌드합니다.
GitHub Actions의 Artifacts에서 `SeowonGame.exe`를 받을 수 있습니다.
