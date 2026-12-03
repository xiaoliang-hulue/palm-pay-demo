#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
一键启动 · 掌静脉刷掌支付演示环境
==================================
拉起四样东西，任一失败都会给出可操作的提示，不会黑窗一闪：

    1. 业务后端     http://127.0.0.1:5080   (Python 标准库)
    2. 管理端静态   http://127.0.0.1:5081   (web 目录)
    3. 浏览器       自动打开管理端登录页
    4. 收银端       PalmEnrollDemo.exe（消费者大屏）

按 Ctrl+C 或直接关掉本窗口，四个进程会全部退出（Windows Job Object 兜底）。

用法：双击根目录「启动演示.bat」，或 python launcher.py
"""

import ctypes
import os
import socket
import subprocess
import sys
import time
import webbrowser
from ctypes import wintypes

ROOT = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.join(ROOT, "02-代码", "backend")
WEB_DIR = os.path.join(ROOT, "02-代码", "web")
EXE = os.path.join(ROOT, "02-代码", "device", "PalmEnrollDemo", "bin", "Debug", "PalmEnrollDemo.exe")
DB = os.path.join(BACKEND_DIR, "data", "palmpay.db")

API_PORT = 5080
WEB_PORT = 5081
ADMIN_URL = "http://127.0.0.1:%d/admin/index.html" % WEB_PORT

CREATE_NEW_PROCESS_GROUP = 0x00000200
CREATE_NO_WINDOW = 0x08000000

procs = []


# ============================ 控制台输出 ============================

def say(msg=""):
    print(msg, flush=True)


def ok(msg):
    print("  [OK]   " + msg, flush=True)


def warn(msg):
    print("  [注意] " + msg, flush=True)


def bad(msg):
    print("  [失败] " + msg, flush=True)


def hr():
    say("-" * 60)


# ============================ Job Object ============================

class JOBOBJECT_BASIC_LIMIT_INFORMATION(ctypes.Structure):
    _fields_ = [
        ("PerProcessUserTimeLimit", wintypes.LARGE_INTEGER),
        ("PerJobUserTimeLimit", wintypes.LARGE_INTEGER),
        ("LimitFlags", wintypes.DWORD),
        ("MinimumWorkingSetSize", ctypes.c_size_t),
        ("MaximumWorkingSetSize", ctypes.c_size_t),
        ("ActiveProcessLimit", wintypes.DWORD),
        ("Affinity", ctypes.c_void_p),
        ("PriorityClass", wintypes.DWORD),
        ("SchedulingClass", wintypes.DWORD),
    ]


class IO_COUNTERS(ctypes.Structure):
    _fields_ = [
        ("ReadOperationCount", ctypes.c_ulonglong),
        ("WriteOperationCount", ctypes.c_ulonglong),
        ("OtherOperationCount", ctypes.c_ulonglong),
        ("ReadTransferCount", ctypes.c_ulonglong),
        ("WriteTransferCount", ctypes.c_ulonglong),
        ("OtherTransferCount", ctypes.c_ulonglong),
    ]


class JOBOBJECT_EXTENDED_LIMIT_INFORMATION(ctypes.Structure):
    _fields_ = [
        ("BasicLimitInformation", JOBOBJECT_BASIC_LIMIT_INFORMATION),
        ("IoInfo", IO_COUNTERS),
        ("ProcessMemoryLimit", ctypes.c_size_t),
        ("JobMemoryLimit", ctypes.c_size_t),
        ("PeakProcessMemoryUsed", ctypes.c_size_t),
        ("PeakJobMemoryUsed", ctypes.c_size_t),
    ]


JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE = 0x00002000
JobObjectExtendedLimitInformation = 9


def create_job_object():
    """父进程退出（包括被强杀）时，Job 内所有子进程一起结束。"""
    try:
        k32 = ctypes.windll.kernel32
        job = k32.CreateJobObjectW(None, None)
        if not job:
            return None
        info = JOBOBJECT_EXTENDED_LIMIT_INFORMATION()
        info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        k32.SetInformationJobObject(job, JobObjectExtendedLimitInformation,
                                    ctypes.byref(info), ctypes.sizeof(info))
        return job
    except Exception:
        return None


def assign_to_job(job, proc):
    if not job:
        return
    try:
        ctypes.windll.kernel32.AssignProcessToJobObject(job, int(proc._handle))
    except Exception:
        pass


# ============================ 环境自检 ============================

def port_in_use(port):
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(0.5)
    try:
        return s.connect_ex(("127.0.0.1", port)) == 0
    finally:
        s.close()


def check_python():
    v = sys.version_info
    if v.major == 3 and v.minor >= 7:
        ok("Python %d.%d.%d" % (v.major, v.minor, v.micro))
        return True
    bad("Python 版本过低（需要 3.7+），当前 %d.%d" % (v.major, v.minor))
    return False


def _typelib_ocx_path(guid):
    """这两个 GUID 是 TypeLib 的，注册在 HKCR\\TypeLib\\{guid}\\<ver>\\0\\win32。"""
    import winreg
    base = "TypeLib\\" + guid
    try:
        key = winreg.OpenKey(winreg.HKEY_CLASSES_ROOT, base)
    except OSError:
        return None
    try:
        count = winreg.QueryInfoKey(key)[0]
        versions = [winreg.EnumKey(key, i) for i in range(count)]
    finally:
        winreg.CloseKey(key)

    for ver in versions:
        for arch in ("win32",):
            try:
                k = winreg.OpenKey(winreg.HKEY_CLASSES_ROOT,
                                   "%s\\%s\\0\\%s" % (base, ver, arch))
                path = winreg.QueryValueEx(k, "")[0]
                winreg.CloseKey(k)
                if path:
                    return path
            except OSError:
                continue
    return None


def check_ocx():
    """两个 OCX 是否已注册，且注册表指向的 ocx 文件还在。"""
    guids = {
        "注册控件": "{D2E87ED5-0354-47D4-BE6F-2EE2F88ABE30}",
        "识别控件": "{FF17D0D2-657B-4510-A4DA-2BF75E54975E}",
    }
    missing = []
    for name, guid in guids.items():
        path = _typelib_ocx_path(guid)
        if not path or not os.path.exists(path):
            missing.append(name)

    if not missing:
        ok("OCX 控件已注册")
        return True

    bad("OCX 未注册或路径已失效：%s" % "、".join(missing))
    say("         修复：右键 02-代码\\device\\PalmEnrollDemo\\RegOcx.bat → 以管理员身份运行")
    return False


def check_webview2():
    base = r"C:\Program Files (x86)\Microsoft\EdgeWebView\Application"
    if os.path.isdir(base) and any(os.path.isdir(os.path.join(base, d)) for d in os.listdir(base)):
        ok("WebView2 Runtime 已安装")
        return True
    warn("未检测到 WebView2 Runtime，收银端界面可能无法显示")
    say("         下载：https://developer.microsoft.com/microsoft-edge/webview2/")
    return False


def check_exe():
    if os.path.exists(EXE):
        ok("收银端程序就绪")
        return True
    bad("找不到收银端程序：%s" % EXE)
    say("         修复：用 VS 打开 02-代码/device/PalmEnrollDemo.sln，平台选 x86 后 F5 生成一次")
    return False


def check_db():
    if os.path.exists(DB):
        ok("演示数据库就绪")
        return True
    warn("数据库不存在，将自动初始化（余额恢复为 50 元）")
    r = subprocess.run([sys.executable, os.path.join(BACKEND_DIR, "init_db.py")],
                       cwd=BACKEND_DIR, capture_output=True, text=True)
    if r.returncode == 0:
        ok("数据库已初始化")
        return True
    bad("数据库初始化失败：" + (r.stderr or r.stdout).strip()[:200])
    return False


def run_selfcheck():
    hr()
    say(" 环境自检")
    hr()
    fatal = False

    if not check_python():
        fatal = True
    if not check_ocx():
        fatal = True
    if not check_webview2():
        warn("（不阻塞启动，但界面可能异常）")
    if not check_exe():
        fatal = True
    if not check_db():
        fatal = True

    if port_in_use(API_PORT):
        warn("端口 %d 已被占用 —— 将复用已有后端，不重复启动" % API_PORT)
    if port_in_use(WEB_PORT):
        warn("端口 %d 已被占用 —— 将复用已有静态服务" % WEB_PORT)
    return not fatal


# ============================ 启动 ============================

def spawn(name, cmd, cwd, job):
    try:
        p = subprocess.Popen(cmd, cwd=cwd, creationflags=CREATE_NEW_PROCESS_GROUP)
        assign_to_job(job, p)
        procs.append((name, p))
        ok("%s 已启动（PID %d）" % (name, p.pid))
        return p
    except Exception as e:
        bad("%s 启动失败：%s" % (name, e))
        return None


def wait_backend(timeout=20):
    import urllib.request
    start = time.time()
    while time.time() - start < timeout:
        try:
            with urllib.request.urlopen("http://127.0.0.1:%d/api/health" % API_PORT, timeout=1) as r:
                if r.status == 200:
                    return True
        except Exception:
            time.sleep(0.4)
    return False


def main():
    say("")
    say("=" * 60)
    say("   掌静脉刷掌支付 · 演示环境一键启动")
    say("=" * 60)

    if not run_selfcheck():
        hr()
        bad("自检未通过，已终止启动。请按上面提示修复后重试。")
        say("")
        return 1

    job = create_job_object()

    hr()
    say(" 启动服务")
    hr()

    # 1) 后端
    if not port_in_use(API_PORT):
        spawn("业务后端", [sys.executable, os.path.join(BACKEND_DIR, "app.py")], BACKEND_DIR, job)
    else:
        ok("业务后端已在运行（复用）")

    if not wait_backend():
        bad("后端 20 秒内未就绪，请检查 02-代码/backend/app.py 输出")
        return 1
    ok("后端健康检查通过（http://127.0.0.1:%d/api/health）" % API_PORT)

    # 2) 管理端静态服务
    if not port_in_use(WEB_PORT):
        spawn("管理端静态服务", [sys.executable, "-m", "http.server", str(WEB_PORT)], WEB_DIR, job)
        time.sleep(0.8)
    else:
        ok("管理端静态服务已在运行（复用）")

    # 3) 浏览器
    ok("打开管理端：%s" % ADMIN_URL)
    webbrowser.open(ADMIN_URL)

    # 4) 收银端
    time.sleep(0.5)
    spawn("收银端（消费者大屏）", [EXE], os.path.dirname(EXE), job)

    hr()
    say(" 全部就绪")
    hr()
    say("  管理端   %s   （admin / 123456）" % ADMIN_URL)
    say("  收银端   已弹出窗口，F2 切换操作台")
    say("  后端     http://127.0.0.1:%d/api/health" % API_PORT)
    say("")
    say("  按 Ctrl+C 或直接关闭本窗口，三个进程会一起停止。")
    say("")

    try:
        while True:
            time.sleep(1)
            for name, p in list(procs):
                if p.poll() is not None:
                    warn("%s 已退出（返回码 %s）" % (name, p.returncode))
                    procs.remove((name, p))
            if not procs:
                say("所有子进程已退出，启动器结束。")
                break
    except KeyboardInterrupt:
        say("")
        say("正在停止所有进程…")
    finally:
        for name, p in procs:
            try:
                if p.poll() is None:
                    p.terminate()
                    say("  已停止：%s" % name)
            except Exception:
                pass
        time.sleep(0.6)
        for name, p in procs:
            try:
                if p.poll() is None:
                    p.kill()
            except Exception:
                pass
        say("已全部停止。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
