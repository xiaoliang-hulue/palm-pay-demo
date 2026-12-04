#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""无硬件冒烟测试：验证 v3 后端接口闭环（含 D-016/D-017/D-019）。

用法：python backend/smoke_test.py
自动创建临时数据库、拉起 app.py、跑完关闭；不修改仓库内任何数据。
"""
import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("SMOKE_PORT", "5180"))
BASE = "http://127.0.0.1:%d" % PORT
DB = os.path.join(tempfile.gettempdir(), "palmpay_smoke_%d.db" % PORT)
results = []


def call(method, path, body=None, token=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.status, json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode("utf-8"))


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print("%s %-38s %s" % ("PASS" if ok else "FAIL", name, detail))


def main():
    env = dict(os.environ, PALMPAY_DB=DB, PALMPAY_PORT=str(PORT))
    for f in (DB, DB + "-journal"):
        if os.path.exists(f):
            os.remove(f)
    init = subprocess.run([sys.executable, os.path.join(HERE, "init_db.py")],
                          env=env, capture_output=True, text=True)
    if init.returncode != 0:
        print(init.stdout, init.stderr)
        return 1
    proc = subprocess.Popen([sys.executable, os.path.join(HERE, "app.py")],
                            env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(40):
            try:
                call("GET", "/api/health")
                break
            except Exception:
                time.sleep(0.15)

        code, r = call("GET", "/api/health")
        check("health", code == 200 and r.get("data", {}).get("status") == "ok")

        # D-016: 建户不带 token
        uid = "Usmoke001"
        code, r = call("POST", "/api/accounts",
                       {"uid": uid, "name": "冒烟用户", "init_balance_cents": 5000})
        check("D-016 建户免鉴权", code == 200 and r.get("code") == 0, str(r.get("msg")))

        # D-017: template_key 留空
        code, r = call("GET", "/api/accounts/" + uid)
        check("D-017 template_key 可空", code == 200 and r["data"]["template_key"] is None)

        # 登录 + 两个列表接口
        code, r = call("POST", "/api/auth/login", {"username": "admin", "password": "123456"})
        token = r.get("data", {}).get("token") if code == 200 else None
        check("管理员登录", bool(token))
        if token:
            code, r = call("GET", "/api/accounts", token=token)
            check("GET /api/accounts", code == 200 and "items" in r.get("data", {}))
            code, r = call("GET", "/api/merchants", token=token)
            check("GET /api/merchants", code == 200 and "items" in r.get("data", {}))

        # D-018: enroll 回填 uid + 模板键
        code, r = call("POST", "/api/enroll",
                       {"template_key": uid, "feature_md5": "smoke-md5", "uid": uid})
        check("D-018 enroll 带 uid 回填", code == 200 and r.get("data", {}).get("bound") is True)
        code, r = call("GET", "/api/accounts/by-template/" + uid)
        check("按模板键反查账户", code == 200 and r["data"]["uid"] == uid)

        # D-019: /api/frame 内存帧
        frame = "data:image/jpeg;base64,/9j/4AAQSkZJRg=="
        code, r = call("POST", "/api/frame", {"image_base64": frame})
        check("POST /api/frame", code == 200 and r.get("code") == 0)
        code, r = call("GET", "/api/frame")
        d = r.get("data", {})
        check("GET /api/frame", code == 200 and d.get("image_base64") == frame
              and isinstance(d.get("age_ms"), int), "age_ms=%s" % d.get("age_ms"))

        # 支付闭环 + 幂等
        code, r = call("POST", "/api/pay", {"template_key": uid, "merchant_id": "m001",
                                             "amount_cents": 1200, "txn_id": "Tsmoke001"})
        check("刷掌支付", code == 200 and r["data"]["balance_after_cents"] == 3800)
        code, r = call("POST", "/api/pay", {"template_key": uid, "merchant_id": "m001",
                                             "amount_cents": 1200, "txn_id": "Tsmoke001"})
        check("txn_id 幂等", code == 409 and r.get("code") == 1005)
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()

    passed = sum(1 for _, ok, _ in results if ok)
    print("\n%d/%d passed" % (passed, len(results)))
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())
