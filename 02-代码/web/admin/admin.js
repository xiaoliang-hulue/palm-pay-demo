/**
 * 管理端入口（独立构建入口：admin 端口 = 5081）
 * ==============================================
 * - 登录页 #/login 公开（无守卫）
 * - 其余管理路由 meta.requiresAdmin = true
 * - 数据统一走 XL.adminApi（USE_MOCK 时本地 Mock，否则透传真实后端）
 * - 模板 HTML 在脚本加载时一次性读入闭包，之后布局重写 body 不再影响模板
 */
(function () {
    var XL = window.XL;
    var $ = XL.utils.$, $$ = XL.utils.$$;
    var API = XL.adminApi;

    // ---------- 状态标签 ----------
    var TXN_TAG = {
        SUCCESS:  { cls: 'success', text: '成功' },
        FAILED:   { cls: 'error',   text: '失败' },
        REVERSED: { cls: 'warning', text: '已冲正' }
    };
    var ACCOUNT_TAG = {
        ACTIVE:   { cls: 'success', text: '正常' },
        DISABLED: { cls: 'muted',   text: '已停用' }
    };
    function txnTag(s) {
        var m = TXN_TAG[s] || { cls: 'muted', text: s || '—' };
        return '<span class="tag tag-' + m.cls + ' tag-pill">' + m.text + '</span>';
    }
    function accountTag(s) {
        var m = ACCOUNT_TAG[s] || { cls: 'muted', text: s || '—' };
        return '<span class="tag tag-' + m.cls + ' tag-pill">' + m.text + '</span>';
    }

    // ---------- 模板快照（启动时一次性读取，避免 body 重写后模板被销毁）----------
    var T = {};
    ['tpl-login', 'tpl-layout', 'tpl-dashboard', 'tpl-users', 'tpl-merchants',
     'tpl-txns', 'tpl-stats', 'tpl-screen'].forEach(function (id) {
        var el = document.getElementById(id);
        T[id] = el ? el.innerHTML : '';
    });

    function toast(type, title, msg) {
        if (XL.showToast) XL.showToast({ type: type, title: title, message: msg });
        else alert(title + '：' + msg);
    }

    // ---------- 布局：接管 body，挂侧栏/顶栏，把页面片段填进内部 #outlet ----------
    function renderLayout(pageTpl, title, sub) {
        stopScreenTimer();
        document.body.innerHTML = T['tpl-layout'];
        XL.router.setOutlet($('#outlet'));

        var path = (location.hash || '#/').replace(/^#/, '').split('?')[0] || '/';
        $$('[data-route]').forEach(function (a) {
            a.classList.toggle('active', path === a.getAttribute('data-route'));
        });

        var s = XL.auth.session();
        if ($('#userInfo')) $('#userInfo').textContent = '管理员：' + (s ? s.username : '—');
        $('#btnLogout').addEventListener('click', function () {
            XL.auth.logout();
            document.body.innerHTML = T['tpl-login'];
            location.hash = '#/login';
        });

        $('#pageTitle').textContent = title || '页面';
        $('#pageSub').textContent = sub || '——';

        if (window.lucide) window.lucide.createIcons();

        // 数据源状态：真实 / 演示 / 后端离线自动回落
        renderBackendStatus();

        $('#outlet').innerHTML = pageTpl;
    }

    // ---------- 数据源状态条 ----------
    function renderBackendStatus() {
        var el = $('#backendStatus');
        if (!el) return;
        var m = API.mode();
        var dot = document.querySelector('.status-pill .status-dot');
        if (m === 'mock') {
            el.textContent = '演示数据（Mock）';
            if (dot) dot.className = 'status-dot status-dot--warn';
        } else if (m === 'fallback') {
            el.textContent = '后端未连接 · 已切演示数据';
            if (dot) dot.className = 'status-dot status-dot--warn';
        } else {
            el.textContent = '后端已连接';
            if (dot) dot.className = 'status-dot status-dot--ok';
        }
    }

    var lastMode = null;
    API.onChange(function (s) {
        renderBackendStatus();
        if (s.fallback && lastMode !== 'fallback') {
            toast('warning', '后端未连接', '已自动切换到本地演示数据，功能可继续演示');
        }
        lastMode = s.mode;
    });

    // ---------- 登录页（公开）----------
    function loginMounted() {
        // 退出后可能残留上一帧管理壳，确保登录页独占 body
        if (!$('#loginUser')) document.body.innerHTML = T['tpl-login'];
        $('#loginUser').focus();
        $('#btnLogin').addEventListener('click', doLogin);
        $('#loginPass').addEventListener('keydown', function (e) {
            if (e.key === 'Enter') doLogin();
        });
    }
    async function doLogin() {
        var u = $('#loginUser').value.trim();
        var p = $('#loginPass').value;
        try {
            await XL.auth.login(u, p);
            location.hash = '#/dashboard';
        } catch (err) {
            // 后端没起：降级为本地演示登录，数据层会自动回落 Mock
            if (err && (err.http === 0 || err.code === 5000)) {
                window.PALMPAY_LOCAL_AUTH = true;
                try {
                    await XL.auth.login(u, p);
                    toast('warning', '后端未启动', '已使用本地演示登录，页面展示演示数据');
                    location.hash = '#/dashboard';
                    return;
                } catch (_) { /* 账号密码也不对，走下面的提示 */ }
                finally { window.PALMPAY_LOCAL_AUTH = false; }
            }
            toast('error', '登录失败', err.msg || err.message);
        }
    }

    // ---------- 概览仪表盘（今日口径） ----------
    async function dashboardMounted() {
        renderLayout(T['tpl-dashboard'], '概览 · 今日', XL.utils.today());

        var today = XL.utils.today();
        var range = { from: today + ' 00:00:00', to: today + ' 23:59:59' };

        try {
            var stats = await API.stats.get(range);
            $('#statAmount').textContent = XL.utils.fmtMoney(stats.total_amount_cents || 0);
            $('#statCount').textContent = stats.total_count || 0;
            $('#statRate').textContent = Math.round((stats.success_rate || 0) * 100);
            $('#statAmountSub').textContent = '成功 ' + (stats.success_count || 0) + ' / 失败 ' + (stats.failed_count || 0);
        } catch (_) {
            $('#statAmount').textContent = '0.00';
            $('#statCount').textContent = '0';
            $('#statRate').textContent = '0';
            $('#statAmountSub').textContent = '成功 0 / 失败 0';
        }

        var items = [];
        try {
            var txns = await API.txn.list({ page: 1, size: 100, from: range.from, to: range.to });
            items = txns.items || [];
        } catch (_) {}

        // 在线设备：今日流水里出现过的终端数（后端暂未提供设备接口）
        var terminals = {};
        items.forEach(function (t) { if (t.terminal_id) terminals[t.terminal_id] = 1; });
        $('#statDevices').textContent = Object.keys(terminals).length;

        var tbody = $('#txnRecent'); tbody.innerHTML = '';
        items.slice(0, 5).forEach(function (t) {
            tbody.insertAdjacentHTML('beforeend',
                '<tr>' +
                '<td><code>' + t.txn_id + '</code></td>' +
                '<td>' + API.nameOfUid(t.uid) + '</td>' +
                '<td>' + API.nameOfMid(t.merchant_id) + '</td>' +
                '<td class="num">¥' + XL.utils.fmtMoney(t.amount_cents) + '</td>' +
                '<td>' + txnTag(t.status) + '</td>' +
                '<td class="mono">' + XL.utils.fmtTime(t.created_at) + '</td>' +
                '</tr>');
        });
        if (!items.length) {
            tbody.innerHTML = '<tr><td colspan="6" class="empty-cell">今日暂无交易</td></tr>';
        }
    }

    // ---------- 用户管理 ----------
    async function usersMounted() {
        renderLayout(T['tpl-users'], '用户管理', '已注册掌静脉账户');
        $('#btnNewUser').addEventListener('click', promptCreateUser);
        $('#btnUserSearch').addEventListener('click', function () { refreshUsers($('#fUserKw').value.trim()); });
        $('#fUserKw').addEventListener('keydown', function (e) {
            if (e.key === 'Enter') refreshUsers($('#fUserKw').value.trim());
        });
        await refreshUsers();
    }
    async function refreshUsers(keyword) {
        var tbody = $('#userTbl'); tbody.innerHTML = '';
        var list;
        try {
            list = await API.account.list({ keyword: keyword || '' });
        } catch (_) {
            tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">后端未连接，暂无用户数据</td></tr>';
            return;
        }
        if (!list.length) {
            tbody.innerHTML = '<tr><td colspan="7" class="empty-cell">暂无账户</td></tr>';
            return;
        }
        list.forEach(function (u) {
            tbody.insertAdjacentHTML('beforeend',
                '<tr>' +
                '<td><code>' + u.uid + '</code></td>' +
                '<td>' + XL.utils.safeText(u.name) + '</td>' +
                '<td>' + XL.utils.safeText(u.template_key) + '</td>' +
                '<td>¥' + XL.utils.fmtMoney(u.balance_cents) + '</td>' +
                '<td>' + accountTag(u.status) + '</td>' +
                '<td class="mono">' + XL.utils.fmtTime(u.created_at) + '</td>' +
                '<td>' + (u.status === 'DISABLED'
                    ? '<span class="xl-caption">已停用</span>'
                    : '<button class="btn btn-ghost btn-sm" data-disable="' + u.uid + '">停用</button>') + '</td>' +
                '</tr>');
        });
        tbody.onclick = function (e) {
            var t = e.target.closest('[data-disable]'); if (!t) return;
            var uid = t.getAttribute('data-disable');
            if (confirm('确认停用账户 ' + uid + '？停用后不可扣款。')) {
                API.account.disable(uid).then(refreshUsers)
                    .catch(function (err) { toast('error', '操作失败', err.msg || err.message); });
            }
        };
    }
    function promptCreateUser() {
        var html = '<div class="modal-mask">' +
            '<div class="modal">' +
              '<h3>新建账户</h3>' +
              '<div class="modal-body">' +
                '<label class="field-label">UID</label><input class="input" id="muUid" placeholder="如 u1004">' +
                '<label class="field-label" style="margin-top:10px">姓名</label><input class="input" id="muName">' +
                '<label class="field-label" style="margin-top:10px">模板键（可空，默认同 UID）</label><input class="input" id="muKey" placeholder="通常与 UID 相同">' +
                '<label class="field-label" style="margin-top:10px">初始余额（元）</label><input class="input" id="muBal" value="0">' +
              '</div>' +
              '<div class="modal-actions">' +
                '<button class="btn btn-ghost" id="muCancel">取消</button>' +
                '<button class="btn btn-primary" id="muOk">创建</button>' +
              '</div>' +
            '</div></div>';
        document.body.insertAdjacentHTML('beforeend', html);
        var uid = $('#muUid'), name = $('#muName'), key = $('#muKey'), bal = $('#muBal');
        uid.addEventListener('input', function () { if (!key.value) key.value = uid.value; });
        $('#muCancel').addEventListener('click', function () { $('.modal-mask').remove(); });
        $('#muOk').addEventListener('click', async function () {
            try {
                await API.account.create({
                    uid: uid.value.trim(),
                    name: name.value.trim(),
                    template_key: key.value.trim() || uid.value.trim(),
                    init_balance_cents: XL.utils.parseCents(bal.value) || 0
                });
                $('.modal-mask').remove();
                refreshUsers();
            } catch (err) { toast('error', '创建失败', err.msg || err.message); }
        });
        $('#muUid').focus();
    }

    // ---------- 商户管理 ----------
    async function merchantsMounted() {
        renderLayout(T['tpl-merchants'], '商户管理', '收银台所属商户');
        $('#btnNewMerchant').addEventListener('click', promptCreateMerchant);
        await refreshMerchants();
    }
    async function refreshMerchants() {
        var tbody = $('#merchantTbl'); tbody.innerHTML = '';
        var list;
        try { list = await API.merchant.list(); }
        catch (_) {
            tbody.innerHTML = '<tr><td colspan="5" class="empty-cell">后端未连接，点击右上角「新建商户」添加</td></tr>';
            return;
        }
        if (!list.length) {
            tbody.innerHTML = '<tr><td colspan="5" class="empty-cell">暂无商户</td></tr>';
            return;
        }
        list.forEach(function (m) {
            tbody.insertAdjacentHTML('beforeend',
                '<tr>' +
                '<td><code>' + m.merchant_id + '</code></td>' +
                '<td>' + XL.utils.safeText(m.name) + '</td>' +
                '<td><span class="tag tag-primary tag-pill">分区 ' + (m.partition_id || 0) + '</span></td>' +
                '<td>¥' + XL.utils.fmtMoney(m.balance_cents) + '</td>' +
                '<td>' + accountTag(m.status) + '</td>' +
                '</tr>');
        });
    }
    function promptCreateMerchant() {
        var html = '<div class="modal-mask"><div class="modal">' +
            '<h3>新建商户</h3>' +
            '<div class="modal-body">' +
              '<label class="field-label">商户 ID</label><input class="input" id="mmId" placeholder="如 m004">' +
              '<label class="field-label" style="margin-top:10px">名称</label><input class="input" id="mmName">' +
              '<label class="field-label" style="margin-top:10px">分区</label><input class="input" id="mmPart" value="0">' +
            '</div>' +
            '<div class="modal-actions">' +
              '<button class="btn btn-ghost" id="mmCancel">取消</button>' +
              '<button class="btn btn-primary" id="mmOk">创建</button>' +
            '</div></div></div>';
        document.body.insertAdjacentHTML('beforeend', html);
        $('#mmCancel').addEventListener('click', function () { $('.modal-mask').remove(); });
        $('#mmOk').addEventListener('click', async function () {
            try {
                await API.merchant.create({
                    merchant_id: $('#mmId').value.trim(),
                    name: $('#mmName').value.trim(),
                    partition_id: parseInt($('#mmPart').value, 10) || 0
                });
                $('.modal-mask').remove();
                refreshMerchants();
            } catch (err) { toast('error', '创建失败', err.msg || err.message); }
        });
    }

    // ---------- 交易流水（默认今日，筛选可收起） ----------
    async function txnsMounted() {
        renderLayout(T['tpl-txns'], '交易流水', '默认展示今日 · 需要时展开更多筛选');
        var today = XL.utils.today();
        $('#fFrom').value = today;
        $('#fTo').value = today;

        $('#btnMoreFilter').addEventListener('click', function () {
            var panel = $('#filterPanel');
            panel.hidden = !panel.hidden;
            this.classList.toggle('is-on', !panel.hidden);
        });
        $('#btnSearch').addEventListener('click', function () { reloadTxns(1); });
        $('#btnReset').addEventListener('click', function () {
            var d = XL.utils.today();
            $('#fUid').value = ''; $('#fMerchant').value = '';
            $('#fFrom').value = d; $('#fTo').value = d;
            reloadTxns(1);
        });
        // 先加载账户/商户，填名称缓存；失败不影响流水
        try { await API.account.list(); } catch (_) {}
        try { await API.merchant.list(); } catch (_) {}
        reloadTxns(1);
    }
    var txnPage = 1;
    async function reloadTxns(page) {
        txnPage = page || 1;
        var fromDay = $('#fFrom').value;
        var toDay = $('#fTo').value;
        var params = {
            page: txnPage, size: 10,
            uid: $('#fUid').value.trim(),
            merchant_id: $('#fMerchant').value.trim(),
            from: fromDay ? fromDay + ' 00:00:00' : '',
            to: toDay ? toDay + ' 23:59:59' : ''
        };
        var today = XL.utils.today();
        var hint = $('#txnRangeHint');
        if (hint) hint.textContent = (fromDay === today && toDay === today) ? '今日' : (fromDay || toDay ? (fromDay || '…') + ' ~ ' + (toDay || '…') : '全部');

        var tbody = $('#txnTbl'); tbody.innerHTML = '';
        var r;
        try { r = await API.txn.list(params); }
        catch (_) {
            tbody.innerHTML = '<tr><td colspan="5" class="empty-cell">无数据（后端未连接）</td></tr>';
            return;
        }
        (r.items || []).forEach(function (t) {
            tbody.insertAdjacentHTML('beforeend',
                '<tr>' +
                '<td><code>' + t.txn_id + '</code></td>' +
                '<td>' + API.nameOfUid(t.uid) + '<span class="xl-caption" style="color:var(--color-text-muted)">（' + t.uid + '）</span></td>' +
                '<td>' + API.nameOfMid(t.merchant_id) + '</td>' +
                '<td>¥' + XL.utils.fmtMoney(t.amount_cents) + '</td>' +
                '<td>' + txnTag(t.status) + '</td>' +
                '</tr>');
        });
        if (!(r.items || []).length) {
            tbody.innerHTML = '<tr><td colspan="5" class="empty-cell">暂无符合条件的流水</td></tr>';
        }
        var total = r.total || 0;
        var totalPages = Math.max(1, Math.ceil(total / (params.size || 10)));
        var pg = $('#pagination');
        pg.innerHTML = '共 <strong>' + total + '</strong> 条 · 第 ' + txnPage + '/' + totalPages + ' 页';
        if (txnPage > 1) pg.insertAdjacentHTML('beforeend', '<button class="btn btn-ghost btn-sm" data-p="' + (txnPage - 1) + '">上一页</button>');
        if (txnPage < totalPages) pg.insertAdjacentHTML('beforeend', '<button class="btn btn-ghost btn-sm" data-p="' + (txnPage + 1) + '">下一页</button>');
        pg.onclick = function (e) { var t = e.target.closest('[data-p]'); if (t) reloadTxns(parseInt(t.getAttribute('data-p'), 10)); };
    }

    // ---------- 统计报表 ----------
    async function statsMounted() {
        renderLayout(T['tpl-stats'], '统计报表', '经营数据汇总');
        $('#btnStatLoad').addEventListener('click', reloadStats);
        reloadStats();
    }
    async function reloadStats() {
        var params = {
            from: $('#sFrom').value ? $('#sFrom').value + ' 00:00:00' : '',
            to:   $('#sTo').value   ? $('#sTo').value   + ' 23:59:59' : ''
        };
        var s;
        try { s = await API.stats.get(params); }
        catch (_) {
            $('#statDays').innerHTML = '<p class="xl-caption">后端未连接，无法加载统计数据</p>';
            return;
        }
        $('#sAmt').textContent = XL.utils.fmtMoney(s.total_amount_cents || 0);
        $('#sCnt').textContent = s.total_count || 0;
        $('#sRate').textContent = Math.round((s.success_rate || 0) * 100);
        if ($('#sFailed')) $('#sFailed').textContent = s.failed_count || 0;

        var days = s.daily || [];
        var html = '';
        if (days.length) {
            var max = Math.max.apply(null, days.map(function (d) { return d.success_amount_cents; })) || 1;
            days.forEach(function (d) {
                var h = Math.round((d.success_amount_cents / max) * 100);
                html += '<div class="bar-col">' +
                    '<div class="bar" style="height:' + h + '%">' +
                        '<span class="bar-val">¥' + XL.utils.fmtMoney(d.success_amount_cents) + '</span>' +
                    '</div>' +
                    '<span class="bar-label">' + (d.stat_date || '').slice(5) + '</span>' +
                '</div>';
            });
        }
        $('#statDays').innerHTML = html || '<p class="xl-caption">暂无数据</p>';
    }

    // ---------- 实时大屏（左 2/3 实时画面，2s 轮询）----------
    var screenTimer = null;
    var frameTimer = null;
    function stopScreenTimer() {
        if (screenTimer) { clearInterval(screenTimer); screenTimer = null; }
        if (frameTimer) { clearInterval(frameTimer); frameTimer = null; }
    }
    async function screenMounted() {
        renderLayout(T['tpl-screen'], '实时大屏', '实时画面 · 最新交易');
        await refreshScreen();
        stopScreenTimer();
        screenTimer = setInterval(refreshScreen, 5000);
        refreshFrame();
        frameTimer = setInterval(refreshFrame, 2000);
    }
    function screenClock() {
        var d = new Date(), p = function (n) { return n < 10 ? '0' + n : '' + n; };
        return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
    }
    function showFrameEmpty(text) {
        var img = $('#scFrame');
        var empty = $('#scFrameEmpty');
        var meta = $('#scFrameMeta');
        if (!img || !empty) return;
        img.hidden = true;
        empty.hidden = false;
        if (meta) meta.textContent = text || '等待刷掌';
    }
    async function refreshFrame() {
        if (!document.getElementById('scFrame')) { stopScreenTimer(); return; }
        try {
            var f = await XL.api.get('/api/frame');
            if (!document.getElementById('scFrame')) return;
            if (f && f.image_base64) {
                var img = $('#scFrame');
                img.src = 'data:image/jpeg;base64,' + f.image_base64;
                img.hidden = false;
                $('#scFrameEmpty').hidden = true;
                var age = f.age_ms;
                $('#scFrameMeta').textContent = (age === null || age === undefined)
                    ? '实时画面'
                    : '画面延迟 ' + (Number(age) / 1000).toFixed(1) + ' 秒';
            } else {
                showFrameEmpty('等待刷掌');
            }
        } catch (_) {
            showFrameEmpty('等待刷掌');
        }
    }
    async function refreshScreen() {
        // 页面已离开（DOM 被销毁）则停止刷新
        if (!document.getElementById('scAmount')) { stopScreenTimer(); return; }
        var today = XL.utils.today();
        // 先拉账户/商户，填充 ID→名称缓存，最新交易表才能显示姓名/店名
        var users = 0, merchants = 0;
        try { var ua = await API.account.list(); users = ua.filter(function (a) { return a.status === 'ACTIVE'; }).length; } catch (_) {}
        try { var ma = await API.merchant.list(); merchants = ma.filter(function (m) { return m.status === 'ACTIVE'; }).length; } catch (_) {}

        var all;
        try { all = await API.txn.list({ page: 1, size: 100 }); } catch (_) { return; }
        var items = all.items || [];
        var todayTxns = items.filter(function (t) { return String(t.created_at).slice(0, 10) === today; });
        var successToday = todayTxns.filter(function (t) { return t.status === 'SUCCESS'; });
        var amount = successToday.reduce(function (s, t) { return s + t.amount_cents; }, 0);
        var rate = todayTxns.length ? successToday.length / todayTxns.length : 0;

        $('#scAmount').textContent = XL.utils.fmtMoney(amount);
        $('#scCount').textContent = todayTxns.length;
        $('#scRate').textContent = Math.round(rate * 100);

        $('#scScale').textContent = users + ' / ' + merchants;
        $('#scClock').textContent = screenClock();

        var tbody = $('#scTxn'); tbody.innerHTML = '';
        items.slice(0, 12).forEach(function (t) {
            tbody.insertAdjacentHTML('beforeend',
                '<tr>' +
                '<td><code>' + t.txn_id + '</code></td>' +
                '<td>' + API.nameOfUid(t.uid) + '</td>' +
                '<td>' + API.nameOfMid(t.merchant_id) + '</td>' +
                '<td>¥' + XL.utils.fmtMoney(t.amount_cents) + '</td>' +
                '<td>' + txnTag(t.status) + '</td>' +
                '<td class="mono">' + XL.utils.fmtTime(t.created_at) + '</td>' +
                '</tr>');
        });

        // 商户收款榜（成功交易累计）
        var rank = {};
        items.forEach(function (t) {
            if (t.status !== 'SUCCESS') return;
            rank[t.merchant_id] = (rank[t.merchant_id] || 0) + t.amount_cents;
        });
        var sorted = Object.keys(rank).map(function (mid) { return { mid: mid, amount: rank[mid] }; })
            .sort(function (a, b) { return b.amount - a.amount; }).slice(0, 6);
        var max = sorted.length ? sorted[0].amount : 1;
        $('#scRank').innerHTML = sorted.map(function (r, i) {
            var pct = (r.amount / max * 100).toFixed(1);
            return '<li>' +
                '<span class="rank-badge">' + (i + 1) + '</span>' +
                '<div class="rank-body">' +
                  '<div class="rank-row"><span>' + API.nameOfMid(r.mid) + '</span>' +
                  '<span class="rank-amt">¥' + XL.utils.fmtMoney(r.amount) + '</span></div>' +
                  '<div class="progress sm"><span class="progress-bar" style="width:' + pct + '%"></span></div>' +
                '</div></li>';
        }).join('') || '<li class="empty-cell">暂无收款数据</li>';
    }

    // ---------- 路由注册 ----------
    XL.router.add({ path: '/login', template: T['tpl-login'], mounted: loginMounted });

    XL.router.add({ path: '/dashboard',  mounted: dashboardMounted, meta: { requiresAdmin: true, redirect: '#/login' } });
    XL.router.add({ path: '/users',      mounted: usersMounted,     meta: { requiresAdmin: true, redirect: '#/login' } });
    XL.router.add({ path: '/merchants',  mounted: merchantsMounted, meta: { requiresAdmin: true, redirect: '#/login' } });
    XL.router.add({ path: '/txns',       mounted: txnsMounted,      meta: { requiresAdmin: true, redirect: '#/login' } });
    XL.router.add({ path: '/stats',      mounted: statsMounted,     meta: { requiresAdmin: true, redirect: '#/login' } });
    XL.router.add({ path: '/screen',     mounted: screenMounted,    meta: { requiresAdmin: true, redirect: '#/login' } });

    XL.router.setFallback({ path: '/404', template: '<div style="padding:40px;text-align:center">页面不存在</div>' });

    // ---------- 启动 ----------
    XL.router.setOutlet(document.body);

    // 根路径没有 hash 时按登录态落到默认页，避免直接显示 404
    if (!location.hash || location.hash === '#' || location.hash === '#/') {
        location.hash = XL.auth.isLoggedIn() ? '#/dashboard' : '#/login';
    }

    XL.router.start();
})();
