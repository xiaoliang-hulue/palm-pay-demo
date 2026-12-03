# 业务后端 · 掌静脉刷掌支付演示系统

纯 **Python 3 标准库**实现（`http.server` + `sqlite3`），**零第三方依赖**，不需要 pip install、不需要 Node、不需要 .NET SDK。
契约见 `../api/openapi.yaml`，表结构见 `../db/schema.sql`。

---

## 1. 启动

```bat
:: 首次：建库 + 导入种子数据（3 个账户、3 个商户、2 条示例流水）
python backend\init_db.py

:: 启动服务（默认 http://127.0.0.1:5080）
python backend\app.py
```

或直接双击 `backend/start.bat`（首次会自动建库）。

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PALMPAY_PORT` | `5080` | 监听端口 |
| `PALMPAY_DB` | `backend/data/palmpay.db` | 数据库文件 |
| `PALMPAY_LIMIT_CENTS` | `10000` | 单笔限额（分），即 100 元 |

数据库重置：`python backend\init_db.py --reset`

---

## 2. 目录

```
backend/
├─ app.py           # HTTP 服务 + 全部业务逻辑（含 pay 事务/幂等、鉴权、失败落库）
├─ init_db.py       # 建表 + 种子数据（新库标记 user_version=2）
├─ migrate_v2.py    # v1→v2 迁移：时间统一本地 19 字符、template_key/uid 可空（幂等）
├─ start.bat        # 一键启动（含 D-007 限额/端口配置注释）
├─ test_api.ps1     # 接口自测（23 项，Windows PowerShell，需 UTF-8 BOM）
├─ test_api.py      # 同上的 Python 等价版（Linux/无 pwsh 环境用）
├─ regression.py    # 端到端回归：D 组 22 项 + B 组 23 项，生成 回归日志.md
├─ 回归日志.md      # 最近一次回归结果（45/45 通过）
└─ data/palmpay.db  # SQLite 单文件库（生成物，可删可重建）
```

---

## 3. 接口

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/health` | 公开 | 健康检查（返回 `limit_cents`） |
| POST | `/api/auth/login` | 公开 | 登录，`admin / 123456`，返回 `token` |
| GET | `/api/config` | 受保护 | 返回当前限额与端口（D-007，供后台展示） |
| POST | `/api/accounts` | 受保护 | 开户（`template_key` 可选，D-003） |
| GET | `/api/accounts/{uid}` | 公开 | 查账户与余额 |
| GET | `/api/accounts/by-template/{key}` | 公开 | **按掌静脉模板键查账户**（收银端联调用） |
| POST | `/api/accounts/{uid}/disable` | 受保护 | 停用账户 |
| POST | `/api/enroll` | 公开 | 绑定模板（传 `uid` 可回填绑定，D-003） |
| POST | `/api/pay` | 公开 | 刷掌扣款（幂等 + 事务 + 失败落库 D-005） |
| POST | `/api/merchants` | 受保护 | 建商户 |
| GET | `/api/txn` | 受保护 | 流水查询（uid/merchant_id/from/to/page/size） |
| GET | `/api/stats` | 受保护 | 统计（总笔数/金额/成功率/每日） |

统一响应：`{"code":0,"msg":"success","data":{...}}`

### 3.1 扣款示例

```powershell
$body = @{ template_key='u1001'; merchant_id='m001'; amount_cents=1200; txn_id='T20261126003' } | ConvertTo-Json
Invoke-RestMethod 'http://127.0.0.1:5080/api/pay' -Method POST -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($body))
```

返回：

```json
{"code":0,"msg":"success","data":{"txn_id":"T20261126003","uid":"u1001","name":"小李",
 "amount_cents":1200,"balance_after_cents":3800,"status":"SUCCESS"}}
```

### 3.2 错误码与 HTTP 状态

| code | 含义 | HTTP |
| --- | --- | --- |
| 0 | 成功 | 200 |
| 1001 | 账户不存在 / 未识别到用户 | 404 |
| 1002 | 余额不足 | 422 |
| 1003 | 超过单笔限额 | 422 |
| 1004 | 账户或商户已停用 | 422 |
| 1005 | 重复交易（txn_id 幂等命中） | 409 |
| 2001 | 参数错误 / 冲突 / 资源不存在 | 400 或 409 |
| 4010 | 未授权（受保护接口缺少/无效 token，D-008） | 401 |
| 5000 | 服务异常 | 500 |

### 3.3 鉴权收敛（D-008）

教学演示，token 不加密，仅作角色区分。token 存内存，服务重启后需重新登录。

- **获取 token**：`POST /api/auth/login {"username":"admin","password":"123456"}` → 返回 `{"token":"demo-..."}`。
- **使用 token**：受保护接口请求头加 `Authorization: Bearer <token>`，缺失或无效返回 HTTP 401 / `code=4010`。
- **公开接口（收银端，无需登录）**：`/api/health`、`/api/auth/login`、`/api/pay`、`/api/enroll`、`/api/accounts/by-template/{key}`、`/api/accounts/{uid}`。
- **受保护接口（后台，需 token）**：`POST /api/accounts`、`POST /api/accounts/{uid}/disable`、`POST /api/merchants`、`GET /api/txn`、`GET /api/stats`、`GET /api/config`。

### 3.4 限额配置（D-007）

单笔限额由环境变量 `PALMPAY_LIMIT_CENTS` 控制（默认 `10000` = 100 元），改 `start.bat` 里的注释行即可：

```bat
set PALMPAY_LIMIT_CENTS=5000   :: 改为 50 元
```

限额对 `/api/pay` 实时生效（超限 → `code=1003`）；`GET /api/health`（公开）与 `GET /api/config`（受保护）均返回当前 `limit_cents`，供后台展示。

---

## 4. 扣款如何保证不超扣

```sql
BEGIN IMMEDIATE;                                  -- 先取写锁，串行化并发写
SELECT 1 FROM txn WHERE txn_id=?;                 -- 命中 → 1005（幂等）
UPDATE account SET balance_cents = balance_cents - ?
 WHERE uid = ? AND balance_cents >= ?;            -- 条件更新，影响 0 行 → 回滚 1002
UPDATE merchant SET balance_cents = balance_cents + ?;
INSERT INTO txn(..., status='SUCCESS');
COMMIT;
```

不采用"先查余额再扣减"，避免并发下超扣；`txn_id` 主键唯一，作为第二道防线（`IntegrityError` → 1005）。

---

## 5. 自测

```powershell
powershell -ExecutionPolicy Bypass -File backend\test_api.ps1
```

覆盖 23 项：登录、开户/重复开户、按 uid 与模板键查询、注册绑定、正常扣款、幂等重放、余额不足、超限、缺参、金额为 0、商户不存在、停用后扣款、流水筛选、统计报表、余额与流水一致性、幂等落库唯一。

**最近一次结果：23 / 23 通过**（B 组自测）。

端到端回归（`regression.py`）：进程内启动 5080，依次跑 **D 组 22 项**（复现 `testrig/run_tests.py`）+ **B 组 23 项**，每组用干净库，受保护接口带 token。**最近一次结果：45 / 45 通过**，详见 `回归日志.md`。

并发场景单独验证：余额 50 元同时发 4 笔各 30 元 → 成功 1 笔、拒绝 3 笔（1002）、余额 20 元，无超扣。

> `test_api.ps1` 必须保存为 **UTF-8 with BOM**，否则 Windows PowerShell 会按 ANSI 解析导致中文乱码。无 pwsh 的 Linux 环境可用等价的 `test_api.py`。

---

## 6. 收银端接入（成员 A 的位置）

识别成功拿到 `template_key` 后：

1. `GET /api/accounts/by-template/{template_key}` → 取 `uid`、`balance_cents`；
2. `POST /api/pay {template_key, merchant_id, amount_cents, txn_id, terminal_id}`；
3. 把 `balance_after_cents` 推到网页结果卡。

`txn_id` 由收银端生成，建议 `T + yyyyMMddHHmmss + 3 位随机`。

---

## 7. 常见问题

| 现象 | 处理 |
| --- | --- |
| `数据库不存在` | 先跑 `python backend\init_db.py` |
| 端口被占用 | `set PALMPAY_PORT=5081` 后再启动，并同步改前端 `API_BASE` |
| 中文显示乱码 | 终端执行 `chcp 65001`；或改用 PowerShell |
| 想清空交易重新演示 | `python backend\init_db.py --reset` |
| 前台跨域被拦 | 服务已默认返回 `Access-Control-Allow-Origin: *` |
| 受保护接口返回 4010 | 先 `POST /api/auth/login` 拿 token，请求头加 `Authorization: Bearer <token>` |
| 限额想改小/改大 | 设 `PALMPAY_LIMIT_CENTS`（见 3.4），重启生效 |

---

## 8. 数据库迁移（v1 → v2，D-005/D-006/D-003）

v2 对 schema 做了不兼容变更（D-006 去掉时间列默认值、D-003 `template_key` 可空、D-005 `txn.uid` 可空）。**新建库**由 `init_db.py` 直接建 v2 并写 `PRAGMA user_version=2`，无需迁移。**已有 v1 库**需执行：

```bat
python backend\migrate_v2.py
```

迁移内容（幂等，靠 `user_version>=2` 守卫，重复运行不会重复加 8 小时）：

1. 时间统一为本地 `YYYY-MM-DD HH:MM:SS`（19 字符）：UTC 行 +8 小时，ISO 行（含 `+08:00`）截断；
2. 重建 `account` 使 `template_key` 可空、重建 `txn` 使 `uid` 可空；
3. 重建 `v_daily_stats` 视图，删除旧的 `updated_at` 触发器；
4. 写 `PRAGMA user_version=2` 标记完成。

迁移后可用以下 SQL 验收（D-006）：

```sql
SELECT length(created_at), count(*) FROM txn GROUP BY length(created_at);
-- 期望：只有一行，长度 19
```
