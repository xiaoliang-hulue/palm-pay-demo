# 变更日志 · 掌静脉支付业务后端

> 交付物：`backend-vFinal.zip`（含 `backend/`，不含 `data/`、`__pycache__`）。
> 契约版本：`api/openapi.yaml` v1.1（端口 5080，新增 `by-template` 与 `/api/config`）。
> 回归结果：D 组 22/22 + B 组 23/23 = **45/45 全通过**，详见 `回归日志.md`。

---

## vFinal（2026-12-01）— 第 5 节 · 双套断言回归

- **做了什么**：进程内启动 `backend/app.py:5080`，对同一共享 SQLite 库依次执行 D 组 22 项（忠实复现 `testrig/run_tests.py`）与 B 组 23 项（忠实复现 `test_api.ps1`），每组执行前重建库互不污染；受保护接口均携带登录 token。
- **怎么验证**：`python backend/regression.py` → 退出码 0，输出 `回归日志.md` / `回归日志.json`，汇总 45/45 通过。
- **失败用例数**：0。

---

## v4（第 4 节）— D-007 限额配置化 + D-008 鉴权收敛

### D-007 限额可配置

- **做了什么**：
  - 新增 `GET /api/config`（受保护），返回 `{"limit_cents":..., "port":...}`，供后台展示当前限额。
  - `GET /api/health` 已返回 `limit_cents`（公开，收银端可读）。
  - `start.bat` 增加 `PALMPAY_LIMIT_CENTS` / `PALMPAY_PORT` 的配置注释。
- **怎么验证**：设 `PALMPAY_LIMIT_CENTS=5000` 重启 → 6000 分交易返回 `code=1003`；`/api/config` 返回 `limit_cents=5000`。
- **涉及文件**：`backend/app.py`、`backend/start.bat`、`backend/README.md`。

### D-008 鉴权收敛

- **做了什么**：
  - 新增内存 token 机制：`TOKENS` set + `threading.Lock`，登录（`admin/123456`）签发 `demo-<hex>`。
  - `Handler` 加 `_auth_token()` / `_require_auth()`，无效 token 抛 `ApiError(4010, ..., http=401)`。
  - 公开接口（收银端，无需 token）：`/api/auth/login`、`/api/pay`、`/api/enroll`、`/api/accounts/by-template/*`、`/api/accounts/{uid}`、`/api/health`。
  - 受保护接口（后台，需 `Authorization: Bearer <token>`）：`POST /api/accounts`、`POST /api/accounts/{uid}/disable`、`POST /api/merchants`、`GET /api/txn`、`GET /api/stats`、`GET /api/config`。
- **怎么验证**：受保护接口无 token → HTTP 401 / `code=4010`；带 token → 正常；公开接口无 token 正常。
- **涉及文件**：`backend/app.py`、`backend/test_api.ps1`（Call 函数带 Bearer 头）、`backend/README.md`、`api/openapi.yaml`（公开接口标 `security: []`，新增 `/api/config`、`/api/health` 路径）。

---

## v3（第 3 节）— D-002 by-template 校验 + D-003 开户流程修正

### D-002 by-template 验收

- **做了什么**：确认 `GET /api/accounts/by-template/{template_key}` 路径、返回体、404 时 `code=1001` 与契约 v1.1 一致，且为公开接口（无需鉴权）。
- **怎么验证**：`GET /api/accounts/by-template/u1001` → 200 返回账户；不存在的 key → 404 / `code=1001`。

### D-003 template_key 可空 + 先开户后刷掌绑定

- **做了什么**：
  - `db/schema.sql`：`account.template_key` 由 `TEXT NOT NULL UNIQUE` 改为 `TEXT UNIQUE`（去掉 `NOT NULL`）。
  - `POST /api/accounts`：`template_key` 改为可选，不填存 `NULL`（D-003 允许的契约例外：`createAccount.required` 改为 `[uid, name]`）。
  - `POST /api/enroll`：若传 `uid`，执行「先开户后刷掌」绑定回填（校验模板未被占用、账户未绑其他模板）→ `UPDATE account SET template_key=?`。
- **怎么验证**：不带 `template_key` 开户成功（库中为 NULL）；随后 `enroll` 带 `uid` 绑定成功；重复绑定同一模板返回 `code=2001`。
- **数据库变更**：已有 v1 库需跑 `backend/migrate_v2.py`（重建 `account` 使 `template_key` 可空）。
- **涉及文件**：`backend/app.py`、`db/schema.sql`、`db/seed.sql`、`backend/migrate_v2.py`、`api/openapi.yaml`。

---

## v2（第 2 节）— D-005 失败交易落库 + D-006 时间统一

### D-005 失败交易落库

- **做了什么**：
  - 新增 `record_failed_txn()`：在每个失败分支（1001 未识别 / 1002 余额不足 / 1003 超限 / 1004 停用）写入一条 `status='FAILED'`、`remark=<错误码>` 的流水，再抛错；不改余额、不改商户余额。
  - 幂等判断（`txn_id` 存在 → 1005）移到写失败流水**之前**，避免重复落库。
  - 商户存在性校验提前到账户校验之前（`BEGIN IMMEDIATE` 内、幂等之后），保证失败流水的 `merchant_id` 满足外键。
  - `db/schema.sql`：`txn.uid` 去掉 `NOT NULL`（1001 场景 uid 未识别，存 NULL）。
- **怎么验证**：制造 4 笔失败（未识别/余额不足/超限/停用）→ `/api/stats` 的 `failed_count=4`，`success_rate < 1`；`SELECT * FROM txn WHERE status='FAILED'` 可见 4 行，`remark` 存对应错误码。
- **涉及文件**：`backend/app.py`、`db/schema.sql`。

### D-006 时间统一为本地 19 字符

- **做了什么**：
  - `db/schema.sql`：所有时间列去掉 `DEFAULT (datetime('now'))`（UTC 默认值），时间一律由应用层 `now_local()` 显式写入 `YYYY-MM-DD HH:MM:SS`；删除 `trg_account_updated_at` 触发器。
  - `db/seed.sql`：所有插入补上显式 `created_at` / `updated_at`。
  - `backend/app.py`：新增 `norm_range()`，查询参数 `from/to` 归一化（纯日期补 `00:00:00`/`23:59:59`；ISO 含 `T`/时区后缀 → 替换 T 并截断 19 字符），`list_txn` / `get_stats` 均使用。
  - 新增 `backend/migrate_v2.py`：历史数据时间归一化（UTC 行 +8h、ISO 截断 19 字符），重建表与视图，用 `PRAGMA user_version=2` 做幂等守卫（重复运行不重复加 8 小时；新库由 `init_db.py` 直接写 2 跳过迁移，避免污染种子时间）。
- **怎么验证**：`SELECT length(created_at), count(*) FROM txn GROUP BY length(created_at)` → 只有一行长度 19；`/api/txn?from=今日T00:00:00&to=今日T23:59:59` 返回今日全部流水（无"幽灵日"）。
- **数据库变更**：已有 v1 库**必须**跑 `python backend/migrate_v2.py`，否则旧 UTC/ISO 时间与新写入的本地时间混存会导致按字符串筛选漏单。
- **涉及文件**：`backend/app.py`、`backend/migrate_v2.py`、`backend/init_db.py`、`db/schema.sql`、`db/seed.sql`。

---

## v1（第 1 节）— 三份后端合并为唯一版

- **做了什么**：以 A 版 `backend/` 为底稿（23 项自测全过、`BEGIN IMMEDIATE` 事务、已含 by-template、本地时间），对照组员 B 原实现与 D 的 `testrig/app.py` 接口签名，确认路径/字段/错误码一致；端口统一为 **5080**（`PALMPAY_PORT` 默认值）。
- **怎么验证**：`powershell -ExecutionPolicy Bypass -File backend/test_api.ps1`（或 Linux 下 `python backend/test_api.py`）→ 23/23 通过。
- **红线保留**：`/api/pay` 事务扣款 + 幂等、`by-template`、`/api/txn` 筛选、`/api/stats`。

---

## 附：环境变量

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `PALMPAY_PORT` | `5080` | 监听端口 |
| `PALMPAY_DB` | `backend/data/palmpay.db` | 数据库文件 |
| `PALMPAY_LIMIT_CENTS` | `10000` | 单笔限额（分），D-007 可配置 |
| `PALMPAY_HOST` | `127.0.0.1` | 监听地址 |

## 附：错误码

| code | 含义 | HTTP |
| --- | --- | --- |
| 0 | 成功 | 200 |
| 1001 | 账户不存在 / 未识别到用户 | 404 |
| 1002 | 余额不足 | 422 |
| 1003 | 超过单笔限额 | 422 |
| 1004 | 账户或商户已停用 | 422 |
| 1005 | 重复交易（幂等命中） | 409 |
| 2001 | 参数错误 / 冲突 / 资源不存在 | 400 或 409 |
| 4010 | 未授权（缺/无效 token，D-008 新增） | 401 |
| 5000 | 服务异常 | 500 |
