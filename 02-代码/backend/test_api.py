#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
掌静脉支付后端 · 接口自测（Python 版，与 test_api.ps1 的 23 项断言一一对应）
用法：
    python3 backend/test_api.py                  # 默认打 http://127.0.0.1:5080
    python3 backend/test_api.py --base http://127.0.0.1:5081
    python3 backend/test_api.py --no-auth        # 不登录、不带 token（基线用）
退出码：0 = 全过，1 = 有失败
"""
import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime

PASS = 0
FAIL = 0
LAST = None


def http(method, path, body=None, base="http://127.0.0.1:5080", token=None):
    url = base + path
    data = json.dumps(body, ensure_ascii=False).encode("utf-8") if body is not None else None
    headers = {"Content-Type": "application/json; charset=utf-8"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8")
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, {"code": -1, "msg": raw}
    except Exception as e:
        return 0, {"code": -1, "msg": str(e)}


def check(name, result, expect_code):
    global PASS, FAIL, LAST
    code = result[1].get("code")
    ok = (code == expect_code)
    if ok:
        PASS += 1
    else:
        FAIL += 1
    mark = "PASS" if ok else "FAIL"
    print("[%s] %s  (http=%s code=%s | %s)" % (
        mark, name, result[0], code, result[1].get("msg")))
    LAST = result[1]


def login(base):
    s, b = http("POST", "/api/auth/login", {"username": "admin", "password": "123456"}, base=base)
    if s == 200 and b.get("code") == 0:
        return b.get("data", {}).get("token")
    return None


def main():
    global PASS, FAIL, LAST
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:5080")
    ap.add_argument("--no-auth", action="store_true")
    args = ap.parse_args()
    base = args.base

    print("=== 0. 等待服务就绪 ===")
    ready = False
    for _ in range(20):
        h = http("GET", "/api/health", base=base)
        if h[0] == 200:
            ready = True
            break
        time.sleep(0.3)
    if not ready:
        print("服务未启动：请先运行  python backend/app.py")
        return 1
    print("健康检查 OK，单笔限额 %s 分" % h[1].get("data", {}).get("limit_cents"))

    token = None if args.no_auth else login(base)
    if not args.no_auth:
        print("已获取 token：%s" % (token[:12] + "..." if token else "(none)"))

    stamp = datetime.now().strftime("%H%M%S")
    new_uid = "u9" + stamp
    pay_txn = "T" + stamp + "-1"

    def T(method, path, body=None):
        return http(method, path, body, base=base, token=token)

    print("\n=== 1. 登录 ===")
    check("登录成功 admin/123456", http("POST", "/api/auth/login",
          {"username": "admin", "password": "123456"}, base=base), 0)
    check("登录失败（密码错）", http("POST", "/api/auth/login",
          {"username": "admin", "password": "x"}, base=base), 2001)

    print("\n=== 2. 账户 ===")
    check("查询已有账户 u1001", T("GET", "/api/accounts/u1001"), 0)
    bal_before = LAST["data"]["balance_cents"]
    check("按模板键查账户 u1001", T("GET", "/api/accounts/by-template/u1001"), 0)
    check("查询不存在的账户", T("GET", "/api/accounts/u9999"), 1001)
    check("新建账户（余额 50 元）", T("POST", "/api/accounts",
          {"uid": new_uid, "name": "自测用户", "template_key": new_uid, "init_balance_cents": 5000}), 0)
    check("重复建账户应冲突", T("POST", "/api/accounts",
          {"uid": new_uid, "name": "自测用户", "template_key": new_uid}), 2001)

    print("\n=== 3. 注册绑定 ===")
    check("绑定掌静脉模板", T("POST", "/api/enroll",
          {"template_key": "u1001", "feature_md5": "9f2cbe1", "terminal_id": "POS-01"}), 0)
    check("绑定不存在的模板", T("POST", "/api/enroll",
          {"template_key": "nobody", "feature_md5": "abc"}), 1001)

    print("\n=== 4. 支付 ===")
    check("正常扣款 12.00 元", T("POST", "/api/pay",
          {"template_key": "u1001", "merchant_id": "m001", "amount_cents": 1200,
           "txn_id": pay_txn, "terminal_id": "POS-01"}), 0)
    print("        扣款后余额：%s 分（%.2f 元）" % (
        LAST["data"]["balance_after_cents"], LAST["data"]["balance_after_cents"] / 100))
    check("同一 txn_id 重放（幂等）", T("POST", "/api/pay",
          {"template_key": "u1001", "merchant_id": "m001", "amount_cents": 1200, "txn_id": pay_txn}), 1005)
    check("余额不足（u1002 扣 40 元）", T("POST", "/api/pay",
          {"template_key": "u1002", "merchant_id": "m001", "amount_cents": 4000, "txn_id": "T" + stamp + "-2"}), 1002)
    check("超单笔限额（200 元）", T("POST", "/api/pay",
          {"template_key": "u1001", "merchant_id": "m001", "amount_cents": 20000, "txn_id": "T" + stamp + "-3"}), 1003)
    check("缺少 txn_id", T("POST", "/api/pay",
          {"template_key": "u1001", "merchant_id": "m001", "amount_cents": 100}), 2001)
    check("金额为 0", T("POST", "/api/pay",
          {"template_key": "u1001", "merchant_id": "m001", "amount_cents": 0, "txn_id": "T" + stamp + "-4"}), 2001)
    check("商户不存在", T("POST", "/api/pay",
          {"template_key": "u1001", "merchant_id": "m999", "amount_cents": 100, "txn_id": "T" + stamp + "-5"}), 2001)

    print("\n=== 5. 停用账户 ===")
    check("停用自测账户", T("POST", "/api/accounts/%s/disable" % new_uid, {}), 0)
    check("停用后再支付应拒绝", T("POST", "/api/pay",
          {"template_key": new_uid, "merchant_id": "m001", "amount_cents": 100, "txn_id": "T" + stamp + "-6"}), 1004)

    print("\n=== 6. 流水与报表 ===")
    check("流水列表（第 1 页）", T("GET", "/api/txn?page=1&size=5"), 0)
    print("        共 %s 条，本页 %s 条" % (LAST["data"]["total"], len(LAST["data"]["items"])))
    check("流水按商户筛选 m001", T("GET", "/api/txn?merchant_id=m001"), 0)
    check("统计报表", T("GET", "/api/stats"), 0)
    print("        累计 %s 笔 / %.2f 元 / 成功率 %.1f%%" % (
        LAST["data"]["total_count"], LAST["data"]["total_amount_cents"] / 100,
        LAST["data"]["success_rate"] * 100))
    print("        每日统计 %s 天" % len(LAST["data"]["daily"]))

    print("\n=== 7. 事务一致性 ===")
    after = T("GET", "/api/accounts/u1001")[1]["data"]
    expect = bal_before - 1200
    ok_balance = (after["balance_cents"] == expect)
    if ok_balance:
        PASS += 1
    else:
        FAIL += 1
    print("[%s] 余额扣减正确：%s - 1200 = %s，实际 %s" % (
        "PASS" if ok_balance else "FAIL", bal_before, expect, after["balance_cents"]))

    items = T("GET", "/api/txn?uid=u1001&size=100")[1]["data"]["items"]
    dup = sum(1 for i in items if i["txn_id"] == pay_txn)
    ok_txn = (dup == 1)
    if ok_txn:
        PASS += 1
    else:
        FAIL += 1
    print("[%s] 幂等落库唯一：txn_id=%s 记录数 %s" % (
        "PASS" if ok_txn else "FAIL", pay_txn, dup))

    print("\n================ 结果 ================")
    print("通过 %d 项，失败 %d 项" % (PASS, FAIL))
    return 1 if FAIL > 0 else 0


if __name__ == "__main__":
    sys.exit(main())
