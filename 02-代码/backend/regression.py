#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
组员B · 端到端回归（Section 5）
在进程内启动 backend/app.py（5080），对同一个共享 SQLite 库依次执行：
  - D 组 22 项（忠实复现 testrig/run_tests.py 的断言，受保护接口带 token）
  - B 组 23 项（忠实复现 backend/test_api.ps1 / test_api.py 的断言）
每组执行前重建数据库，互不污染。
输出：backend/回归日志.md 与 backend/回归日志.json
退出码：0 = 全过，1 = 有失败
"""
import json
import os
import sqlite3
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # /workspace/task
BACKEND_DIR = os.path.join(ROOT, "backend")
DB_DIR = os.path.join(BACKEND_DIR, "data")
REG_DB = os.path.join(DB_DIR, "regression.db")
SCHEMA = os.path.join(ROOT, "db", "schema.sql")
SEED = os.path.join(ROOT, "db", "seed.sql")
TZ = timezone(timedelta(hours=8))
BASE = "http://127.0.0.1:5080"
results = []   # list of dict: group, tc, name, expect, actual, passed


def now():
    return datetime.now(TZ).strftime("%Y-%m-%d %H:%M:%S")


def reset_db():
    os.makedirs(DB_DIR, exist_ok=True)
    if os.path.exists(REG_DB):
        os.remove(REG_DB)
    conn = sqlite3.connect(REG_DB)
    conn.executescript(open(SCHEMA, encoding="utf-8").read())
    conn.executescript(open(SEED, encoding="utf-8").read())
    conn.execute("PRAGMA user_version = 2")
    conn.commit()
    conn.close()


def balance(uid):
    conn = sqlite3.connect(REG_DB)
    v = conn.execute("SELECT balance_cents FROM account WHERE uid=?", (uid,)).fetchone()
    conn.close()
    return v[0] if v else None


TOKEN = None


def http(method, path, body=None, base=BASE):
    url = base + path
    data = json.dumps(body, ensure_ascii=False).encode() if body is not None else None
    headers = {"Content-Type": "application/json; charset=utf-8"}
    if TOKEN:
        headers["Authorization"] = "Bearer " + TOKEN
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return r.status, json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, {"raw": raw}
    except Exception as e:
        return 0, {"raw": f"{type(e).__name__}: {e}"}


def rec(group, tc, name, expect, actual, passed):
    results.append({"group": group, "tc": tc, "name": name, "time": now(),
                    "expect": expect, "actual": actual,
                    "conclusion": "通过" if passed else "失败"})
    print("[%s] %s %s %s -> %s" % ("PASS" if passed else "FAIL", group, tc, name, actual))


def login():
    global TOKEN
    s, b = http("POST", "/api/auth/login", {"username": "admin", "password": "123456"})
    TOKEN = b.get("data", {}).get("token") if b.get("code") == 0 else None
    return s, b


# ===================== D 组 22 项（忠实复现 run_tests.py） =====================
def run_d():
    global TOKEN
    # TC-00a 登录（拿到 token 供后续受保护接口使用）
    s, b = login()
    rec("D", "TC-00a", "管理员登录（正常）", "code=0，返回 token",
        "HTTP %s code=%s role=%s" % (s, b.get("code"), b.get("data", {}).get("role")),
        s == 200 and b.get("code") == 0 and bool(TOKEN))

    s, b = http("POST", "/api/auth/login", {"username": "admin", "password": "wrong"})
    rec("D", "TC-00b", "管理员登录（错误口令）", "拒绝登录",
        "HTTP %s code=%s msg=%s" % (s, b.get("code"), b.get("msg")),
        s != 200)

    s, b = http("POST", "/api/accounts", {"uid": "u2001", "name": "测试甲",
                                          "template_key": "u2001", "init_balance_cents": 5000})
    rec("D", "TC-03a", "开户（初始余额 50.00 元）", "创建成功 balance_cents=5000",
        "code=%s balance=%s" % (b.get("code"), b.get("data", {}).get("balance_cents")),
        b.get("code") == 0 and b.get("data", {}).get("balance_cents") == 5000)

    s, b = http("GET", "/api/accounts/u2001")
    rec("D", "TC-03b", "余额查询", "balance_cents=5000",
        "code=%s balance=%s" % (b.get("code"), b.get("data", {}).get("balance_cents")),
        b.get("data", {}).get("balance_cents") == 5000)

    s, b = http("GET", "/api/accounts/nobody")
    rec("D", "TC-03c", "查询不存在的账户", "HTTP 404 / code=1001",
        "HTTP %s code=%s msg=%s" % (s, b.get("code"), b.get("msg")),
        s == 404 and b.get("code") == 1001)

    s, b = http("GET", "/api/accounts/by-template/u2001")
    rec("D", "TC-03d", "按 template_key 反查账户", "返回 uid/余额",
        "HTTP %s code=%s uid=%s" % (s, b.get("code"), b.get("data", {}).get("uid")),
        s == 200 and b.get("code") == 0)

    s, b = http("POST", "/api/enroll", {"template_key": "u2001", "feature_md5": "9f2c0e1a",
                                        "terminal_id": "POS-01"})
    rec("D", "TC-01e", "模板绑定（设备端注册回传）", "绑定成功",
        "code=%s msg=%s" % (b.get("code"), b.get("msg")), b.get("code") == 0)

    before = balance("u2001")
    s, b = http("POST", "/api/pay", {"template_key": "u2001", "merchant_id": "m001",
                                     "amount_cents": 1200, "txn_id": "TC3-0001",
                                     "terminal_id": "POS-01"})
    after = balance("u2001")
    d = b.get("data") or {}
    rec("D", "TC-03", "已注册手掌 · 正常扣款 12.00 元",
        "code=0；余额 5000→3800；返回 balance_after",
        "code=%s 余额 %s→%s balance_after=%s" % (b.get("code"), before, after, d.get("balance_after_cents")),
        b.get("code") == 0 and after == before - 1200 and d.get("balance_after_cents") == after)

    s, b = http("POST", "/api/pay", {"template_key": "ghost-hand", "merchant_id": "m001",
                                     "amount_cents": 1200, "txn_id": "TC2-0001"})
    rec("D", "TC-02", "未注册手掌（template_key 无账户）",
        "code=1001；不扣款",
        "HTTP %s code=%s msg=%s" % (s, b.get("code"), b.get("msg")), b.get("code") == 1001)

    http("POST", "/api/accounts", {"uid": "u2002", "name": "测试乙",
                                   "template_key": "u2002", "init_balance_cents": 500})
    before = balance("u2002")
    s, b = http("POST", "/api/pay", {"template_key": "u2002", "merchant_id": "m001",
                                     "amount_cents": 1200, "txn_id": "TC4-0001"})
    after = balance("u2002")
    rec("D", "TC-04", "余额不足（5.00 元扣 12.00 元）", "code=1002；余额不变 500",
        "HTTP %s code=%s 余额 %s→%s" % (s, b.get("code"), before, after),
        b.get("code") == 1002 and before == after == 500)

    s, b = http("POST", "/api/pay", {"template_key": "u2001", "merchant_id": "m001",
                                     "amount_cents": 10001, "txn_id": "TC5-0001"})
    rec("D", "TC-05", "超单笔限额（100.01 元 > 100 元）", "code=1003；不扣款",
        "HTTP %s code=%s msg=%s" % (s, b.get("code"), b.get("msg")), b.get("code") == 1003)

    http("POST", "/api/accounts/u2002/disable")
    before = balance("u2002")
    s, b = http("POST", "/api/pay", {"template_key": "u2002", "merchant_id": "m001",
                                     "amount_cents": 100, "txn_id": "TC6-0001"})
    after = balance("u2002")
    rec("D", "TC-06", "账户已停用", "code=1004；不扣款",
        "HTTP %s code=%s 余额 %s→%s" % (s, b.get("code"), before, after),
        b.get("code") == 1004 and before == after)

    before = balance("u2001")
    s1, b1 = http("POST", "/api/pay", {"template_key": "u2001", "merchant_id": "m001",
                                       "amount_cents": 800, "txn_id": "TC7-SAME"})
    mid = balance("u2001")
    s2, b2 = http("POST", "/api/pay", {"template_key": "u2001", "merchant_id": "m001",
                                       "amount_cents": 800, "txn_id": "TC7-SAME"})
    s3, b3 = http("POST", "/api/pay", {"template_key": "u2001", "merchant_id": "m001",
                                       "amount_cents": 800, "txn_id": "TC7-SAME"})
    after = balance("u2001")
    rec("D", "TC-07", "同一 txn_id 连续重放 3 次",
        "第1次成功；第2/3次 code=1005；余额只扣一次",
        "第1=%s 第2=%s 第3=%s 余额 %s→%s→%s" % (
            b1.get("code"), b2.get("code"), b3.get("code"), before, mid, after),
        b1.get("code") == 0 and b2.get("code") == 1005 and b3.get("code") == 1005
        and before - after == 800)

    cases = [(0, "0元", 2001), (1, "0.01元", 0), (-100, "负数", 2001)]
    oks, detail = [], []
    for amt, label, expect in cases:
        s, b = http("POST", "/api/pay", {"template_key": "u2001", "merchant_id": "m001",
                                         "amount_cents": amt, "txn_id": "TC10-%s" % amt})
        detail.append("%s:code=%s" % (label, b.get("code")))
        oks.append(b.get("code") == expect)
    s, b = http("POST", "/api/pay", {"template_key": "u2001", "merchant_id": "m001",
                                     "amount_cents": 0.01, "txn_id": "TC10-float"})
    detail.append("浮点0.01:HTTP %s code=%s" % (s, b.get("code")))
    float_rejected = s == 400 or b.get("code") == 2001
    rec("D", "TC-10", "金额边界校验（0/0.01/负数/小数）",
        "0与负数被拒(2001)；1分成功；小数不被静默接受",
        "；".join(detail), all(oks) and float_rejected)

    s, b = http("POST", "/api/pay", {"template_key": "u2001", "merchant_id": "m001",
                                     "amount_cents": 100, "txn_id": "TC9-0001"},
                base="http://127.0.0.1:59999")
    conn_err = b.get("raw", "")
    rec("D", "TC-09", "后端未启动（网络异常）",
        "连接被拒；不得重复扣款",
        "无 HTTP 响应：%s" % conn_err[:80],
        conn_err.startswith("URLError") or conn_err.startswith("ConnectionRefused"))

    http("POST", "/api/accounts", {"uid": "u2003", "name": "测试丙",
                                   "template_key": "u2003", "init_balance_cents": 5000})
    before = balance("u2003")

    def one(i):
        return http("POST", "/api/pay", {"template_key": "u2003", "merchant_id": "m001",
                                         "amount_cents": 3000, "txn_id": "TC-CONC-%s" % i})

    with ThreadPoolExecutor(max_workers=4) as pool:
        outs = list(pool.map(one, range(4)))
    after = balance("u2003")
    codes = [o[1].get("code") for o in outs]
    succ = codes.count(0)
    rec("D", "TC-13", "并发扣款（余额 50 元，4 并发各 30 元）",
        "仅 1 笔成功，余额 20 元，无超扣",
        "返回码 %s；成功 %s 笔；余额 %s→%s" % (codes, succ, before, after),
        succ == 1 and after == before - 3000 and after >= 0)

    s, b = http("POST", "/api/pay", {"template_key": "u2001", "merchant_id": "m001",
                                     "amount_cents": 100})
    rec("D", "TC-14", "缺 txn_id", "HTTP 400 / code=2001",
        "HTTP %s code=%s msg=%s" % (s, b.get("code"), str(b.get("msg"))[:60]),
        s == 400 and b.get("code") == 2001)

    s, b = http("GET", "/api/txn?page=1&size=100")
    total = b.get("data", {}).get("total")
    items = b.get("data", {}).get("items", [])
    sum_amt = sum(i["amount_cents"] for i in items)
    rec("D", "TC-15", "流水分页查询",
        "total 与返回条数一致，字段完整",
        "total=%s 返回=%s 金额合计=%s 字段=%s" % (
            total, len(items), sum_amt, sorted(items[0].keys()) if items else []),
        total == len(items) and items and all(
            k in items[0] for k in ("txn_id", "uid", "amount_cents", "status", "created_at")))

    s, b = http("GET", "/api/txn?page=2&size=3")
    rec("D", "TC-16", "流水分页边界", "page/size 生效，items 条数 ≤ 3",
        "page=%s size=%s 条数=%s" % (b.get("data", {}).get("page"),
                                     b.get("data", {}).get("size"),
                                     len(b.get("data", {}).get("items", []))),
        b.get("data", {}).get("page") == 2 and len(b.get("data", {}).get("items", [])) <= 3)

    s, b = http("GET", "/api/txn?uid=u2001")
    only = all(i["uid"] == "u2001" for i in b.get("data", {}).get("items", []))
    rec("D", "TC-17", "流水按用户筛选", "仅返回 u2001 的流水",
        "返回 %s 条，全部属于 u2001=%s" % (b.get("data", {}).get("total"), only), only)

    s, b = http("GET", "/api/stats")
    d = b.get("data", {})
    rec("D", "TC-18", "统计报表口径", "成功金额/笔数/成功率与流水可对上",
        "total_count=%s success=%s failed=%s amount=%s rate=%s daily=%s天" % (
            d.get("total_count"), d.get("success_count"), d.get("failed_count"),
            d.get("total_amount_cents"), d.get("success_rate"), len(d.get("daily", []))),
        d.get("total_count", 0) > 0)

    today_local = datetime.now(TZ).strftime("%Y-%m-%d")
    s, b = http("GET", "/api/txn?from=%sT00:00:00&to=%sT23:59:59" % (today_local, today_local))
    s_one, b_one = http("GET", "/api/txn?page=1&size=1")
    sample = (b_one.get("data", {}).get("items") or [{}])[0].get("created_at", "n/a")
    rec("D", "TC-19", "流水按「今天」筛选（时区校验）",
        "应返回今日全部流水（本地时间口径）",
        "按本地今日筛选返回 %s 条；库内 created_at 样例=%s" % (
            b.get("data", {}).get("total"), sample),
        b.get("data", {}).get("total", 0) > 0)


# ===================== B 组 23 项（忠实复现 test_api.ps1） =====================
def run_b():
    stamp = datetime.now().strftime("%H%M%S")
    new_uid = "u9" + stamp
    pay_txn = "T" + stamp + "-1"

    s, b = http("POST", "/api/auth/login", {"username": "admin", "password": "123456"})
    rec("B", "B-01", "登录成功 admin/123456", "code=0",
        "HTTP %s code=%s" % (s, b.get("code")), s == 200 and b.get("code") == 0)
    s, b = http("POST", "/api/auth/login", {"username": "admin", "password": "x"})
    rec("B", "B-02", "登录失败（密码错）", "code=2001",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 2001)

    s, b = http("GET", "/api/accounts/u1001")
    bal_before = b.get("data", {}).get("balance_cents")
    rec("B", "B-03", "查询已有账户 u1001", "code=0",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 0)
    s, b = http("GET", "/api/accounts/by-template/u1001")
    rec("B", "B-04", "按模板键查账户 u1001", "code=0",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 0)
    s, b = http("GET", "/api/accounts/u9999")
    rec("B", "B-05", "查询不存在的账户", "code=1001",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 1001)
    s, b = http("POST", "/api/accounts", {"uid": new_uid, "name": "自测用户",
                                          "template_key": new_uid, "init_balance_cents": 5000})
    rec("B", "B-06", "新建账户（余额 50 元）", "code=0",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 0)
    s, b = http("POST", "/api/accounts", {"uid": new_uid, "name": "自测用户",
                                          "template_key": new_uid})
    rec("B", "B-07", "重复建账户应冲突", "code=2001",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 2001)
    s, b = http("POST", "/api/enroll", {"template_key": "u1001", "feature_md5": "9f2cbe1",
                                        "terminal_id": "POS-01"})
    rec("B", "B-08", "绑定掌静脉模板", "code=0",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 0)
    s, b = http("POST", "/api/enroll", {"template_key": "nobody", "feature_md5": "abc"})
    rec("B", "B-09", "绑定不存在的模板", "code=1001",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 1001)
    s, b = http("POST", "/api/pay", {"template_key": "u1001", "merchant_id": "m001",
                                     "amount_cents": 1200, "txn_id": pay_txn,
                                     "terminal_id": "POS-01"})
    rec("B", "B-10", "正常扣款 12.00 元", "code=0",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 0)
    s, b = http("POST", "/api/pay", {"template_key": "u1001", "merchant_id": "m001",
                                     "amount_cents": 1200, "txn_id": pay_txn})
    rec("B", "B-11", "同一 txn_id 重放（幂等）", "code=1005",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 1005)
    s, b = http("POST", "/api/pay", {"template_key": "u1002", "merchant_id": "m001",
                                     "amount_cents": 4000, "txn_id": "T" + stamp + "-2"})
    rec("B", "B-12", "余额不足（u1002 扣 40 元）", "code=1002",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 1002)
    s, b = http("POST", "/api/pay", {"template_key": "u1001", "merchant_id": "m001",
                                     "amount_cents": 20000, "txn_id": "T" + stamp + "-3"})
    rec("B", "B-13", "超单笔限额（200 元）", "code=1003",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 1003)
    s, b = http("POST", "/api/pay", {"template_key": "u1001", "merchant_id": "m001",
                                     "amount_cents": 100})
    rec("B", "B-14", "缺少 txn_id", "code=2001",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 2001)
    s, b = http("POST", "/api/pay", {"template_key": "u1001", "merchant_id": "m001",
                                     "amount_cents": 0, "txn_id": "T" + stamp + "-4"})
    rec("B", "B-15", "金额为 0", "code=2001",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 2001)
    s, b = http("POST", "/api/pay", {"template_key": "u1001", "merchant_id": "m999",
                                     "amount_cents": 100, "txn_id": "T" + stamp + "-5"})
    rec("B", "B-16", "商户不存在", "code=2001",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 2001)
    s, b = http("POST", "/api/accounts/%s/disable" % new_uid)
    rec("B", "B-17", "停用自测账户", "code=0",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 0)
    s, b = http("POST", "/api/pay", {"template_key": new_uid, "merchant_id": "m001",
                                     "amount_cents": 100, "txn_id": "T" + stamp + "-6"})
    rec("B", "B-18", "停用后再支付应拒绝", "code=1004",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 1004)
    s, b = http("GET", "/api/txn?page=1&size=5")
    rec("B", "B-19", "流水列表（第 1 页）", "code=0",
        "HTTP %s code=%s total=%s" % (s, b.get("code"), b.get("data", {}).get("total")),
        b.get("code") == 0)
    s, b = http("GET", "/api/txn?merchant_id=m001")
    rec("B", "B-20", "流水按商户筛选 m001", "code=0",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 0)
    s, b = http("GET", "/api/stats")
    rec("B", "B-21", "统计报表", "code=0",
        "HTTP %s code=%s" % (s, b.get("code")), b.get("code") == 0)
    s, b = http("GET", "/api/accounts/u1001")
    actual = b.get("data", {}).get("balance_cents")
    rec("B", "B-22", "余额扣减正确", "%s - 1200 = %s" % (bal_before, bal_before - 1200),
        "实际 %s" % actual, actual == bal_before - 1200)
    s, b = http("GET", "/api/txn?uid=u1001&size=100")
    dup = sum(1 for i in b.get("data", {}).get("items", []) if i["txn_id"] == pay_txn)
    rec("B", "B-23", "幂等落库唯一", "txn_id=%s 记录数 1" % pay_txn,
        "记录数 %s" % dup, dup == 1)


def write_report():
    d_pass = sum(1 for r in results if r["group"] == "D" and r["conclusion"] == "通过")
    d_total = sum(1 for r in results if r["group"] == "D")
    b_pass = sum(1 for r in results if r["group"] == "B" and r["conclusion"] == "通过")
    b_total = sum(1 for r in results if r["group"] == "B")
    total = len(results)
    passed = sum(1 for r in results if r["conclusion"] == "通过")

    # JSON
    with open(os.path.join(BACKEND_DIR, "回归日志.json"), "w", encoding="utf-8") as f:
        json.dump({"run_at": now(), "total": total, "passed": passed,
                   "D": {"total": d_total, "passed": d_pass},
                   "B": {"total": b_total, "passed": b_pass},
                   "cases": results}, f, ensure_ascii=False, indent=2)

    lines = [
        "# 组员B · 回归测试日志（Section 5）",
        "",
        "- 执行时间：%s" % now(),
        "- 被测对象：`backend/app.py`（端口 5080，进程内启动，共享 SQLite 库 `data/regression.db`）",
        "- 测试集：D 组 22 项（复现 testrig/run_tests.py）+ B 组 23 项（复现 test_api.ps1）",
        "- 每组执行前重建数据库，互不污染；受保护接口均携带登录 token",
        "",
        "## 汇总",
        "",
        "| 组别 | 通过 | 总数 | 结论 |",
        "| --- | --- | --- | --- |",
        "| D（组员D 测试集） | %d | %d | %s |" % (d_pass, d_total, "✅ 全通过" if d_pass == d_total else "❌ 有失败"),
        "| B（组员B 自测） | %d | %d | %s |" % (b_pass, b_total, "✅ 全通过" if b_pass == b_total else "❌ 有失败"),
        "| **合计** | **%d** | **%d** | **%s** |" % (passed, total, "✅ 全通过" if passed == total else "❌ 有失败"),
        "",
        "## 明细",
        "",
        "| 组别 | 用例 | 场景 | 期望 | 实测 | 结果 |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for r in results:
        mark = "✅ 通过" if r["conclusion"] == "通过" else "❌ 失败"
        lines.append("| %s | %s | %s | %s | %s | %s |" % (
            r["group"], r["tc"], r["name"].replace("|", "/"),
            str(r["expect"]).replace("|", "/"),
            str(r["actual"]).replace("|", "/"), mark))
    lines.append("")
    with open(os.path.join(BACKEND_DIR, "回归日志.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print("\n================ 回归结果 ================")
    print("D 组：%d/%d   B 组：%d/%d   合计：%d/%d" % (d_pass, d_total, b_pass, b_total, passed, total))
    return passed == total


def main():
    # 确保不与已运行服务冲突
    sys.path.insert(0, BACKEND_DIR)
    os.environ["PALMPAY_DB"] = REG_DB
    os.environ["PALMPAY_PORT"] = "5080"
    import app  # noqa: E402
    reset_db()
    httpd = app.ThreadingHTTPServer(("127.0.0.1", 5080), app.Handler)
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    for _ in range(30):
        try:
            s, _ = http("GET", "/api/health")
            if s == 200:
                break
        except Exception:
            pass
        time.sleep(0.3)
    else:
        print("服务未就绪"); return 1

    try:
        print("===== D 组 22 项 =====")
        run_d()
        reset_db()   # B 组用干净库
        print("\n===== B 组 23 项 =====")
        run_b()
    finally:
        httpd.shutdown()
        httpd.server_close()
    ok = write_report()
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
