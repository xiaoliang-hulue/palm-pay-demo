# 刷掌支付演示系统（掌静脉 · Whois U02）

四人小组作业的完整工作区：设备采集壳（C# WinForms）、支付后端（Python 标准库）、管理后台（纯静态）、
消费者大屏（WebView2 页面）、契约与交付文档。

> 本仓库只放**文本源码与文档**。`bin/obj`、厂商 `sdk/`、数据库、掌静脉 `.bin` 数据、`04-交付` 的 zip
> 都不入库（见 `.gitignore`），需要时在本机重新生成或向设备方索取。

---

## 一、目录结构

```
01-文档/            需求、架构、任务分配、验收记录、答辩大纲
02-代码/
  backend/          支付后端（http.server + sqlite3，端口 5080）
  web/              管理后台（admin/）+ 公共主题（shared/）+ 用户端（user/）
  device/           收银端 C# 工程（PalmEnrollDemo）+ 网页界面（PalmEnrollDemo/ui）
03-契约与数据/      openapi.yaml（接口契约，唯一真源）、schema.sql、seed.sql
04-交付/            给队友的任务包、队友回传（不进仓库）
05-素材/            原始素材与掌静脉数据（不进仓库）
launcher.py         一键启动器（自检 + 拉起后端/静态服务/收银端/浏览器）
启动演示.bat        Windows 双击入口（纯 ASCII，调用 launcher.py）
```

## 二、换设备后怎么跑

### 1. 只看界面（无需任何设备，最快）

```powershell
# 消费者大屏（收银端界面，浏览器演示模式，首次识别会走"未注册→注册→支付"完整流程）
python -m http.server 5082 --directory "02-代码/device/PalmEnrollDemo/ui"
# 打开 http://127.0.0.1:5082/index.html
```

```powershell
# 管理后台（六页）
python -m http.server 5081 --directory "02-代码/web"
# 打开 http://127.0.0.1:5081/admin/index.html
```

浏览器里没有 `chrome.webview` 桥，页面会自动降级为演示模式：金额随机生成、注册三次采集进度环、
识别成功后可直接收款，全部是前端模拟，不连硬件。

### 2. 跑后端 API（改接口/查数据时）

```powershell
cd 02-代码/backend
python init_db.py        # 首次建库
python app.py            # 监听 5080
```

管理后台默认请求 `http://127.0.0.1:5080`，起后端后刷新即可看到真实数据。

### 3. 跑真机收银端（需要有 U02 采集仪）

仅 Windows，且必须是 **x86** 平台编译：

1. 安装 .NET Framework 4.5 + Microsoft Edge WebView2 Runtime；
2. 注册两个 32 位 OCX（`whois_enroll_ocx`、`whois_feature_extract`），并把 `web_feature_match.dll`
   （32 位）放到 exe 同目录；
3. `MSBuild 02-代码/device/PalmEnrollDemo.sln /p:Platform=x86`；
4. 双击根目录 `启动演示.bat`。

`launcher.py` 会自检 Python / OCX（按 TypeLib GUID 查注册表）/ WebView2 / exe / 数据库，
全部通过后等 `/api/health` 就绪再打开浏览器；关掉启动器窗口会带走所有子进程。

## 三、约定

- 接口以 `03-契约与数据/openapi.yaml` 为唯一真源，只有集成人可改；改接口先改契约再改实现。
- 端口固定：后端 **5080**、管理后台静态 **5081**、收银端界面预览 **5082**。
- 提交信息用中文，格式 `模块: 做了什么`，例如 `device: 大屏圆环内嵌采集画面`。
- 每轮给队友的任务包用 `任务-{角色}-{模块}-{日期}.zip`，放在 `04-交付/发送包/`（不进仓库）。

## 四、当前进度（最近一轮）

- 消费者大屏：双视图（默认大屏 / F2 操作台）、圆环进度、注册三次采集、注册后自动返回继续支付；
- 收银端：屏上注册（自动建户 + 绑定）、识别后查账户、收款幂等、支付回执；
- 后端：账户/商户/交易/认证/配置等接口，契约 v1.3；
- 管理后台：六页接真实数据；
- 待办：`/api/frame` 全链路大屏实时画面、`POST /api/accounts` 免鉴权（D-016）、schema 的
  `template_key` 去 NOT NULL（D-017）、`/api/enroll` 补 `uid`（D-018）。
