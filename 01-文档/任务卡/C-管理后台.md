# 组员 C · 任务卡 · 管理后台

| 项 | 内容 |
| --- | --- |
| 角色 | 管理后台唯一 owner：页面迁入 `02-代码/web/admin` + 权限隔离 + 报表口径 |
| 总时长 | 5 节课 × 85 分钟（75 干活 + 10 发包回执） |
| 你的 owner 目录 | `02-代码/web/admin/**` |
| 目标架构 | **C 的页面内容 + A 的分层骨架**（shared 复用 + 路由守卫） |
| 一句话目标 | 未登录进不了后台；登录后 6 个页面可用；报表数字能对上流水 |

---

## 1. 边界

**你能改**：`02-代码/web/admin/`（页面、样式、页面级 JS、mock、assets）
**你不要改**：`02-代码/web/shared/`（A 的公共库，要改提补丁）、`02-代码/device/`（A 的）、`02-代码/backend/`（B 的）、`03-契约与数据/openapi.yaml`（A 冻结）

---

## 2. 五节课排期

| 节次 | 任务 | 交付物 | 验收标准 |
| --- | --- | --- | --- |
| **第 1 节** | 你已有的 5 页 + 大屏迁入 `02-代码/web/admin/`，统一引 shared 主题 | `web-admin-v1.zip` | 6 个页面都能开，样式不变，无重复主题文件 |
| **第 2 节** | 权限隔离：登录页 + `requiresAdmin` 守卫 | `web-admin-v2.zip` | 清 localStorage 后访问任何管理页都被拦到登录页 |
| **第 3 节** | 报表口径对齐 D-005/D-006 | `web-admin-v3.zip` | 成功率 < 100% 能显示；按日筛选不漏单 |
| **第 4 节** | Mock → 真实 API 切换 | `web-admin-v4.zip` | 后端起来后能取真实数据 |
| **第 5 节** | 深色模式 + 交付说明 | `web-admin-v5.zip` | 浅/深两套不破版 |

---

## 3. 任务详细描述

### 第 1 节 · 迁入 02-代码/web/admin（约 70 分钟）

你现有的包结构：

```
admin/index.html  merchants.html  users.html  txn.html  stats.html  screen.html
admin/css/admin.css
admin/js/{common,users,merchants,txn,stats,screen,gen-mock}.js
admin/mock/{data.js, data.json}
admin/theme/（整份主题副本 + echarts + lucide）
```

目标结构（已在 `02-代码/web/admin/` 里搭好骨架）：

```
02-代码/web/admin/
├─ index.html          # 单入口：内含 6 个 <template> + hash 路由
├─ admin.css           # 已存在，合并你的样式进来
├─ admin.js            # 已存在路由/守卫/页面逻辑，把你的 JS 合并进来
├─ mock/data.js        # 你的 mock 数据搬这里
├─ assets/echarts.min.js   # 从 theme/assets 搬出来
└─ （主题走 ../shared/theme/，不要再放副本）
```

**迁移步骤**

1. 把你 5 个页面的 **body 内容**逐个搬进 `02-代码/web/admin/index.html` 的对应 `<template>`：
   - `users.html` → `tpl-users`
   - `merchants.html` → `tpl-merchants`
   - `txn.html` → `tpl-txns`
   - `stats.html` → `tpl-stats`
   - `index.html`（概览）→ `tpl-dashboard`
   - `screen.html` → 新增一个 `#/screen` 路由（P2，最后做）
2. 把你的 `js/*.js` 逻辑合并进 `02-代码/web/admin/admin.js` 的对应 `xxMounted()` 函数
3. 合并 `css/admin.css`（同选择器以你的样式为准）
4. **删掉 `admin/theme/` 整份副本**，页面改为：
   ```html
   <link rel="stylesheet" href="../shared/theme/colors_and_type.css">
   <link rel="stylesheet" href="../shared/theme/components.css">
   <link rel="stylesheet" href="../shared/theme/utilities.css">
   ```
5. `echarts.min.js` 移到 `02-代码/web/admin/assets/`，页面引 `assets/echarts.min.js`

> 如果时间紧：**保留你的多页面结构也行**，但主题必须统一引 `../shared/theme/`，且每个页面都要加权限守卫（见第 2 节）。二选一，第 1 节末在群里说明你选了哪种。

---

### 第 2 节 · 权限隔离（约 70 分钟）

`02-代码/web/shared/router.js` 已实现守卫，`02-代码/web/shared/auth.js` 已实现登录与 session。你要做的是**接上并验证**：

**① 打开真登录**

`02-代码/web/admin/index.html` 顶部现在有：

```js
window.PALMPAY_LOCAL_AUTH = true;   // 演示：本地校验 admin/123456
```

第 2 节改为 `false`，走真实后端 `POST /api/auth/login`（`auth.js` 已写好）。保留这个开关，后端没起时能切回 `true` 演示。

**② 确认路由 meta**

每个管理路由都应有：

```js
{ path: '/txns', template: ..., mounted: txnsMounted,
  meta: { requiresAdmin: true, redirect: '#/login' } }
```

登录页 `/login` **不带 meta**（公开，不被拦截）——不要做成"全站都要登录"，否则登录页自己也会被拦，直接死循环。

**③ 三条必测**

| 测试 | 操作 | 期望 |
| --- | --- | --- |
| 未登录直连 | 清 localStorage → 地址栏输 `#/txns` | 自动跳 `#/login` |
| 登录后进入 | `admin/123456` 登录 | 正常进 `#/dashboard` |
| 退出后回退 | 点退出 → 浏览器后退 | 仍在登录页，不回管理页 |

**④ 侧边栏不泄露入口**

未登录时侧边栏根本不该渲染（因为你被重定向到登录页了，页面里没有侧边栏）。

---

### 第 3 节 · 报表口径对齐（约 70 分钟）

B 在第 2 节会把失败交易落库（`status='FAILED'`）、并统一时间格式。你要跟着改：

| 指标 | 改法 |
| --- | --- |
| 成功率 | 用 `success_count / total_count`（后端已返回 `success_rate`），**不要自己写 100%** |
| 失败笔数 | 新增显示 `failed_count`，卡片或表格加一列 |
| 状态标签 | `SUCCESS` 绿、`FAILED` 红，别只判断"是否成功"导致失败行空白 |
| 按日筛选 | `from`/`to` 传 `YYYY-MM-DD 00:00:00` / `23:59:59`（B 统一后的格式） |
| 趋势图 | 用 `/api/stats` 的 `daily[].success_amount_cents`，**不要自己按字符串截取日期** |

**验收**：造 3 笔成功 + 2 笔失败 → 后台显示 5 笔、成功率 60%、趋势图当天有 5 笔。

---

### 第 4 节 · Mock → 真实 API（约 70 分钟）

1. 保留 `USE_MOCK` 开关，放在 `02-代码/web/admin/config.js`（或 `index.html` 顶部）：
   ```js
   window.ADMIN_CONFIG = { USE_MOCK: true, API_BASE: 'http://127.0.0.1:5080' };
   ```
2. `USE_MOCK=true` 时读 `mock/data.js`；`false` 时走 `XL.api.*`
3. 保证两种模式**页面结构一致**（不要 Mock 有数据、真实模式空白）
4. 后端没起时给出友好提示：「后端未启动，已切到演示数据」，而不是白屏

---

### 第 5 节 · 深色模式 + 交付（约 70 分钟）

1. `<html data-theme="dark">` 切换，检查 6 个页面不破版（表头、图表、卡片边框）
2. 写 `02-代码/web/admin/README.md`：怎么启动、怎么切 Mock、账号密码、页面清单
3. 发 `web-admin-v5.zip`

---

## 4. 资源文件

| 文件 | 用途 |
| --- | --- |
| `04-交付/队友回传/管理后台-完成版.zip` | **你的成果**：5 页 + 大屏 + Mock + ECharts，迁入的源材料 |
| `02-代码/web/admin/index.html` | A 搭的骨架：6 个 `<template>` + 登录页 |
| `02-代码/web/admin/admin.js` | A 写的路由注册、守卫、页面逻辑示例（可覆盖） |
| `02-代码/web/admin/admin.css` | A 写的布局样式（侧边栏/顶栏/表格/条形图） |
| `02-代码/web/shared/router.js` | **权限守卫实现**：`meta.requiresAdmin` + `location.replace` |
| `02-代码/web/shared/auth.js` | 登录、session、`isAdmin()`、`token()` |
| `02-代码/web/shared/api.js` | 统一 fetch 封装 + `XL.api.txn.list / stats.get / account.*` |
| `02-代码/web/shared/utils.js` | `fmtMoney`（分→元）、`fmtTime`、`parseCents` |
| `02-代码/web/shared/theme/` | 小亮主题（唯一副本，不要再复制） |
| `03-契约与数据/openapi.yaml` | 字段名、分页参数、错误码 |
| `04-交付/队友回传/组员D-测试交付-交付包+(1).zip` → `testrig/gen_demo_data.py` | 生成 77 笔演示数据，报表好看 |
| 同上 → `assets/screens/` | 已有截图，做交付说明可引用 |

---

## 5. 附：主题类名速查（小亮主题，直接抄）

| 组件 | 用法 |
| --- | --- |
| 按钮 | `<button class="btn btn-primary">`，尺寸 `btn-sm` / `btn-lg`，无边框 `btn-ghost` |
| 卡片 | `<div class="card card-default">`（24px 内边距） |
| 输入框 | `<input class="input">` |
| 表格 | `<table class="table table-striped">` |
| 标签 | `<span class="tag tag-success tag-pill">`、`<span class="badge success">` |
| 状态点 | `<span class="status-dot status-dot--ok">` |
| 弹窗/提示 | `XL.openModal('#id')`、`XL.showToast({type:'success',title:'已保存'})` |
| 标题 | `.xl-h1` `.xl-h3` `.xl-body` `.xl-caption` |
| 图标 | `<i data-lucide="users"></i>` + `lucide.createIcons()` |

深色模式：`<html data-theme="dark">` 即可，不用另写样式。
`theme/` 是生成产物**不要手改**；要定制就覆盖 `:root` 变量。

---

## 6. 发包模板

```
文件名：C-后台-v1-1201-1540.zip
内容：02-代码/web/admin/（不含 node_modules 之类）+ CHANGELOG.md
CHANGELOG：
  做了什么：6 页迁入 02-代码/web/admin，主题统一引 ../shared/theme
  怎么验证：直接用浏览器打开 02-代码/web/admin/index.html，6 个菜单都能点
  已知问题：大屏页还没迁
```

---

## 6. 红线与降级

**绝不能砍**：登录页、权限守卫（未登录进不去）、流水页、报表数字与流水一致。

**时间不够先砍**：大屏 `screen.html` → 深色模式 → 商户新建（保留列表）→ 趋势图（保留数字卡片）。

---

## 7. 依赖关系

| 你等谁 | 什么时候 | 等不到怎么办 |
| --- | --- | --- |
| B 的 D-005/D-006 修复 | 第 3 节 | 先用 Mock 数据造失败记录，页面逻辑先写完 |
| B 的 D-003 口径（模板键可空） | 第 4 节 | 表单先保留"模板键"字段，标注"可空" |
| A 的 shared 库 | 已就绪，不等 | — |

**别人等你**：D 第 3 节要截图、A 第 4 节架构文档要引用你的目录结构。
