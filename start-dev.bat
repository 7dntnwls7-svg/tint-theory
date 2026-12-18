@echo off
chcp 65001 >nul
rem tint theory 개발 실행: API 서버(8000) · 셀카 분석 엔진(8001) · 웹(5173)을 각각 새 창으로 켜고 브라우저를 연다.
rem 셀카 엔진 경로(TINT_SKINTONE_*)는 git에 올라가지 않는 .env에서 읽는다. 창을 닫으면 해당 서버가 꺼진다.
cd /d "%~dp0"
if exist ".env" for /f "usebackq eol=# tokens=1,* delims==" %%a in (".env") do set "%%a=%%b"
start "tint API :8000" cmd /k uv run tint serve
if defined TINT_SKINTONE_RUN (start "tint 셀카 엔진 :8001" cmd /k uv run tint ondevice serve --port 8001) else (echo [안내] .env에 TINT_SKINTONE_* 가 없어 셀카 엔진은 켜지 않습니다.)
rem 처음 받은 저장소면 웹 패키지(node_modules)를 먼저 설치한다.
if not exist "web\node_modules" (pushd web & call npm install & popd)
start "tint 웹 :5173" cmd /k "cd /d web && npx vite"
timeout /t 6 /nobreak >nul
start "" http://localhost:5173
