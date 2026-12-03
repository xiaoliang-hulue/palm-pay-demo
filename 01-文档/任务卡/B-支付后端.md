# 组员 B · 任务卡 · 支付后端

| 项 | 内容 |
| --- | --- |
| 角色 | 后端唯一 owner：三份合并 + 修 5 条接口缺陷 |
| 总时长 | 5 节课 × 85 分钟（75 干活 + 10 发包回执） |
| 你的 owner 目录 | `02-代码/backend/**`（**唯一后端基线**） |
| 契约 | 已冻结 v1.1：端口 **5080**，新增 `GET /api/accounts/by-template/{template_key}` |
| 一句话目标 | 全组只对**一个** `02-代码/backend/` 联调，且报表数字经得起追问 |

---

## 1. 边界

**你能改**：`02-代码/backend/`（`app.py` / `init_db.py` / `test_api.ps1` / `README.md` / `start.bat`）
**你不要改**：`02-代码/device/`（A 的）、`02-代码/web/`（A/C 的）、`03-契约与数据/openapi.yaml`（A 冻结，要改先提申请）、`01-文档/`（D 的）

---

## 2. 五节课排期

| 节次 | 任务 | 交付物 | 验收标准 |
| --- | --- | --- | --- |
| **第 1 节** | **三份后端合并为唯一版** | `backend-v1.zip` | 端口 5080；A 重跑 23 项自测全过 |
| **第 2 节** | D-005 失败交易落库 + D-006 时间统一 | `backend-v2.zip` + 迁移说明 | 4 笔失败后 `failed_count=4`、成功率 < 100%；无"幽灵日" |
| **第 3 节** | D-002 by-template 校验 + D-003 开户流程修正 | `backend-v3.zip` | 不填 template_key 能开户；首次刷掌绑定成功 |
| **第 4 节** | D-007 限额配置化 + D-008 鉴权收敛 | `backend-v4.zip` + README | 收银端不带 token 能扣款；后台接口仍受保护 |
| **第 5 节** | 双套断言回归 | 回归日志 | 你的 23 项 + D 的 22 项全过 |

---

## 3. 任务详细描述

### 第 1 节 · 三份合并（约 70 分钟）

**三份的来源与取舍**

| 版本 | 位置 | 优点 | 缺点 |
| --- | --- | --- | --- |
| A 版（**建议作底稿**） | `B-合并底稿-1201.zip` → `02-代码/backend/` | 23 项自测全过、`BEGIN IMMEDIATE` 事务、已含 by-template、本地时间 | 失败不落库（D-005） |
| 你的版本 | `04-交付/队友回传/支付后端-组员B-交付包.zip` | 你自己熟悉代码结构 | 缺 by-template，端口可能非 5080 |
| D 的 testrig | `04-交付/队友回传/组员D-测试交付-交付包+(1).zip` → `testrig/app.py` | 严格按契约实现，22 条断言通过 | 定位是"测试桩"，无运维脚本 |

**合并步骤**

1. 以 `02-代码/backend/` 为底稿，逐项对照你原 `app.py`：
   - 你的实现里有、底稿没有的**业务细节**（字段、校验、返回格式）→ 吸收过来
   - 底稿里有、你没有的（`by-template`、条件更新防超扣）→ 保留
2. 对照 `testrig/app.py` 的接口签名，确认路径/字段/错误码**完全一致**
3. 改端口为 **5080**（`PALMPAY_PORT` 默认值），`openapi.yaml` 的 `servers` 已是 5080
4. 跑通现有自测：`powershell -ExecutionPolicy Bypass -File 02-代码/backend/test_api.ps1`，应 **23/23**
5. 发 `backend-v1.zip`，在群里说「合并版已发，请 A 重跑 23 项自测」

> 合并原则：**功能取并集，实现取底稿**。不要为了"看起来像我的代码"重写，时间不够。

---

### 第 2 节 · D-005 + D-006（约 70 分钟）

**D-005 失败交易落库**

现状：余额不足/超限/停用/未识别时直接 `return 错误码`，`txn` 表不写行 → `/api/stats` 的 `failed_count` 恒为 0，成功率永远 100%。

改法：在每个失败分支（1001/1002/1003/1004）写入一条失败流水，再抛错：

```
INSERT INTO txn(txn_id, uid, merchant_id, amount_cents, status, remark, created_at)
VALUES(?, ?, ?, ?, 'FAILED', '1002', ?)
```

注意：
- `txn_id` 要能落库（用请求传来的 `txn_id`，若为空则生成 `F+时间戳`）
- `uid` 可能查不到（1001 场景）→ `uid` 允许为空，或用 `template_key` 占位
- 失败流水**不改余额、不改商户余额**
- 幂等要在**写失败流水之前**判断（同一 `txn_id` 重放仍返回 1005，不重复写）

**D-006 时间统一**

现状三种格式混存：`schema` 默认 `datetime('now')`（UTC，19 字符）、业务层写本地（19 字符）、部分写 ISO（25 字符）→ 按字符串比较筛选会漏单。

改法（两步）：

1. **schema 层**：把所有 `DEFAULT (datetime('now'))` 改为不带默认值，时间**一律由应用层显式写入**本地时间 `YYYY-MM-DD HH:MM:SS`
2. **迁移脚本**：写 `02-代码/backend/migrate_v2.py`，把历史数据统一：
   ```
   UTC 行（19 字符且 <= 当前 UTC 时间）→ +8 小时转本地
   ISO 行（25 字符，含 +08:00）→ 截断为 19 字符
   ```
3. 查询层 `from/to` 一律按 `YYYY-MM-DD HH:MM:SS` 比较，接收 `YYYY-MM-DD` 时自动补 `00:00:00` / `23:59:59`

**验收命令**（发给 D 复跑）：
```sql
SELECT length(created_at), count(*) FROM txn GROUP BY length(created_at);
-- 期望：只有一行，长度 19
```

---

### 第 3 节 · D-002 + D-003（约 70 分钟）

**D-002 by-template**

底稿已实现 `GET /api/accounts/by-template/{template_key}`，你要做的是：
- 确认路径、返回体、404 时 `code=1001` 与契约 v1.1 完全一致
- 确认它**不需要鉴权**（收银端无登录态）

**D-003 开户流程（需与 C 对齐口径）**

矛盾：`schema` 里 `template_key TEXT NOT NULL UNIQUE`，但 PRD 流程是「先开户 → 后刷掌绑定」，开户时模板还不存在。

采用**方案 A**（改动小）：
1. `schema.sql`：`template_key TEXT UNIQUE`（去掉 `NOT NULL`）
2. `POST /api/accounts`：`template_key` 改为**可选**，不填时存 `NULL`
3. `POST /api/enroll`：校验该 `template_key` 未被占用 → `UPDATE account SET template_key=? WHERE uid=?`
4. 迁移脚本处理历史数据（`template_key = uid` 的保持不变）
5. **同步 C**：后台的"新建账户"表单里，模板键改为可空，并提示「刷掌后自动绑定」

> 契约里 `createAccount` 的 `required: [uid, name, template_key]` 需要改成 `[uid, name]`——这属于契约变更，**在群里申请，由 A 改**。

---

### 第 4 节 · D-007 + D-008（约 70 分钟）

**D-007 限额配置化**

底稿已有 `PALMPAY_LIMIT_CENTS` 环境变量（默认 10000）。你要补：
- `start.bat` 里注释说明如何改
- `GET /api/health` 返回 `limit_cents`（已有）
- （加分）`GET /api/config` 返回当前限额，供 C 的后台展示

**D-008 鉴权收敛**

现状：契约末尾有全局 `security: BearerAuth`，但收银端从不登录 → 若真校验，每次 `/api/pay` 都 401。

改法：
- **不校验**：`/api/pay`、`/api/enroll`、`/api/accounts/by-template/*`、`/api/health`
- **校验**（简单 token 即可）：`/api/accounts`（POST）、`/api/accounts/{uid}/disable`、`/api/txn`、`/api/stats`、`/api/merchants`
- README 写明「教学演示，token 不加密，仅作角色区分」

---

### 第 5 节 · 回归（约 70 分钟）

1. 跑自己的 23 项：`02-代码/backend/test_api.ps1`
2. 跑 D 的 22 项：把 `testrig/run_tests.py` 的 `BASE_URL` 指向你的 5080（若它自带测试桩，则改为直连）
3. 结果写进 `02-代码/backend/回归日志.md`：通过数 / 失败数 / 失败原因
4. 发 `backend-vFinal.zip`

---

## 4. 资源文件

| 文件 | 用途 |
| --- | --- |
| `04-交付/队友回传/B-合并底稿-1201.zip` | **你的起点**：A 版 `02-代码/backend/` + 契约 v1.1 + `03-契约与数据/` |
| `04-交付/队友回传/支付后端-组员B-交付包.zip` | 你原来的 `app.py`，合并时对照 |
| `04-交付/队友回传/组员D-测试交付-交付包+(1).zip` → `testrig/app.py` | D 的契约基线实现，接口签名对照标准 |
| 同上 → `testrig/run_tests.py` | 22 条断言，第 5 节回归用 |
| 同上 → `testrig/gen_demo_data.py` | 生成三天 77 笔演示数据（含 12 笔失败），给 C 的报表用 |
| 同上 → `01-测试/缺陷清单.md` | D-002/003/005/006/007/008 的完整描述与实证 |
| `03-契约与数据/openapi.yaml` | 契约 v1.1，端口 5080 已改好 |
| `03-契约与数据/schema.sql` / `03-契约与数据/seed.sql` | 表结构与种子数据（D-003 要改 schema） |

---

## 5. 发包模板

```
文件名：B-后端-v2-1201-1540.zip
内容：02-代码/backend/（不含 data/、__pycache__）+ CHANGELOG.md
CHANGELOG：
  做了什么：失败交易落库、时间统一为本地 19 字符
  怎么验证：制造 4 笔失败 → /api/stats 的 failed_count 应为 4
  数据库变更：需要跑 02-代码/backend/migrate_v2.py
```

**每次改 schema 都要在 CHANGELOG 里写明迁移命令**，否则别人拉到包跑不起来。

---

## 6. 红线与降级

**绝不能砍**：`/api/pay` 事务扣款 + 幂等、`by-template`、`/api/txn` 筛选、`/api/stats`。

**时间不够先砍**：D-007 配置接口（回退为写死 10000 分）→ D-008 鉴权（全放开）→ 迁移脚本（改为重建库）。

---

## 7. 依赖关系

| 你等谁 | 什么时候 | 等不到怎么办 |
| --- | --- | --- |
| A 的契约变更（D-003 需要去掉 required） | 第 3 节 | 先在群里说，A 5 分钟内改 |
| C 的表单口径 | 第 3 节 | 你改完后端，C 按你的实现调 |
| D 的回归结果 | 第 5 节 | 先用自己的 23 项兜底 |

**别人等你**：A 第 3 节联调、C 第 3 节报表口径、D 第 3 节真回归——都在等你的 `v2`/`v3`，所以**第 2 节务必按时发**。
