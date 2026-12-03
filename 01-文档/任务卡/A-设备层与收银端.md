# 组员 A · 任务卡 · 设备层与收银端

| 项 | 内容 |
| --- | --- |
| 角色 | 设备层（C# + OCX）、收银端界面、**集成发包人** |
| 总时长 | 5 节课 × 85 分钟（75 干活 + 10 发包回执） |
| 你的 owner 目录 | `02-代码/device/**`、`02-代码/web/shared/**`、`03-契约与数据/openapi.yaml`、`03-契约与数据/**`、`04-交付/**` |
| 契约 | 已冻结 v1.1：端口 **5080**，含 `GET /api/accounts/by-template/{template_key}` |
| 一句话目标 | 让答辩能演完「刷掌 → 显示余额 → 输金额 → 扣款成功 → 流水号」这 60 秒 |

---

## 1. 边界

**你能改**：`02-代码/device/`、`02-代码/web/shared/`、`03-契约与数据/`、`03-契约与数据/`、`04-交付/`
**你不要改**：`02-代码/backend/`（B 的）、`02-代码/web/admin/`（C 的）、`01-文档/`（D 的）—— 需要就发包让 owner 改
**只有你能改契约**：任何人提变更，你改完广播到学习通

---

## 2. 五节课排期

| 节次 | 任务 | 交付物 | 验收标准 |
| --- | --- | --- | --- |
| **第 1 节** | **D-001 收银端支付入口**（P0，答辩核心） | 新 exe + `ui/` 源码 | 刷掌 → 余额 → 输 12 元 → 扣款成功 → 流水号，全流程可演 |
| **第 2 节** | D-010 `RegOcx.bat` 判返回码；D-011 顶栏文案 | 修复的 bat + exe | 未提权时明确报错；未插设备时不冒充"设备就绪" |
| **第 3 节** | 切到 B 的合并版后端，端到端联调 + 幂等验证 | 联调记录 | 成功 / 余额不足 / 连点两次（1005）三场景全过 |
| **第 4 节** | 架构说明文档 | `01-文档/架构说明.md` | 覆盖用户端/管理端分离、共享层、权限边界、维护边界 |
| **第 5 节** | 全集包 + 换机部署验证 | `全集包-vFinal.zip` | 另一台机器照 README 能跑起来 |

---

## 3. 任务详细描述

### 第 1 节 · D-001 收银端支付入口（约 70 分钟）

参考 `组员D-测试交付-04-交付/04-风险/联调补丁建议-收银端接入支付.md`（D 已写好改法，可直接照抄）。

**① C# 侧**（`02-代码/device/PalmEnrollDemo/Form1.cs`）

识别成功分支里，拿到 `who`（= `template_key`）后立即查账户：

```
GET /api/accounts/by-template/{who}
  → 成功：推 {"type":"account","uid","name","balance_cents"}
  → 404：推 {"type":"account","error":"该手掌未绑定账户"}
```

新增消息处理：

| 网页发来 | C# 做什么 |
| --- | --- |
| `{"cmd":"pay","amount_cents":1200,"txn_id":"T...","merchant_id":"m001"}` | `POST /api/pay` → 推 `{"type":"payResult","ok":true,"txnId","balanceAfter","code","msg"}` |

关键约束：

- HTTP 调用**必须异步**（`HttpClient` + `await`），不能阻塞 UI 线程，否则采集画面卡死
- `merchant_id` 先写死 `m001`（种子数据里的食堂）
- 失败时把 `code` 一起推给网页（1002 余额不足 / 1003 超限 / 1005 重复）

**② 网页侧**（`02-代码/device/PalmEnrollDemo/ui/index.html` + `app.js`）

在识别结果卡下面加一块「收款」区：

- 金额输入框（`.input`，`type="text"`，`placeholder="12.00"`）
- 「确认收款」按钮（`.btn .btn-primary`），未识别成功时 `disabled`
- 结果区显示：`流水号` / `扣款后余额` / 失败原因

`txn_id` 前端生成：`T + yyyyMMddHHmmss + 3 位随机`（`02-代码/web/shared/utils.js` 里已有 `XL.utils.genTxnId()`，可直接复制这段逻辑）

金额转分：`"12"` → `1200`，用 `XL.utils.parseCents()` 的逻辑，**不要用浮点乘 100**（`12.1*100=1209.999…`）

**③ 幂等演示**

「确认收款」连点两次：第二次返回 `code=1005`，界面提示「重复交易，余额未变」——这是答辩加分动作，**必须做出来**。

**验收**：现场演示一遍，三个状态都能看到：成功扣款、余额不足、重复提交。

---

### 第 2 节 · 两个设备层缺陷（约 60 分钟）

**D-010 `RegOcx.bat`**

现状：`regsvr32 /s` 静默注册，不判返回码，失败也打印"已尝试注册"。

改法：
```bat
"%REGSVR%" /s "%~dp0sdk\whois_enroll_ocx.ocx"
if errorlevel 1 (echo [失败] whois_enroll_ocx.ocx 注册失败，请以管理员身份运行 & set FAIL=1)
"%REGSVR%" /s "%~dp0sdk\whois_feature_extract.ocx"
if errorlevel 1 (echo [失败] whois_feature_extract.ocx 注册失败 & set FAIL=1)
if defined FAIL (echo. & pause & exit /b 1)
echo [成功] 两个控件均已注册
pause
```

**D-011 顶栏文案**

现状：`create_partition()` 成功就推 `采集设备就绪 · 分区 0`，但这只证明匹配库加载成功，与 U02 是否插着无关。

改法：文案改为 `匹配库就绪 · 分区 0`，用中性色（`status-dot--muted`）；采集画面真正出现后再点亮绿点。

最低成本替代：改文案即可，不必做 USB 枚举。

---

### 第 3 节 · 端到端联调（约 70 分钟）

1. 索要 B 的 `backend-v*.zip`，解压覆盖 `02-代码/backend/`
2. `python 02-代码/backend/init_db.py --reset` → `python 02-代码/backend/app.py`
3. 跑一遍：
   - 注册手掌 → 识别成功 → 显示余额
   - 输入 12 元 → 扣款成功 → 流水号能在后台 `#/txns` 查到
   - 输入 200 元 → 1003 超限
   - 连点两次 → 第二次 1005、余额不变
   - 停用一个账户 → 1004
4. 把结果记进 `01-文档/联调记录.md`（含截图）

---

### 第 4 节 · 架构说明文档（约 70 分钟）

写 `01-文档/架构说明.md`，覆盖：

1. 目录结构：`02-代码/web/shared` / `02-代码/web/user` / `02-代码/web/admin` / `demo` / `backend`
2. 用户端与管理端的差异（界面定位、权限、入口）
3. 权限隔离实现（`router.js` 的 `meta.requiresAdmin` 守卫）
4. 共享层边界（哪些能复用、哪些禁止下沉）
5. 构建/部署入口（两端独立启动，端口不同）
6. 维护边界（文件所有权矩阵）

---

### 第 5 节 · 集成发包（约 70 分钟）

收齐 B/C/D 第 5 节的包 → 合并 → `04-交付/全集包-vFinal.zip` → 换台机器按 README 跑一遍。

---

## 4. 资源文件

| 文件 / 目录 | 用途 |
| --- | --- |
| `02-代码/device/PalmEnrollDemo.sln` | 32 位设备层工程（x86 / .NET 4.5） |
| `02-代码/device/PalmEnrollDemo/Form1.cs` | 采集流程 + WebView2 桥 + **D-001 改这里** |
| `02-代码/device/PalmEnrollDemo/ui/` | 收银台网页（`index.html` / `app.css` / `app.js`） |
| `02-代码/device/PalmEnrollDemo/ui/theme/` | 小亮主题（与 `02-代码/web/shared/theme` 同源） |
| `02-代码/device/PalmEnrollDemo/RegOcx.bat` | OCX 注册（**D-010 改这里**） |
| `02-代码/backend/` | 我写的后端基线，第 1 节联调用；第 3 节换成 B 的合并版 |
| `03-契约与数据/openapi.yaml` | **已冻结的契约**，端口 5080，含 by-template |
| `02-代码/web/shared/` | 公共库：`utils.genTxnId` / `parseCents` / `fmtMoney` 可直接抄进 `app.js` |
| `02-代码/web/admin/` | 我做的管理端骨架（C 在改，你不要动） |
| `04-交付/队友回传/组员D-测试交付-交付包+(1).zip` | 里面 `04-风险/联调补丁建议-收银端接入支付.md` 是 D-001 的现成改法 |
| `04-交付/队友回传/组员D-测试交付-交付包+(1).zip` → `02-演示/环境自检.bat` | 现场环境自检，答辩前跑 |
| `D:\xiaoliang_24wlw\资源文件\任务  静脉识别资料包\U02e开发包\标准SDK\demo_src\WhoIS_C#` | 厂商官方 C# 示例（对接方式有疑问时对照） |

---

## 5. 发包模板

```
文件名：A-收银端支付-v1-1201-1540.zip
内容：
  02-代码/device/PalmEnrollDemo/Form1.cs
  02-代码/device/PalmEnrollDemo/ui/index.html
  02-代码/device/PalmEnrollDemo/ui/app.js
  CHANGELOG.md
CHANGELOG 写三行：
  做了什么：识别后查余额 + 金额输入 + 确认收款
  怎么验证：注册→识别→输 12 元→应显示扣款成功与流水号
  已知问题：连点时偶发按钮未禁用
```

---

## 6. 红线与降级

**绝不能砍**：刷掌→扣款→流水闭环、幂等演示、未注册手掌被拒。

**时间不够先砍**：深色模式 → 大屏 → 商户管理新建 → 报表趋势图。

---

## 7. 你的依赖关系

| 你等谁 | 什么时候 | 等不到怎么办 |
| --- | --- | --- |
| B 的合并版后端 | 第 3 节 | 用现有 `02-代码/backend/` 联调，接口一致 |
| C 的后台页面 | 第 4 节写架构文档时 | 只写架构不写截图 |
| D 的联调补丁建议 | 第 1 节开头 | 已在你手上（D 的包里） |

**别人等你**：B/C/D 都等你第 1 节末发的契约确认与底稿（已提前发好，不阻塞）。
