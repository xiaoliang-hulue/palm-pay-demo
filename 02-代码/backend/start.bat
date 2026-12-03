@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ============================================
echo  掌静脉刷掌支付 - 业务后端
echo ============================================

REM D-007 限额配置化：如需改单笔限额，取消下行注释并修改分值（默认 10000 = 100 元）
REM set PALMPAY_LIMIT_CENTS=10000
REM 如需改端口，取消下行注释（契约默认 5080，修改后需同步前端 API_BASE）
REM set PALMPAY_PORT=5080

if not exist "data\palmpay.db" (
    echo 首次启动，正在初始化数据库...
    python init_db.py
    if errorlevel 1 (
        echo 初始化失败：请确认已安装 Python 3 并加入 PATH
        pause
        exit /b 1
    )
)

echo 正在启动服务（Ctrl+C 停止）...
python app.py
pause
