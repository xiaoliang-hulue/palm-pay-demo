# 刷掌支付 · 管理后台（组员 C）

基于 A 的分层骨架（`web/shared` 公共库 + hash 路由 + 权限守卫）迁入的管理端。
Owner 目录：`web/admin/**`；`web/shared/`、`demo/`、`backend/`、`api/openapi.yaml` 不在本目录改动。

## 一、目录结构

```
web/admin/
├─ index.html        # 单入口：6 个 <template> + 脚本链 + 配置开关
├─ admin.css         # 管理端布局 / 表格 / 弹窗 / 大屏榜单样式
├─ admin.js          # 路由注册、守卫接入、各页面挂载逻辑
├─ mock-bridge.js    # 真实 API / Mock 适配层（含后端离线回落）
├─ mock/data.js      # 本地演示数据：账户 / 商户 / 流水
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

> 后端默认地址 `http://127.0.0.1:5080`（见 `index.html` 顶部 `PALMPAY_CONFIG.API_BASE`）。
> 本轮默认 `USE_MOCK = false`：先启动 B 的 `backend`，再打开后台，六个页面即为真实数据。

## 三、登录与账号

- 演示账号：`admin` / `123456`
- `window.PALMPAY_LOCAL_AUTH = false`：默认走 `POST /api/auth/login`，拿到真实 token。
- 后端没起时，登录页会**自动降级**为本地演示登录（同一组账号），页面同时回落演示数据，不会卡在登录页。
- 未登录访问任何管理路由（`#/dashboard`、`#/users`、`#/merchants`、`#/txns`、`#/stats`、`#/screen`）都会被守卫重定向到 `#/login`。

## 四、真实 API / Mock 切换

开关在 `index.html` 顶部：

```js
window.ADMIN_USE_MOCK = false;   // true 强制演示数据；false 走真实后端（连不上自动回落）
```

> 说明：`shared/config.js` 会重建 `PALMPAY_CONFIG` 且只保留它认识的键，`USE_MOCK` 传不过去，
> 因此适配层读独立的 `window.ADMIN_USE_MOCK`。

| 场景 | 行为 |
| --- | --- |
| 后端在线 | 六个页面走 `/api/*`，顶栏显示「后端已连接」 |
| 后端未起 / 接口 404 | 自动回落到 `mock/data.js`，顶栏显示「后端未连接 · 已切演示数据」并弹一次提示，不白屏 |
| `ADMIN_USE_MOCK = true` | 强制演示数据，完全不发请求 |

适配层 `mock-bridge.js` 对外暴露 `XL.adminApi`：

- `txn.list(params)`：分页 + UID / 商户 / 起止时间筛选
- `stats.get(params)`：汇总交易额、笔数、成功/失败笔数、成功率、按日趋势
- `account.list(params)` / `get` / `create` / `disable`：列表走 `GET /api/accounts`（分页 + keyword）
- `merchant.list()` / `create`：列表走 `GET /api/merchants`（分页）
- `nameOfUid(uid)` / `nameOfMid(mid)`：ID → 名称反查（真实模式用列表缓存，避免混入演示名字）
- `mode()` / `onChange(fn)`：当前数据源状态与变更通知

## 五、页面清单

| 路由 | 页面 | 说明 |
| --- | --- | --- |
| `#/login` | 登录页 | 公开，无守卫 |
| `#/dashboard` | 概览（今日） | 今日交易额 / 笔数 / 成功率 / 在线设备 + 最近 5 笔，只统计今天 |
| `#/users` | 用户管理 | 真实账户列表（支持 UID/姓名/模板键搜索）、新建、停用 |
| `#/merchants` | 商户管理 | 真实商户列表、新建商户 |
| `#/txns` | 交易流水 | 默认今日，5 列表格；UID/商户/日期筛选收进「更多筛选」 |
| `#/stats` | 统计报表 | KPI（含失败笔数）+ 按日趋势条形图，支持按日筛选 |
| `#/screen` | 实时大屏 | 左 2/3 实时画面（`/api/frame`，2 秒轮询）+ 今日指标 + 最新交易 + 收款榜 |

### 今日口径

- 概览的 `from` / `to` 固定传 `今天 00:00:00` / `今天 23:59:59`，不再显示累计值。
- 「在线设备」口径：今日流水里出现过的 `terminal_id` 去重数（后端暂无设备在线接口，先用交易终端近似）。
- 「最近 5 笔」只取今日流水的前 5 条，没有则显示「今日暂无交易」。


## 六、报表口径（对齐契约）

- 成功率取后端 `success_rate`（`success_count / total_count`），不在前端写死 100%。
- 单独展示 `failed_count`（失败笔数）。
- 状态标签：`SUCCESS` 绿、`FAILED` 红、`REVERSED` 橙。
- 按日筛选：`from` / `to` 传 `YYYY-MM-DD 00:00:00` / `23:59:59`。
- 趋势图取 `/api/stats` 的 `daily[].success_amount_cents`，不自行截取日期字符串。

## 七、验证步骤（接真实后端）

1. 启动 B 的 `backend`（默认 5080），浏览器打开 `http://127.0.0.1:5081/admin/index.html`。
2. `admin / 123456` 登录 → 顶栏应显示「后端已连接」。
3. 概览四项都应是今日数据；「今日笔数」应等于 `curl '/api/stats?from=今天 00:00:00&to=今天 23:59:59'` 的 `total_count`。
4. 用户页应能看到刚在收银端注册的账户；商户页应能看到后端商户。
5. 流水页默认只显示今日，点「更多筛选」才出现 UID/商户/日期；表格 5 列、分页正常。
6. 大屏左栏：手掌放上感应区后 2 秒内出现画面；没有帧时显示「等待刷掌」。
7. 停掉后端刷新页面 → 应提示「后端未连接，已切到演示数据」，页面仍有内容。
8. 清空 localStorage 直连 `#/txns` → 应跳 `#/login`。

## 八、已知限制

- 用户/商户列表依赖 B 的 `GET /api/accounts`、`GET /api/merchants`（契约 v1.2 D-015）；后端未实现时自动回落演示数据。
- 大屏画面依赖 B 的 `GET /api/frame`（契约 v1.3）；未实现时停在「等待刷掌」，不影响其它页面。
- 「在线设备」用今日流水的 `terminal_id` 近似，后端没有设备在线状态接口。
- 趋势图当前用 CSS 条形图；本地 `echarts.min.js` 已就位，可后续替换为 ECharts 版本。
- 本包未附真实后端联调截图，需在 B 的 backend 启动后补拍。
