-- =============================================================
-- 掌静脉支付演示系统 · 数据库建表脚本（SQLite 版）
-- 说明：
--   1) 金额统一以“分”(*_cents) 为整型存储，避免浮点误差；
--   2) template_key 与 SDK user_name 一致，是生物特征与业务账户的唯一关联键；
--   3) txn_id 全局唯一，配合应用层幂等校验，防止重复扣款；
--   4) 兼容 PostgreSQL 基本可用；MySQL 需将 TEXT 时间字段改为 DATETIME 并调整自增写法。
-- =============================================================

PRAGMA foreign_keys = ON;

-- -------------------------------------------------------------
-- 账户表
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS account (
    uid           TEXT    PRIMARY KEY,                  -- 账户ID（如 u1001）
    name          TEXT    NOT NULL,                     -- 姓名
    template_key  TEXT    UNIQUE,                       -- D-003：可空，先开户后刷掌绑定时回填
    balance_cents INTEGER NOT NULL DEFAULT 0
                  CHECK (balance_cents >= 0),           -- 余额（分），不允许负数
    status        TEXT    NOT NULL DEFAULT 'ACTIVE'
                  CHECK (status IN ('ACTIVE', 'DISABLED')),
    created_at    TEXT    NOT NULL,                     -- D-006：应用层显式写入本地时间
    updated_at    TEXT    NOT NULL                      -- D-006：应用层显式写入本地时间
);

CREATE INDEX IF NOT EXISTS idx_account_template_key ON account (template_key);

-- -------------------------------------------------------------
-- 商户表
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS merchant (
    merchant_id   TEXT    PRIMARY KEY,                  -- 商户ID（如 m001）
    name          TEXT    NOT NULL,                     -- 商户名称
    balance_cents INTEGER NOT NULL DEFAULT 0,           -- 商户累计收款（分）
    partition_id  INTEGER NOT NULL DEFAULT 0,           -- 对应 SDK 分区号
    status        TEXT    NOT NULL DEFAULT 'ACTIVE'
                  CHECK (status IN ('ACTIVE', 'DISABLED')),
    created_at    TEXT    NOT NULL                      -- D-006：应用层显式写入本地时间
);

-- -------------------------------------------------------------
-- 交易流水表
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS txn (
    txn_id        TEXT    PRIMARY KEY,                  -- 交易号（幂等键）
    uid           TEXT,                                 -- D-005：失败流水（未识别用户 1001）允许为空
    merchant_id   TEXT    NOT NULL,                     -- 收款商户
    amount_cents  INTEGER NOT NULL CHECK (amount_cents > 0),
    status        TEXT    NOT NULL DEFAULT 'SUCCESS'
                  CHECK (status IN ('SUCCESS', 'FAILED', 'REVERSED')),
    feature_md5   TEXT,                                 -- 本次采集特征串的 MD5（审计用）
    terminal_id   TEXT,                                 -- 收银端标识
    remark        TEXT,
    created_at    TEXT    NOT NULL,                     -- D-006：应用层显式写入本地时间
    FOREIGN KEY (uid)         REFERENCES account (uid),
    FOREIGN KEY (merchant_id) REFERENCES merchant (merchant_id)
);

CREATE INDEX IF NOT EXISTS idx_txn_uid        ON txn (uid);
CREATE INDEX IF NOT EXISTS idx_txn_merchant   ON txn (merchant_id);
CREATE INDEX IF NOT EXISTS idx_txn_created_at ON txn (created_at);

-- -------------------------------------------------------------
-- 审计日志表
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_log (
    log_id     INTEGER PRIMARY KEY AUTOINCREMENT,
    actor      TEXT,                                    -- 操作人/终端
    action     TEXT    NOT NULL,                        -- 动作：ENROLL / PAY / DISABLE ...
    target     TEXT,                                    -- 作用对象
    detail     TEXT,                                    -- 详情（JSON/文本）
    created_at TEXT    NOT NULL                         -- D-006：应用层显式写入本地时间
);

CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_log (created_at);

-- -------------------------------------------------------------
-- 统计视图：每日交易汇总
-- -------------------------------------------------------------
CREATE VIEW IF NOT EXISTS v_daily_stats AS
SELECT
    substr(created_at, 1, 10)                         AS stat_date,
    COUNT(*)                                          AS txn_count,
    SUM(CASE WHEN status = 'SUCCESS' THEN amount_cents ELSE 0 END) AS success_amount_cents,
    SUM(CASE WHEN status = 'SUCCESS' THEN 1 ELSE 0 END)            AS success_count,
    SUM(CASE WHEN status = 'FAILED'  THEN 1 ELSE 0 END)            AS failed_count
FROM txn
GROUP BY substr(created_at, 1, 10);

-- -------------------------------------------------------------
-- D-006：已移除基于 datetime('now')（UTC）的 updated_at 触发器。
--        时间一律由应用层显式写入本地时间 YYYY-MM-DD HH:MM:SS，
--        避免 schema 默认值（UTC）与业务层写入（本地）的时区/格式不一致。
--        所有对 account 的 UPDATE 均需在 SET 中显式给出 updated_at。
-- -------------------------------------------------------------
