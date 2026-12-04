# 变更日志 · 掌静脉支付业务后端

> 交付物：`backend-v3-1203.zip`（含 `backend/`，不含 `data/`、`__pycache__`）。
> 契约版本：`openapi.yaml` v1.3（端口 5080，D-015 列表接口 + D-016 免鉴权 + D-019a `/api/frame`）。
> 回归结果：B 组 23/23 原有自测 + 4 个新接口验证 = **27/27 全通过**。

---

## v3-1203（2026-12-03）— 第三轮 · D-016 + D-017 + D-019a + D-015 补回

### 做了什么

按第三轮验收汇总与重分配，补齐/修复：

1. **D-016 P0**：`POST /api/accounts` 免鉴权 — 去掉 `_require_auth()`，屏上注册（收银端）无需 token 即可建户。
   - 契约已在 openapi.yaml v1.3 标 `security: []`，app.py 之前未同步实现。

2. **D-017 P0**：`schema.sql` 确认 `template_key TEXT UNIQUE`（无 NOT NULL）— 本轮包的 schema.sql 已正确，无需改。
   - app.py 的 `create_account()` 已支持 template_key=None 写入。

3. **D-019a P1**：新增 `POST /api/frame` + `GET /api/frame`（内存存最新帧，不落库）。
   - 全局变量 `_LATEST_FRAME` + `_FRAME_LOCK` 线程安全保护。
   - POST：写入 `{image_base64, captured_at, captured_ts}`。
   - GET：返回 `{image_base64, captured_at, age_ms}`；无帧时全部 null。

4. **D-015 补回**：上一轮的两个列表接口（`list_accounts` + `list_merchants`）在新包基线里缺失，一并补回。
   - GET /api/accounts：分页 + keyword 模糊匹配 uid/name/template_key（需 token）。
   - GET /api/merchants：分页（需 token）。

5. 鉴权注释同步更新顶部"公开接口 / 受保护接口"清单。

### 怎么验证

```bash
# D-016: POST /api/accounts 无 token
curl -s -X POST http://127.0.0.1:5080/api/accounts \
  -H 'Content-Type: application/json' \
  -d '{"uid":"UNoAuth","name":"无Token开户","init_balance_cents":5000}'
# → {"code":0,"data":{"uid":"UNoAuth",...}}

# D-017: 不带 template_key 建户
curl -s -X POST http://127.0.0.1:5080/api/accounts \
  -H 'Content-Type: application/json' \
  -d '{"uid":"UTestNull","name":"空模板用户","init_balance_cents":1000}'
# → data.template_key=null

# D-019a: POST /api/frame 上传帧
curl -s -X POST http://127.0.0.1:5080/api/frame \
  -H 'Content-Type: application/json' \
  -d '{"image_base64":"BASE64_IMAGE_DATA_HERE"}'
# → {"code":0,"data":{"ok":true,...}}

# D-019a: GET /api/frame 取帧
curl -s http://127.0.0.1:5080/api/frame
# → {"code":0,"data":{"image_base64":"...","captured_at":"...","age_ms":323}}

# D-015: GET /api/accounts 列表（需 token）
TOKEN=$(curl -s -X POST http://127.0.0.1:5080/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"123456"}' | python -c "import sys,json;print(json.load(sys.stdin)['data']['token'])")
curl -s "http://127.0.0.1:5080/api/accounts?page=1&size=5" -H "Authorization: Bearer $TOKEN"
# → data.total=5, data.items[].uid/name/template_key

# 鉴权回归: POST /api/accounts 无 token 成功, GET /api/accounts 无 token 401
curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:5080/api/accounts
# → 401 (GET 列表需 token)
```

### 回归结果

| 项 | 结果 |
|---|---|
| D-016 POST /api/accounts 无 token | ✅ 200 code=0 |
| D-017 template_key 可为空 | ✅ DB 存 NULL |
| D-019a POST /api/frame | ✅ 200 |
| D-019a GET /api/frame + age_ms | ✅ age_ms=323ms |
| D-015 GET /api/accounts 列表 | ✅ total=5 keyword 匹配 |
| D-015 GET /api/merchants 列表 | ✅ total=3 |
| GET /api/accounts 列表无 token | ✅ HTTP 401 |
| 原有 23 项自测 test_api.ps1 | ✅ **23/23 全过** |

### 涉及文件

- `backend/app.py`：新增 `put_frame()` + `get_frame_data()` + `list_accounts()` + `list_merchants()`；路由注册（GET/POST /api/accounts、GET /api/merchants、GET/POST /api/frame）；POST /api/accounts 去掉鉴权；顶部鉴权注释更新。
- `backend/CHANGELOG.md`：本次变更记录。

### 不改

- `/api/pay` 逻辑（红线守住）。
- `schema.sql`（已是正确状态：template_key 无 NOT NULL）。
- `openapi.yaml`（契约已冻结 v1.3）。
- 无数据库迁移，无表结构变更。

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
