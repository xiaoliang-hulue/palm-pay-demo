#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
数据库迁移 v2（D-005 / D-006 / D-003）
=====================================
对已存在的旧库做一次性升级，使后续版本可用：
  1. D-006：所有时间列统一为本地时间 YYYY-MM-DD HH:MM:SS（19 字符）
       - 旧 schema 默认值 datetime('now') 写的是 UTC（19 字符）→ +8 小时转本地
       - 业务层曾写入的 ISO（25 字符，含 +08:00）→ 截断为 19 字符
  2. D-003：account.template_key 去掉 NOT NULL（先开户后刷掌绑定）
  3. D-005：txn.uid 去掉 NOT NULL（未识别用户 1001 的失败流水 uid 为空）
  4. 移除旧的 updated_at 触发器（它用 datetime('now') 写 UTC）

用法：
    python backend/migrate_v2.py            # 升级默认库 backend/data/palmpay.db
    PALMPAY_DB=/path/to/x.db python backend/migrate_v2.py

幂等：已迁移的列不会重复加 8 小时（仅 <= 当前 UTC 的 19 字符值才被当作 UTC 转换）；
      已是可空的列不会重建表。
"""
import os
import sqlite3
from datetime import datetime, timedelta, timezone

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.environ.get("PALMPAY_DB", os.path.join(BASE_DIR, "data", "palmpay.db"))

TIME_COLS = [
    ("account", "created_at"),
    ("account", "updated_at"),
    ("merchant", "created_at"),
    ("txn", "created_at"),
    ("audit_log", "created_at"),
]


def col_notnull(conn, table, col):
    for r in conn.execute("PRAGMA table_info(%s)" % table):
        if r[1] == col:
            return bool(r[3])  # notnull
    return False


def normalize_time_value(v):
    """返回归一化后的 19 字符本地时间；无法识别则原样返回。"""
    if not isinstance(v, str):
        return v
    s = v.strip()
    # 含 T / 时区后缀：先去掉时区，再把 T 换成空格，截断到 19 字符
    if "T" in s or "+" in s or s.endswith("Z"):
        s2 = s.replace("T", " ")
        for sep in ("+", "Z"):
            if sep in s2:
                s2 = s2.split(sep, 1)[0]
        # 形如 2026-11-26 09:00:00+08:00 的负号不在日期里，安全截断
        if len(s2) > 19:
            s2 = s2[:19]
        return s2
    # 19 字符纯时间：旧 schema 写的是 UTC → 加 8 小时（仅当 <= 当前 UTC，避免重复迁移）
    if len(s) == 19:
        try:
            dt = datetime.strptime(s, "%Y-%m-%d %H:%M:%S")
        except ValueError:
            return s
        if dt <= datetime.now(timezone.utc).replace(tzinfo=None):
            dt = dt + timedelta(hours=8)
            return dt.strftime("%Y-%m-%d %H:%M:%S")
        return s
    return s


def normalize_times(conn):
    total = 0
    for table, col in TIME_COLS:
        try:
            rows = conn.execute("SELECT rowid, %s FROM %s" % (col, table)).fetchall()
        except sqlite3.OperationalError:
            continue  # 表/列不存在则跳过
        for rowid, val in rows:
            new = normalize_time_value(val)
            if new != val:
                conn.execute("UPDATE %s SET %s=? WHERE rowid=?" % (table, col),
                             (new, rowid))
                total += 1
    return total


def rebuild_account(conn):
    if not col_notnull(conn, "account", "template_key"):
        return False
    conn.executescript(
        """
        CREATE TABLE account_new (
            uid           TEXT    PRIMARY KEY,
            name          TEXT    NOT NULL,
            template_key  TEXT    UNIQUE,
            balance_cents INTEGER NOT NULL DEFAULT 0 CHECK (balance_cents >= 0),
            status        TEXT    NOT NULL DEFAULT 'ACTIVE'
                          CHECK (status IN ('ACTIVE', 'DISABLED')),
            created_at    TEXT    NOT NULL,
            updated_at    TEXT    NOT NULL
        );
        INSERT INTO account_new SELECT * FROM account;
        DROP TABLE account;
        ALTER TABLE account_new RENAME TO account;
        CREATE INDEX IF NOT EXISTS idx_account_template_key ON account (template_key);
        """
    )
    return True


def rebuild_txn(conn):
    if not col_notnull(conn, "txn", "uid"):
        return False
    conn.executescript(
        """
        CREATE TABLE txn_new (
            txn_id        TEXT    PRIMARY KEY,
            uid           TEXT,
            merchant_id   TEXT    NOT NULL,
            amount_cents  INTEGER NOT NULL CHECK (amount_cents > 0),
            status        TEXT    NOT NULL DEFAULT 'SUCCESS'
                          CHECK (status IN ('SUCCESS', 'FAILED', 'REVERSED')),
            feature_md5   TEXT,
            terminal_id   TEXT,
            remark        TEXT,
            created_at    TEXT    NOT NULL,
            FOREIGN KEY (uid)         REFERENCES account (uid),
            FOREIGN KEY (merchant_id) REFERENCES merchant (merchant_id)
        );
        INSERT INTO txn_new SELECT * FROM txn;
        DROP TABLE txn;
        ALTER TABLE txn_new RENAME TO txn;
        CREATE INDEX IF NOT EXISTS idx_txn_uid        ON txn (uid);
        CREATE INDEX IF NOT EXISTS idx_txn_merchant   ON txn (merchant_id);
        CREATE INDEX IF NOT EXISTS idx_txn_created_at ON txn (created_at);
        """
    )
    return True


def recreate_view(conn):
    conn.executescript(
        """
        DROP VIEW IF EXISTS v_daily_stats;
        CREATE VIEW v_daily_stats AS
        SELECT
            substr(created_at, 1, 10)                         AS stat_date,
            COUNT(*)                                          AS txn_count,
            SUM(CASE WHEN status = 'SUCCESS' THEN amount_cents ELSE 0 END) AS success_amount_cents,
            SUM(CASE WHEN status = 'SUCCESS' THEN 1 ELSE 0 END)            AS success_count,
            SUM(CASE WHEN status = 'FAILED'  THEN 1 ELSE 0 END)            AS failed_count
        FROM txn
        GROUP BY substr(created_at, 1, 10);
        """
    )


def _verify(path):
    conn = sqlite3.connect(path)
    try:
        lens = conn.execute(
            "SELECT length(created_at), count(*) FROM txn GROUP BY length(created_at)"
        ).fetchall()
    finally:
        conn.close()
    print("  txn.created_at 长度分布：%s" % dict(lens))
    if lens and any(L != 19 for L, _ in lens):
        print("  [警告] 仍存在非 19 字符的 created_at，请人工检查")
    else:
        print("  [OK] txn.created_at 全部为 19 字符本地时间")


def main():
    if not os.path.exists(DB_PATH):
        print("数据库不存在：%s" % DB_PATH)
        print("请先运行：python backend/init_db.py  （全新建库无需迁移）")
        raise SystemExit(1)

    # 幂等性：user_version >= 2 表示已完成 v2 迁移，直接跳过，绝不重复加 8 小时
    conn = sqlite3.connect(DB_PATH)
    ver = conn.execute("PRAGMA user_version").fetchone()[0]
    conn.close()
    if ver >= 2:
        print("已是 v2 schema（user_version=%d），跳过迁移：%s" % (ver, DB_PATH))
        _verify(DB_PATH)
        return

    conn = sqlite3.connect(DB_PATH)
    try:
        conn.execute("PRAGMA foreign_keys = OFF")
        # 先删依赖视图/触发器，避免重建 account / txn 时被引用阻塞（末尾会重建视图）
        conn.execute("DROP TRIGGER IF EXISTS trg_account_updated_at")
        conn.execute("DROP VIEW IF EXISTS v_daily_stats")
        did_acc = rebuild_account(conn)
        did_txn = rebuild_txn(conn)
        n = normalize_times(conn)
        recreate_view(conn)
        conn.commit()
        conn.execute("PRAGMA user_version = 2")   # 标记迁移完成，保证幂等
    finally:
        conn.close()

    print("迁移完成：%s" % DB_PATH)
    print("  account.template_key 去 NOT NULL：%s" % ("已重建" if did_acc else "已是可空"))
    print("  txn.uid 去 NOT NULL：%s" % ("已重建" if did_txn else "已是可空"))
    print("  时间字段归一化行数：%d" % n)
    _verify(DB_PATH)


if __name__ == "__main__":
    main()
