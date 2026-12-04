#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
掌静脉刷掌支付演示系统 · 业务后端
================================
纯 Python 标准库实现（http.server + sqlite3），零第三方依赖。
契约见项目根目录 api/openapi.yaml，表结构见 db/schema.sql。

启动：
    python backend/app.py
    默认 http://127.0.0.1:5080

环境变量：
    PALMPAY_PORT          端口，默认 5080
    PALMPAY_DB            数据库文件，默认 backend/data/palmpay.db
    PALMPAY_LIMIT_CENTS   单笔限额（分），默认 10000（100 元）
"""

import json
import os
import re
import sqlite3
import threading
import uuid
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get("PALMPAY_DB", os.path.join(BASE_DIR, "data", "palmpay.db"))
HOST = os.environ.get("PALMPAY_HOST", "127.0.0.1")
PORT = int(os.environ.get("PALMPAY_PORT", "5080"))
SINGLE_LIMIT_CENTS = int(os.environ.get("PALMPAY_LIMIT_CENTS", "10000"))

ADMIN_USER = "admin"
ADMIN_PASS = "123456"

# D-008 鉴权收敛：教学演示，token 不加密，仅作角色区分。
# 登录后签发的 token 存内存（重启后需重新登录）。
# 公开接口（收银端，无需登录）：/api/pay、/api/enroll、
#   /api/accounts/by-template/*、POST /api/accounts（D-016：屏上注册）、
#   POST /api/frame、GET /api/frame、/api/health、/api/auth/login。
# 受保护接口（后台，需 Bearer token）：
#   GET /api/accounts（D-015 列表）、POST /api/accounts/{uid}/disable、
#   GET /api/txn、GET /api/stats、GET /api/merchants（D-015 列表）、
#   POST /api/merchants、GET /api/config。
TOKENS = set()
_TOKENS_LOCK = threading.Lock()

# D-019a：最新采集帧（内存存，不落库；POST /api/frame 写入，GET /api/frame 读取）。
_LATEST_FRAME = None   # {"image_base64": str, "captured_at": str, "captured_ts": float}
_FRAME_LOCK = threading.Lock()


def issue_token():
    t = "demo-" + uuid.uuid4().hex[:20]
    with _TOKENS_LOCK:
        TOKENS.add(t)
    return t


def valid_token(t):
    if not t:
        return False
    with _TOKENS_LOCK:
        return t in TOKENS


# ============================ 基础工具 ============================

def now_local():
    """本地时间字符串（与演示时区一致，便于前台展示）。"""
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def connect():
    if not os.path.exists(DB_PATH):
        raise RuntimeError("数据库不存在，请先运行：python backend/init_db.py")
    conn = sqlite3.connect(DB_PATH, timeout=5)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


class ApiError(Exception):
    """业务异常：code 为契约错误码，http 为 HTTP 状态码。"""

    def __init__(self, code, msg, http=400):
        super().__init__(msg)
        self.code = code
        self.msg = msg
        self.http = http


def account_dict(row):
    return {
        "uid": row["uid"],
        "name": row["name"],
        "template_key": row["template_key"],
        "balance_cents": row["balance_cents"],
        "status": row["status"],
        "created_at": row["created_at"],
    }


def merchant_dict(row):
    return {
        "merchant_id": row["merchant_id"],
        "name": row["name"],
        "balance_cents": row["balance_cents"],
        "partition_id": row["partition_id"],
        "status": row["status"],
    }


def txn_dict(row):
    return {
        "txn_id": row["txn_id"],
        "uid": row["uid"],
        "merchant_id": row["merchant_id"],
        "amount_cents": row["amount_cents"],
        "status": row["status"],
        "feature_md5": row["feature_md5"],
        "terminal_id": row["terminal_id"],
        "created_at": row["created_at"],
    }


def need_str(body, key):
    v = body.get(key)
    if not isinstance(v, str) or not v.strip():
        raise ApiError(2001, "参数缺失或为空：%s" % key, 400)
    return v.strip()


def opt_int(body, key, default=0, minimum=0):
    if key not in body or body.get(key) is None:
        return default
    v = body.get(key)
    if isinstance(v, bool) or not isinstance(v, int):
        raise ApiError(2001, "参数类型错误：%s 必须为整数" % key, 400)
    if v < minimum:
        raise ApiError(2001, "参数越界：%s 不得小于 %d" % (key, minimum), 400)
    return v


def norm_range(value, is_to=False):
    """D-006：把查询参数 from/to 归一化为 YYYY-MM-DD HH:MM:SS（19 字符本地时间），
    与库内 created_at 格式一致，避免按字符串比较漏单。
      - 仅日期 YYYY-MM-DD：from 补 00:00:00，to 补 23:59:59
      - ISO 含 T / 时区后缀：替换 T 为空格并截断到 19 字符
    """
    if not value:
        return value
    v = value.strip()
    if len(v) == 10:
        return v + (" 23:59:59" if is_to else " 00:00:00")
    v = v.replace("T", " ")
    if len(v) > 19:
        v = v[:19]
    return v


def record_failed_txn(conn, txn_id, uid, merchant_id, amount, code,
                      feature_md5, terminal_id):
    """D-005：写入一条失败流水并提交（不改余额、不改商户余额）。
    调用方必须已通过 txn_id 幂等校验，避免重复落库。"""
    conn.execute(
        "INSERT INTO txn(txn_id, uid, merchant_id, amount_cents, status, feature_md5, "
        "terminal_id, remark, created_at) VALUES(?,?,?,?,'FAILED',?,?,?,?)",
        (txn_id, uid, merchant_id, amount, feature_md5, terminal_id,
         str(code), now_local()),
    )
    conn.commit()


def put_frame(body):
    """D-019a：写入最新采集帧到内存（收银端调用）。"""
    global _LATEST_FRAME
    img = need_str(body, "image_base64")
    captured_at = body.get("captured_at") or now_local()
    if not isinstance(captured_at, str) or not captured_at.strip():
        captured_at = now_local()
    ts = datetime.now().timestamp()
    with _FRAME_LOCK:
        _LATEST_FRAME = {
            "image_base64": img,
            "captured_at": captured_at,
            "captured_ts": ts,
        }
    return {"ok": True, "captured_at": captured_at}


def get_frame_data():
    """D-019a：读取最新采集帧（大屏轮询）。返回 age_ms 或 null。"""
    with _FRAME_LOCK:
        frame = _LATEST_FRAME
    if frame is None:
        return {"image_base64": None, "captured_at": None, "age_ms": None}
    age_ms = int((datetime.now().timestamp() - frame["captured_ts"]) * 1000)
    return {
        "image_base64": frame["image_base64"],
        "captured_at": frame["captured_at"],
        "age_ms": age_ms,
    }


def list_accounts(query):
    """D-015：账户列表（后台），分页 + keyword 模糊匹配 uid/name/template_key。"""
    where, args = [], []
    keyword = query.get("keyword")
    if keyword:
        kw = "%" + keyword.strip() + "%"
        where.append("(uid LIKE ? OR name LIKE ? OR template_key LIKE ?)")
        args.extend([kw, kw, kw])

    try:
        page = max(1, int(query.get("page", 1)))
        size = min(100, max(1, int(query.get("size", 50))))
    except ValueError:
        raise ApiError(2001, "page/size 必须为整数", 400)

    clause = (" WHERE " + " AND ".join(where)) if where else ""
    conn = connect()
    try:
        total = conn.execute("SELECT COUNT(*) FROM account" + clause, args).fetchone()[0]
        rows = conn.execute(
            "SELECT * FROM account" + clause +
            " ORDER BY created_at DESC, uid LIMIT ? OFFSET ?",
            args + [size, (page - 1) * size],
        ).fetchall()
        return {
            "total": total,
            "page": page,
            "size": size,
            "items": [account_dict(r) for r in rows],
        }
    finally:
        conn.close()


def list_merchants(query):
    """D-015：商户列表（后台），分页。"""
    try:
        page = max(1, int(query.get("page", 1)))
        size = min(100, max(1, int(query.get("size", 50))))
    except ValueError:
        raise ApiError(2001, "page/size 必须为整数", 400)

    conn = connect()
    try:
        total = conn.execute("SELECT COUNT(*) FROM merchant").fetchone()[0]
        rows = conn.execute(
            "SELECT * FROM merchant ORDER BY merchant_id ASC LIMIT ? OFFSET ?",
            [size, (page - 1) * size],
        ).fetchall()
        return {
            "total": total,
            "page": page,
            "size": size,
            "items": [merchant_dict(r) for r in rows],
        }
    finally:
        conn.close()


# ============================ 业务逻辑 ============================

def do_login(body):
    username = need_str(body, "username")
    password = need_str(body, "password")
    if username != ADMIN_USER or password != ADMIN_PASS:
        raise ApiError(2001, "用户名或密码错误", 400)
    return {"token": issue_token(), "role": "ADMIN"}


def create_account(body):
    uid = need_str(body, "uid")
    name = need_str(body, "name")
    # D-003：template_key 改为可选，不填时存 NULL，后续刷掌 enroll 回填
    tk = body.get("template_key")
    template_key = tk.strip() if isinstance(tk, str) and tk.strip() else None
    init_balance = opt_int(body, "init_balance_cents", 0, 0)

    conn = connect()
    try:
        if template_key is not None and conn.execute(
            "SELECT 1 FROM account WHERE template_key=?", (template_key,)
        ).fetchone():
            raise ApiError(2001, "template_key 已被占用：%s" % template_key, 409)
        conn.execute(
            "INSERT INTO account(uid, name, template_key, balance_cents, status, created_at, updated_at) "
            "VALUES(?,?,?,?,'ACTIVE',?,?)",
            (uid, name, template_key, init_balance, now_local(), now_local()),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM account WHERE uid=?", (uid,)).fetchone()
        return account_dict(row)
    except sqlite3.IntegrityError:
        raise ApiError(2001, "账户已存在（uid 或 template_key 重复）", 409)
    finally:
        conn.close()


def get_account(uid):
    conn = connect()
    try:
        row = conn.execute("SELECT * FROM account WHERE uid=?", (uid,)).fetchone()
        if row is None:
            raise ApiError(1001, "账户不存在：%s" % uid, 404)
        return account_dict(row)
    finally:
        conn.close()


def get_account_by_template(template_key):
    conn = connect()
    try:
        row = conn.execute(
            "SELECT * FROM account WHERE template_key=?", (template_key,)
        ).fetchone()
        if row is None:
            raise ApiError(1001, "该掌静脉模板未绑定账户：%s" % template_key, 404)
        return account_dict(row)
    finally:
        conn.close()


def disable_account(uid):
    conn = connect()
    try:
        cur = conn.execute(
            "UPDATE account SET status='DISABLED', updated_at=? WHERE uid=?",
            (now_local(), uid),
        )
        if cur.rowcount == 0:
            raise ApiError(1001, "账户不存在：%s" % uid, 404)
        conn.execute(
            "INSERT INTO audit_log(actor, action, target, detail, created_at) VALUES(?,?,?,?,?)",
            ("admin", "DISABLE", uid, None, now_local()),
        )
        conn.commit()
        return {"uid": uid, "status": "DISABLED"}
    finally:
        conn.close()


def enroll(body):
    template_key = need_str(body, "template_key")
    feature_md5 = need_str(body, "feature_md5")
    terminal_id = body.get("terminal_id")
    # D-003：若传了 uid，则执行「先开户后刷掌」的绑定回填；
    #        否则兼容旧流程（账户已带 template_key，按模板键查账户写审计）。
    bind_uid = body.get("uid")
    bind_uid = bind_uid.strip() if isinstance(bind_uid, str) and bind_uid.strip() else None

    conn = connect()
    try:
        if bind_uid is not None:
            acc = conn.execute("SELECT * FROM account WHERE uid=?", (bind_uid,)).fetchone()
            if acc is None:
                raise ApiError(1001, "账户不存在：%s" % bind_uid, 404)
            occ = conn.execute(
                "SELECT uid FROM account WHERE template_key=?", (template_key,)
            ).fetchone()
            if occ is not None and occ["uid"] != bind_uid:
                raise ApiError(2001, "template_key 已被其他账户占用：%s" % template_key, 409)
            if acc["template_key"] is not None and acc["template_key"] != template_key:
                raise ApiError(2001, "该账户已绑定其他模板：%s" % acc["template_key"], 409)
            conn.execute(
                "UPDATE account SET template_key=?, updated_at=? WHERE uid=?",
                (template_key, now_local(), bind_uid),
            )
            conn.execute(
                "INSERT INTO audit_log(actor, action, target, detail, created_at) VALUES(?,?,?,?,?)",
                (
                    terminal_id or "POS",
                    "ENROLL",
                    template_key,
                    json.dumps({"uid": bind_uid, "feature_md5": feature_md5},
                               ensure_ascii=False),
                    now_local(),
                ),
            )
            conn.commit()
            return {"template_key": template_key, "uid": bind_uid,
                    "feature_md5": feature_md5, "bound": True}

        row = conn.execute(
            "SELECT * FROM account WHERE template_key=?", (template_key,)
        ).fetchone()
        if row is None:
            raise ApiError(1001, "template_key 对应的账户不存在：%s" % template_key, 404)
        conn.execute(
            "INSERT INTO audit_log(actor, action, target, detail, created_at) VALUES(?,?,?,?,?)",
            (
                terminal_id or "POS",
                "ENROLL",
                template_key,
                json.dumps({"feature_md5": feature_md5}, ensure_ascii=False),
                now_local(),
            ),
        )
        conn.commit()
        return {"template_key": template_key, "uid": row["uid"], "feature_md5": feature_md5}
    finally:
        conn.close()


def pay(body):
    """刷掌支付：幂等 + 事务扣款 + 失败流水落库（D-005）。"""
    template_key = need_str(body, "template_key")
    merchant_id = need_str(body, "merchant_id")
    txn_id = need_str(body, "txn_id")
    amount = body.get("amount_cents")
    if isinstance(amount, bool) or not isinstance(amount, int) or amount <= 0:
        raise ApiError(2001, "amount_cents 必须为正整数（单位：分）", 400)
    feature_md5 = body.get("feature_md5")
    terminal_id = body.get("terminal_id")

    conn = connect()
    try:
        conn.execute("BEGIN IMMEDIATE")  # 先拿写锁，避免并发超扣

        # 1) 幂等：同一 txn_id 只生效一次（D-005：必须在写失败流水之前判断）
        if conn.execute("SELECT 1 FROM txn WHERE txn_id=?", (txn_id,)).fetchone():
            conn.rollback()
            raise ApiError(1005, "重复交易（txn_id 已存在）", 409)

        # 2) 商户存在性（先校验，保证失败流水的 merchant_id 满足外键）
        mer = conn.execute(
            "SELECT * FROM merchant WHERE merchant_id=?", (merchant_id,)
        ).fetchone()
        if mer is None:
            conn.rollback()
            raise ApiError(2001, "商户不存在：%s" % merchant_id, 400)

        # 3) 账户校验：失败落库（uid 未识别时为 NULL）
        acc = conn.execute(
            "SELECT * FROM account WHERE template_key=?", (template_key,)
        ).fetchone()
        if acc is None:
            record_failed_txn(conn, txn_id, None, merchant_id, amount, 1001,
                              feature_md5, terminal_id)
            raise ApiError(1001, "未识别到用户（template_key 未绑定账户）", 404)
        if acc["status"] != "ACTIVE":
            record_failed_txn(conn, txn_id, acc["uid"], merchant_id, amount, 1004,
                              feature_md5, terminal_id)
            raise ApiError(1004, "账户已停用", 422)

        # 4) 限额：失败落库
        if amount > SINGLE_LIMIT_CENTS:
            record_failed_txn(conn, txn_id, acc["uid"], merchant_id, amount, 1003,
                              feature_md5, terminal_id)
            raise ApiError(1003, "超过单笔限额（%d 分）" % SINGLE_LIMIT_CENTS, 422)

        # 5) 商户状态：失败落库
        if mer["status"] != "ACTIVE":
            record_failed_txn(conn, txn_id, acc["uid"], merchant_id, amount, 1004,
                              feature_md5, terminal_id)
            raise ApiError(1004, "商户已停用", 422)

        # 6) 条件扣款：余额不足时影响行数为 0 → 失败落库
        cur = conn.execute(
            "UPDATE account SET balance_cents = balance_cents - ?, updated_at = ? "
            "WHERE uid=? AND balance_cents >= ?",
            (amount, now_local(), acc["uid"], amount),
        )
        if cur.rowcount == 0:
            record_failed_txn(conn, txn_id, acc["uid"], merchant_id, amount, 1002,
                              feature_md5, terminal_id)
            raise ApiError(1002, "余额不足", 422)

        conn.execute(
            "UPDATE merchant SET balance_cents = balance_cents + ? WHERE merchant_id=?",
            (amount, merchant_id),
        )
        conn.execute(
            "INSERT INTO txn(txn_id, uid, merchant_id, amount_cents, status, feature_md5, "
            "terminal_id, remark, created_at) VALUES(?,?,?,?,'SUCCESS',?,?,?,?)",
            (txn_id, acc["uid"], merchant_id, amount, feature_md5, terminal_id, None, now_local()),
        )
        balance_after = conn.execute(
            "SELECT balance_cents FROM account WHERE uid=?", (acc["uid"],)
        ).fetchone()["balance_cents"]
        conn.commit()

        return {
            "txn_id": txn_id,
            "uid": acc["uid"],
            "name": acc["name"],
            "amount_cents": amount,
            "balance_after_cents": balance_after,
            "status": "SUCCESS",
        }
    except sqlite3.IntegrityError:
        conn.rollback()
        raise ApiError(1005, "重复交易（txn_id 已存在）", 409)
    finally:
        conn.close()


def create_merchant(body):
    merchant_id = need_str(body, "merchant_id")
    name = need_str(body, "name")
    partition_id = opt_int(body, "partition_id", 0, 0)

    conn = connect()
    try:
        conn.execute(
            "INSERT INTO merchant(merchant_id, name, balance_cents, partition_id, status, created_at) "
            "VALUES(?,?,0,?,'ACTIVE',?)",
            (merchant_id, name, partition_id, now_local()),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM merchant WHERE merchant_id=?", (merchant_id,)
        ).fetchone()
        return merchant_dict(row)
    except sqlite3.IntegrityError:
        raise ApiError(2001, "商户已存在：%s" % merchant_id, 409)
    finally:
        conn.close()


def list_txn(query):
    where, args = [], []
    if query.get("uid"):
        where.append("uid = ?")
        args.append(query["uid"])
    if query.get("merchant_id"):
        where.append("merchant_id = ?")
        args.append(query["merchant_id"])
    if query.get("from"):
        where.append("created_at >= ?")
        args.append(norm_range(query["from"], False))
    if query.get("to"):
        where.append("created_at <= ?")
        args.append(norm_range(query["to"], True))

    try:
        page = max(1, int(query.get("page", 1)))
        size = min(100, max(1, int(query.get("size", 20))))
    except ValueError:
        raise ApiError(2001, "page/size 必须为整数", 400)

    clause = (" WHERE " + " AND ".join(where)) if where else ""
    conn = connect()
    try:
        total = conn.execute("SELECT COUNT(*) FROM txn" + clause, args).fetchone()[0]
        rows = conn.execute(
            "SELECT * FROM txn" + clause + " ORDER BY created_at DESC, txn_id DESC LIMIT ? OFFSET ?",
            args + [size, (page - 1) * size],
        ).fetchall()
        return {
            "total": total,
            "page": page,
            "size": size,
            "items": [txn_dict(r) for r in rows],
        }
    finally:
        conn.close()


def get_stats(query):
    where, args = [], []
    if query.get("merchant_id"):
        where.append("merchant_id = ?")
        args.append(query["merchant_id"])
    if query.get("from"):
        where.append("created_at >= ?")
        args.append(norm_range(query["from"], False))
    if query.get("to"):
        where.append("created_at <= ?")
        args.append(norm_range(query["to"], True))
    clause = (" WHERE " + " AND ".join(where)) if where else ""

    conn = connect()
    try:
        row = conn.execute(
            "SELECT COUNT(*)                                            AS total_count, "
            "       SUM(CASE WHEN status='SUCCESS' THEN 1 ELSE 0 END)   AS success_count, "
            "       SUM(CASE WHEN status='FAILED'  THEN 1 ELSE 0 END)   AS failed_count, "
            "       SUM(CASE WHEN status='SUCCESS' THEN amount_cents ELSE 0 END) AS total_amount_cents "
            "FROM txn" + clause,
            args,
        ).fetchone()

        daily = conn.execute(
            "SELECT substr(created_at,1,10)                              AS stat_date, "
            "       COUNT(*)                                             AS txn_count, "
            "       SUM(CASE WHEN status='SUCCESS' THEN 1 ELSE 0 END)    AS success_count, "
            "       SUM(CASE WHEN status='FAILED'  THEN 1 ELSE 0 END)    AS failed_count, "
            "       SUM(CASE WHEN status='SUCCESS' THEN amount_cents ELSE 0 END) AS success_amount_cents "
            "FROM txn" + clause + " GROUP BY substr(created_at,1,10) ORDER BY stat_date",
            args,
        ).fetchall()

        total = row["total_count"] or 0
        success = row["success_count"] or 0
        return {
            "total_amount_cents": row["total_amount_cents"] or 0,
            "total_count": total,
            "success_count": success,
            "failed_count": row["failed_count"] or 0,
            "success_rate": round(success / total, 4) if total else 0.0,
            "daily": [
                {
                    "stat_date": d["stat_date"],
                    "txn_count": d["txn_count"],
                    "success_count": d["success_count"],
                    "failed_count": d["failed_count"],
                    "success_amount_cents": d["success_amount_cents"] or 0,
                }
                for d in daily
            ],
        }
    finally:
        conn.close()


# ============================ HTTP 层 ============================

class Handler(BaseHTTPRequestHandler):
    server_version = "PalmPay/1.0"

    # --- 统一响应 ---
    def _send(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False, default=str).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()
        self.wfile.write(body)

    def _ok(self, data=None, msg="success"):
        self._send(200, {"code": 0, "msg": msg, "data": data})

    def _fail(self, err):
        self._send(err.http, {"code": err.code, "msg": err.msg, "data": None})

    def _body(self):
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length else b""
        if not raw:
            return {}
        try:
            data = json.loads(raw.decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            raise ApiError(2001, "请求体不是合法 JSON", 400)
        if not isinstance(data, dict):
            raise ApiError(2001, "请求体必须为 JSON 对象", 400)
        return data

    # --- D-008 鉴权 ---
    def _auth_token(self):
        h = self.headers.get("Authorization") or ""
        if h.startswith("Bearer "):
            return h[7:].strip()
        return None

    def _require_auth(self):
        if not valid_token(self._auth_token()):
            raise ApiError(4010, "未授权：请先登录获取 token", 401)

    # --- 路由 ---
    def do_OPTIONS(self):
        self._send(204, {})

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path.rstrip("/") or "/"
        query = {k: v[0] for k, v in parse_qs(parsed.query).items()}
        try:
            if path == "/api/health":
                return self._ok({"status": "ok", "limit_cents": SINGLE_LIMIT_CENTS})
            if path == "/api/config":
                self._require_auth()
                return self._ok({"limit_cents": SINGLE_LIMIT_CENTS, "port": PORT})
            # D-019a：大屏轮询最新采集帧（免鉴权）
            if path == "/api/frame":
                return self._ok(get_frame_data())
            # D-015：账户列表（后台，需鉴权）— 必须在 /api/accounts/{uid} 之前
            if path == "/api/accounts":
                self._require_auth()
                return self._ok(list_accounts(query))
            m = re.fullmatch(r"/api/accounts/by-template/(.+)", path)
            if m:
                return self._ok(get_account_by_template(m.group(1)))
            m = re.fullmatch(r"/api/accounts/([^/]+)", path)
            if m:
                return self._ok(get_account(m.group(1)))
            if path == "/api/txn":
                self._require_auth()
                return self._ok(list_txn(query))
            if path == "/api/stats":
                self._require_auth()
                return self._ok(get_stats(query))
            # D-015：商户列表（后台，需鉴权）
            if path == "/api/merchants":
                self._require_auth()
                return self._ok(list_merchants(query))
            raise ApiError(2001, "接口不存在：GET %s" % path, 404)
        except ApiError as e:
            self._fail(e)
        except Exception as e:  # noqa: BLE001
            self._fail(ApiError(5000, "服务异常：%s" % e, 500))

    def do_POST(self):
        path = urlparse(self.path).path.rstrip("/") or "/"
        try:
            body = self._body()
            if path == "/api/auth/login":
                return self._ok(do_login(body))
            # D-016：POST /api/accounts 免鉴权（屏上注册，收银端直接调用）
            if path == "/api/accounts":
                return self._ok(create_account(body))
            # D-019a：收银端上传采集帧到内存（免鉴权）
            if path == "/api/frame":
                return self._ok(put_frame(body))
            m = re.fullmatch(r"/api/accounts/([^/]+)/disable", path)
            if m:
                self._require_auth()
                return self._ok(disable_account(m.group(1)))
            if path == "/api/enroll":
                return self._ok(enroll(body))
            if path == "/api/pay":
                return self._ok(pay(body))
            if path == "/api/merchants":
                self._require_auth()
                return self._ok(create_merchant(body))
            raise ApiError(2001, "接口不存在：POST %s" % path, 404)
        except ApiError as e:
            self._fail(e)
        except Exception as e:  # noqa: BLE001
            self._fail(ApiError(5000, "服务异常：%s" % e, 500))

    def log_message(self, fmt, *args):
        print("[%s] %s" % (datetime.now().strftime("%H:%M:%S"), fmt % args))


def main():
    if not os.path.exists(DB_PATH):
        print("数据库不存在：%s" % DB_PATH)
        print("请先运行：python backend/init_db.py")
        raise SystemExit(1)

    httpd = ThreadingHTTPServer((HOST, PORT), Handler)
    print("=" * 56)
    print(" 掌静脉支付 · 业务后端已启动")
    print(" 地址：http://%s:%d" % (HOST, PORT))
    print(" 数据库：%s" % DB_PATH)
    print(" 单笔限额：%d 分（%.2f 元）" % (SINGLE_LIMIT_CENTS, SINGLE_LIMIT_CENTS / 100))
    print(" 健康检查：GET /api/health")
    print("=" * 56)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止")


if __name__ == "__main__":
    main()
