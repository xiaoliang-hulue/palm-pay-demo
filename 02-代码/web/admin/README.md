# 刷掌支付 · 管理后台（组员 C）

基于 A 的分层骨架（`web/shared` 公共库 + hash 路由 + 权限守卫）迁入的管理端。
Owner 目录：`web/admin/**`；`web/shared/`、`demo/`、`backend/`、`api/openapi.yaml` 不在本目录改动。

## 一、目录结构

```
web/admin/
├─ index.html        # 单入口：6 个 <template> + 脚本链 + 配置开关
├─ admin.css         # 管理端布局 / 表格 / 弹窗 / 大屏榜单样式
├─ admin.js          # 路由注册、守卫接入、各页面挂载逻辑
├─ mock-bridge.js    # Mock / 真实 API 适配层（仅 admin 侧，不改 shared）
├─ mock/data.js      # 本地演示数据：5 账户 / 4 商户 / 125 流水
└─ assets/echarts.min.js  # 本地图表库（不走 CDN，断网可用）
```

主题样式复用 `../shared/theme/`，本目录不存放主题副本。

## 二、如何启动

纯静态页面，需要一个本地静态服务器（直接双击 `file://` 打开时，部分浏览器会拦截外部脚本）：

```bash
# 在 web/ 目录任选其一
npx serve .
# 或
python -m http.server 5081
```

然后访问：

```
http://127.0.0.1:5081/admin/index.html
```

> 后端真实服务默认地址 `http://127.0.0.1:5080`（见 `index.html` 顶部 `PALMPAY_CONFIG`）。

## 三、登录与账号

- 演示账号：`admin` / `123456`
- 顶部 `window.PALMPAY_LOCAL_AUTH = true`：本地鉴权，后端未启动也能登录演示；
  接真实后端时改为 `false`，走 `POST /api/auth/login`。
- 未登录访问任何管理路由（`#/dashboard`、`#/users`、`#/merchants`、`#/txns`、`#/stats`、`#/screen`）都会被守卫重定向到 `#/login`。

## 四、Mock / 真实 API 切换

开关在 `index.html` 顶部 `window.PALMPAY_CONFIG.USE_MOCK`：

| 值 | 行为 |
| --- | --- |
| `true`（默认） | 读 `mock/data.js`，本地模拟流水/报表/账户/商户接口，无需后端 |
| `false` | 透传 `XL.api.*` 真实后端；后端未起时页面给出友好提示，不白屏 |

适配层 `mock-bridge.js` 对外暴露 `XL.adminApi`：

- `txn.list(params)`：分页 + UID / 商户 / 起止时间筛选
- `stats.get(params)`：汇总交易额、笔数、成功/失败笔数、成功率、按日趋势
- `account.list / get / create / disable`
- `merchant.list / create`
- `nameOfUid(uid)` / `nameOfMid(mid)`：ID → 名称反查

## 五、页面清单

| 路由 | 页面 | 说明 |
| --- | --- | --- |
| `#/login` | 登录页 | 公开，无守卫 |
| `#/dashboard` | 概览 | 累计交易额 / 笔数 / 成功率 / 活跃账户 + 最近交易 |
| `#/users` | 用户管理 | 账户列表、新建账户、停用账户 |
| `#/merchants` | 商户管理 | 商户列表、新建商户 |
| `#/txns` | 交易流水 | UID / 商户 / 日期筛选 + 分页 |
| `#/stats` | 统计报表 | KPI + 按日趋势条形图，支持按日筛选 |
| `#/screen` | 实时大屏 | 今日指标、最新交易、商户收款榜（5 秒刷新） |

## 六、报表口径（对齐契约）

- 成功率取后端 `success_rate`（`success_count / total_count`），不在前端写死 100%。
- 单独展示 `failed_count`（失败笔数）。
- 状态标签：`SUCCESS` 绿、`FAILED` 红、`REVERSED` 橙。
- 按日筛选：`from` / `to` 传 `YYYY-MM-DD 00:00:00` / `23:59:59`。
- 趋势图取 `/api/stats` 的 `daily[].success_amount_cents`，不自行截取日期字符串。

## 七、已知限制

- 真实后端暂无账户列表、商户列表接口；`USE_MOCK=false` 时这两页会提示「后端未连接」，仍可新建。
- 趋势图当前用 CSS 条形图；本地 `echarts.min.js` 已就位，可后续替换为 ECharts 版本。
