#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
初始化数据库：建表 + 导入种子数据。
用法：python backend/init_db.py [--reset]
    --reset  先删除旧库再重建（会丢失所有交易）
"""

import os
import sqlite3
import sys

BASE_DIR = os.path.dirname(os.path.abspath(__file__))   # 02-代码/backend
ROOT_DIR = os.path.dirname(os.path.dirname(BASE_DIR))   # 工作区根
CONTRACT_DIR = os.path.join(ROOT_DIR, "03-契约与数据")
DB_DIR = os.path.join(BASE_DIR, "data")
DB_PATH = os.environ.get("PALMPAY_DB", os.path.join(DB_DIR, "palmpay.db"))
SCHEMA = os.path.join(CONTRACT_DIR, "schema.sql")
SEED = os.path.join(CONTRACT_DIR, "seed.sql")


def main():
    if "--reset" in sys.argv and os.path.exists(DB_PATH):
        os.remove(DB_PATH)
        print("已删除旧库：%s" % DB_PATH)

    if not os.path.exists(SCHEMA):
        print("找不到建表脚本：%s" % SCHEMA)
        raise SystemExit(1)

    os.makedirs(DB_DIR, exist_ok=True)

    conn = sqlite3.connect(DB_PATH)
    with open(SCHEMA, "r", encoding="utf-8") as f:
        conn.executescript(f.read())
    if os.path.exists(SEED):
        with open(SEED, "r", encoding="utf-8") as f:
            conn.executescript(f.read())
    # 标记为 v2 schema，migrate_v2.py 据此跳过（避免重复把种子时间 +8 小时）
    conn.execute("PRAGMA user_version = 2")
    conn.commit()

    counts = {}
    for table in ("account", "merchant", "txn", "audit_log"):
        counts[table] = conn.execute("SELECT COUNT(*) FROM %s" % table).fetchone()[0]
    conn.close()

    print("数据库就绪：%s" % DB_PATH)
    for k, v in counts.items():
        print("  %-9s %d 行" % (k, v))
    print("下一步：python backend/app.py")


if __name__ == "__main__":
    main()
