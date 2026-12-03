# 掌静脉「注册 + 识别」最小可运行 Demo

本目录是基于 **Whois U02 掌静脉采集仪** 的最小闭环演示：**注册掌静脉特征 → 分区内 1vN 识别**。
它是整个「刷掌支付」系统的 **设备采集层核心**，后续只需把“识别成功后的用户名”提交给后端 `/api/pay`，即可扩展为完整支付闭环。

---

## 一、目录结构

```
02-代码/device/
├─ PalmEnrollDemo.sln                 # Visual Studio 解决方案
└─ PalmEnrollDemo/
   ├─ PalmEnrollDemo.csproj           # x86 / .NET Framework 4.5
   ├─ Program.cs                      # 程序入口
   ├─ Form1.cs                        # 采集逻辑 + WebView2 通信桥
   ├─ Form1.Designer.cs               # WebView2 全窗口 + 两个 OCX 叠层
   ├─ Properties/AssemblyInfo.cs
   ├─ RegOcx.bat                      # 注册 OCX 控件（右键“以管理员身份运行”）
   ├─ ui/                             # 前端界面（小亮主题网页）
   │  ├─ index.html                   # 收银台页面
   │  ├─ app.css                      # 页面布局（颜色/字号取自主题 Token）
   │  ├─ app.js                       # 与采集壳的 postMessage 桥
   │  └─ theme/                       # 小亮主题（纯 CSS，无构建）
   ├─ lib/WebView2/                   # WebView2 SDK net45 dll + x86 原生加载器
   └─ sdk/                            # 运行时依赖（已复制）
      ├─ web_feature_match.dll        # 匹配/分区库（32 位）
      ├─ whois_enroll_ocx.ocx         # 注册采集控件
      ├─ whois_feature_extract.ocx    # 识别采集控件
      └─ ocx_reg.bat                  # 厂商原始注册脚本
```

> sdk 内文件来源：`D:\xiaoliang_24wlw\资源文件\任务  静脉识别资料包\U02e开发包\标准SDK\lib\x86`

---

## 二、环境要求

| 项 | 要求 |
| --- | --- |
| 操作系统 | Windows 10（64 位系统亦可，但程序为 32 位） |
| 开发工具 | Visual Studio 2012 及以上 |
| 框架 | .NET Framework 4.5 |
| 平台 | **x86（32 位）**，切勿用 AnyCPU/x64 |
| 硬件 | Whois U02 掌静脉采集仪 + 对应驱动已安装 |

---

## 三、运行步骤

1. **安装并确认驱动**：连接 U02 采集仪，确保设备管理器无黄色感叹号。
2. **注册 OCX（关键）**
   - 右键 `PalmEnrollDemo/RegOcx.bat` → **以管理员身份运行**；
   - 或进入 `sdk/` 右键 `ocx_reg.bat` 以管理员身份运行。
   - 注册成功后，VS 才能解析工程里的 COM 引用。
3. **打开工程**：双击 `PalmEnrollDemo.sln`。
4. **确认平台为 x86**：工具栏“解决方案平台”选择 `x86`。
5. **编译运行**：F5 启动。
6. **操作**
   - 输入姓名 → 点“注册” → 把手掌放到**左侧（注册采集）**画面上方 → 采集完成后日志显示“注册成功：姓名”；
   - 点“识别” → 把手掌放到**右侧（识别采集）**画面上方 → 日志显示“识别成功：姓名”。
   - 未注册的手掌会提示“识别失败/未命中”。

> 说明：模板保存在内存的 0 号分区中，**关闭程序后需重新注册**。这是最小 demo 的简化；正式系统会用数据库/持久化模板库。

---

## 四、关键实现点

- **两个采集控件**
  - `axwhois_enroll_ocx1`（`whois_enroll_ocx.ocx`）：注册采集，`EnrollFinish` 事件返回特征串；
  - `axwhois_feature_extract1`（`whois_feature_extract.ocx`）：识别采集，`FeatureGot` 事件返回特征串。
- **匹配库** `web_feature_match.dll`（P/Invoke 调用）：
  - `create_partition(0, 0)`：创建分区；
  - `push_template(name, feature)` + `assign_user_to_partition(0, name)`：注册入库；
  - `match_1vN(0, feature, "")` + `match_1vN_get_identify_user_name(0)`：分区内识别；
  - `match_1vN_reset_identify_process(0)`：清理，准备下一轮。
- **COM 引用**：工程用 `COMReference`（aximp/tlbimp）自动生成封装，无需手工拖控件；前提是 OCX 已注册。
- **x86 强约束**：OCX 与匹配 DLL 均为 32 位，必须 `x86` 编译。

---

## 五、常见问题

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| `BadImageFormatException` | 用了 AnyCPU/x64 | 解决方案平台改为 **x86** 重新生成 |
| `DllNotFoundException: web_feature_match.dll` | DLL 未复制到输出目录 | 确认 `bin\Debug` 下有该 DLL（工程已配置自动复制） |
| 编译报“找不到 COM 引用 / 类型库未注册” | OCX 未注册 | 管理员运行 `RegOcx.bat` 后重新打开工程 |
| 采集画面黑屏/无画面 | 设备未连接或驱动异常 | 检查 USB 连接与驱动 |
| 识别一直失败 | 未注册 / 手掌摆放或光照不佳 | 先完成注册；按提示调整手掌位置后重试 |

---

## 六、本机实测记录（2026-11-26，已通过）

在实验机（Windows 10 专业版 / VS2015 / .NET Framework 4.8）上完成的验证结果：

| 项目 | 结果 |
| --- | --- |
| 设备识别 | `WHOIS SmartPalm USB Device`，状态 OK，驱动正常 |
| OCX 注册 | 两个 32 位控件注册成功（须用 `C:\Windows\SysWOW64\regsvr32.exe`） |
| 编译 | MSBuild 14.0 + `Platform=x86` 通过 |
| 分区初始化 | `分区初始化成功（partition 0）` —— 证明 `web_feature_match.dll` 已正确加载 |
| 注册 | `注册成功：测试A（分区 0，特征长度 25608）` |
| 1vN 识别 | `识别成功：测试A` |
| 未注册手掌 | `识别失败：未匹配到模板`（正确拒绝，不误判） |

**调试中修正的问题**：原生库 `web_feature_match.dll` 原先随 `CopyToOutputDirectory` 被复制到 `bin\Debug\sdk\`，导致运行时 `DllNotFoundException`；已在 `PalmEnrollDemo.csproj` 中为该 `None` 项加 `<Link>web_feature_match.dll</Link>`，使 DLL 落在 exe 同级目录。

**注意**：OCX 是按绝对路径注册的，若工程目录被移动/复制到别的机器，需重新以管理员身份运行 `RegOcx.bat`。

---

## 七、前端界面改造（小亮主题 + WebView2）

### 为什么要改

OCX 是 **32 位 COM 组件**，必须活在 32 位进程里；而“界面好看”属于表现层。因此保留 32 位采集壳，只把界面换成网页：

```
无外观依赖的 32 位采集壳（Form1 + OCX + 匹配库）
        │  WebView2（同进程、HWND 子窗口）
        ▼
ui/index.html（小亮主题，纯 CSS 设计系统）
```

不做前后端分离的原因：单进程即可，免去 IPC；WebView2 与 AxHost 同为 HWND，原生采集画面可直接叠在网页预留的矩形上。

### 目录与职责

| 文件 | 职责 |
| --- | --- |
| `ui/index.html` | 收银台页面：顶栏、采集舞台、身份卡、识别结果、事件日志 |
| `ui/app.css` | 仅排版；颜色/字号/圆角/阴影全部引用主题 Token |
| `ui/app.js` | 与采集壳通信、状态机、演示降级模式 |
| `ui/theme/` | 小亮主题 `colors_and_type.css` / `components.css` / `utilities.css` / `theme.js` / Lucide 图标 |
| `lib/WebView2/` | `Microsoft.Web.WebView2` 1.0.1264.42（net45）+ `WebView2Loader.dll`（x86） |

### 通信协议（postMessage）

| 方向 | 消息 |
| --- | --- |
| 网页 → 壳 | `ready` / `view{name}` / `enroll{name,autoCreate,uid}` / `identify` / `pay{amount_cents,txn_id,template_key}` / `previewRect{mode,x,y,w,h,dpr}` / `preview{mode}` |
| 壳 → 网页 | `log{level,text,time}` / `state{state}` / `result{ok,name,meta}` / `device{level,text}` / `hint{text}` / `account{ok,uid,name,balance_cents,templateKey}` / `payResult{ok,txnId,amount_cents,balance_after_cents,code,msg}` / `enrollProgress{round,total,retry}` / `enrollResult{ok,name,uid,msg}` |

### 原生画面叠层

`app.js` 用 `getBoundingClientRect()` 把画面矩形上报给 C#，C# 按 `dpr` 换算后把 `AxHost` 摆到该矩形，并由 `mode` 决定形态：

| mode | 位置 | 形状 |
| --- | --- | --- |
| `slot` | 收银员操作台采集槽 | 矩形 |
| `hole` | 消费者大屏圆环内 | 圆形（`Region` 椭圆裁剪） |
| `none` | 隐藏 | — |

注册与识别控件共用一块画面，按当前流程切换显示；大屏注册/识别时画面落在进度圆环内，注册按 1/3、2/3、3/3 推进圆环。

### 运行

```bat
PalmEnrollDemo.exe                 :: 正常模式
PalmEnrollDemo.exe --identify      :: 调试开关：启动 2.5s 后自动进入识别，便于验证叠层
```

依赖：系统已装 **Microsoft Edge WebView2 Runtime**（本机 153.0.4234.48，Win10/11 通常自带）。

### 已验证（2026-11-26）

- 顶栏状态：`采集设备就绪 · 分区 0`
- 点击「刷掌识别」→ 状态切「识别中」→ 原生采集画面**精确落在预览区矩形内** → 日志写入 `开始识别采集`
- `--identify` 自动化开关同样验证通过
- 待补：页面点「注册掌静脉」的完整放手实测（逻辑与识别共用同一桥接路径）

---

## 八、与完整系统（支付）的衔接

本 demo 已完成 **“采集 → 注册 → 1vN 识别”** 设备层闭环。扩展为「刷掌支付」只需：

1. 识别成功后拿到 `template_key`（即注册时的姓名/唯一键）；
2. 收银端调用后端 `POST /api/pay`（见 `03-契约与数据/openapi.yaml`），传入 `template_key / merchant_id / amount_cents / txn_id`；
3. 后端执行余额校验与事务扣款（见 `03-契约与数据/schema.sql` 的 `account`、`txn` 表）；
4. Web 后台查询流水与统计。

> 数据与接口约定见项目根目录：`03-契约与数据/schema.sql`、`03-契约与数据/seed.sql`、`03-契约与数据/openapi.yaml`

---

## 九、支付闭环（D-001，已实现并实测）

### 9.1 链路

```
刷掌识别命中 who（= template_key）
   └─ GET  /api/accounts/by-template/{template_key}   → 推 {type:"account", uid, name, balance_cents}
网页显示「持卡人 + 当前余额」与金额输入框
   └─ 点「确认收款」→ {cmd:"pay", amount_cents, txn_id, template_key}
C#  POST /api/pay {template_key, merchant_id:"m001", amount_cents, txn_id, terminal_id:"POS-01"}
   └─ 推 {type:"payResult", ok, txnId, balance_after_cents, code, msg}
网页显示回执：流水号 / 扣款后余额 / 失败原因
```

### 9.2 关键实现

| 位置 | 说明 |
| --- | --- |
| `Form1.cs` → `QueryAccountAndPush()` | 识别成功立即查账户，异步不阻塞采集 |
| `Form1.cs` → `DoPay()` | `POST /api/pay`，失败把 `code` 一并回推（1002/1003/1004/1005） |
| `ui/app.js` → `parseCents()` | 元转分用字符串解析，**不用 `*100`**（避免 12.1 → 1209.99） |
| `ui/app.js` → `currentTxnId` | 识别时生成；**改金额才换号**，不改金额重复点即触发幂等 |

### 9.3 幂等演示（答辩加分动作）

1. 识别 → 输入 12 → 点「确认收款」→ 成功，余额减少；
2. **不改金额**再点一次 → 返回 `1005 重复交易`，回执显示"未扣款"；
3. 改金额后再点 → 新流水号，正常扣款。

### 9.4 调试开关

```bat
PalmEnrollDemo.exe --identify    :: 2.5s 后自动识别，验证画面叠层
PalmEnrollDemo.exe --paytest     :: 3s 查账户、5s 扣 12 元，验证 HTTP 全链路（无需手掌）
```

### 9.5 实测记录（2026-12-03）

```
10:16:23  发起收款：12.00 元，流水号 T20261203101623888
10:16:23  支付成功：12.00 元 · 流水号 T20261203101623888 · 余额 38.00 元
```

界面回执同步显示 `流水号` 与 `扣款后余额 38.00 元`，顶栏文案为 `匹配库就绪 · 分区 0`（中性色，不再冒充设备就绪）。

> **演示前重置数据**：`python 02-代码/backend/init_db.py --reset`，余额恢复为 50 元。

---

## 十、双视图设计（消费者大屏 / 收银员操作台）

### 10.1 为什么拆两个视图

消费者不该看到掌纹画面、事件日志、模板键、分区号、余额。屏上只回答四件事：

```
① 现在该做什么   请将手掌悬于感应区（呼吸动画）
② 你是谁         李 *（脱敏，只留首字）
③ 要付多少       ¥ 12.00（76px，屏上最显眼）
④ 成没成         ✓ 支付成功 / ✕ 余额不足
```

### 10.2 两套视图

| 视图 | 入口 | 内容 |
| --- | --- | --- |
| **消费者大屏**（默认） | 启动即是；`F2` 或右上角「操作台」切换 | 品牌、呼吸环、提示语、付款人（脱敏）、应付金额、结果浮层 |
| **操作台**（收银员） | `F2` 或顶栏「返回大屏」 | 采集画面、注册、识别、金额输入、确认收款、事件日志 |

> 采集画面（OCX）**只允许出现在操作台**。C# 侧用 `currentView` 控制：消费者视图下 `ShowPreview()` 直接返回，不发显示指令。

### 10.3 状态流转

```
待机 ──点击屏幕/点「刷掌识别」──▶ 正在识别… ──命中──▶ 李 * ¥12.00
                                                      │
                                       收银员确认收款 ▼
                             ✓ 支付成功 ¥12.00（3 秒后自动回待机）
                             ✕ 余额不足（3 秒后自动回待机）
```

支付成功/失败停留 3 秒后自动返回待机，避免下一位看到上一位的信息。

### 10.4 隐私处理

| 项 | 处理 |
| --- | --- |
| 姓名 | `maskName()` 只留首字 + `*`（小李 → 李*） |
| 余额 | 消费者屏**不显示**，只在操作台显示 |
| 掌纹画面 | 消费者屏完全不出现 |
| 结果停留 | 3 秒自动清除 |

### 10.5 错误码 → 消费者文案

| code | 屏上文案 |
| --- | --- |
| 1002 | 余额不足 |
| 1003 | 超出单笔限额 |
| 1004 | 账户不可用 |
| 1005 | 请勿重复支付 |
| 1001 | 未识别到账户 |

> 技术细节（错误码、模板键、分区）只进操作台日志，不上消费者屏。。
