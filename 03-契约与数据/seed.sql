-- =============================================================
-- 掌静脉支付演示系统 · 种子数据（SQLite）
-- 先执行 schema.sql，再执行本脚本。
-- 演示账户：小李 / 小王 / 小张，初始余额分别为 50.00 / 30.00 / 100.00 元
-- 注意（D-006）：schema 已去掉时间列默认值，所有时间必须显式写入，
--               统一为本地时间 YYYY-MM-DD HH:MM:SS（19 字符）。
-- =============================================================

INSERT OR IGNORE INTO merchant (merchant_id, name, balance_cents, partition_id, status, created_at)
VALUES
    ('m001', '一食堂',  0, 0, 'ACTIVE', '2026-11-26 08:00:00'),
    ('m002', '二食堂',  0, 1, 'ACTIVE', '2026-11-26 08:00:00'),
    ('m003', '校园超市', 0, 2, 'ACTIVE', '2026-11-26 08:00:00');

INSERT OR IGNORE INTO account (uid, name, template_key, balance_cents, status, created_at, updated_at)
VALUES
    ('u1001', '小李', 'u1001', 5000,  'ACTIVE', '2026-11-26 08:00:00', '2026-11-26 08:00:00'),
    ('u1002', '小王', 'u1002', 3000,  'ACTIVE', '2026-11-26 08:00:00', '2026-11-26 08:00:00'),
    ('u1003', '小张', 'u1003', 10000, 'ACTIVE', '2026-11-26 08:00:00', '2026-11-26 08:00:00');

-- 示例交易（可选）
INSERT OR IGNORE INTO txn (txn_id, uid, merchant_id, amount_cents, status, feature_md5, terminal_id, remark, created_at)
VALUES
    ('T20261126001', 'u1001', 'm001', 1200, 'SUCCESS', NULL, 'POS-01', '示例：食堂消费', '2026-11-26 12:00:00'),
    ('T20261126002', 'u1003', 'm003', 2500, 'SUCCESS', NULL, 'POS-01', '示例：超市消费', '2026-11-26 18:30:00');
