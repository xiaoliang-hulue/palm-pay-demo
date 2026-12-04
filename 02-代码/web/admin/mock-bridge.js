/**
 * 管理端数据适配层（仅作用于 web/admin，不改 web/shared）
 * ==================================================================
 * - 默认走真实后端；后端未启动 / 接口未就绪时自动回落 Mock，并通知界面。
 * - 开关优先级：window.ADMIN_USE_MOCK（admin 入口显式声明）> PALMPAY_CONFIG.USE_MOCK
 *   （shared/config.js 会重建配置对象，只保留它认识的键，因此 admin 侧用独立全局）。
 * - 两种模式返回结构保持一致：
 *   流水/报表按 openapi.yaml；账户、商户列表统一返回数组（适配层内部取 items）。
 * - 金额一律「分」，时间格式 YYYY-MM-DD HH:MM:SS。
 */
(function (global) {
    var C = global.PALMPAY_CONFIG || {};
    var MOCK = global.MOCK_DATA || null;

    var startMock = (typeof global.ADMIN_USE_MOCK === 'boolean') ? global.ADMIN_USE_MOCK : (C.USE_MOCK === true);
    var state = { mock: startMock, fallback: false, reason: '' };
    var listeners = [];
    var names = { accounts: {}, merchants: {} };

    // 演示数据固定写死在 11 月；整体平移到今天，保证离线演示时「今日」页不是空的
    (function shiftMockToToday() {
        if (!MOCK || !MOCK.txns || !MOCK.txns.length) return;
        var latest = '';
        MOCK.txns.forEach(function (t) {
            var d = String(t.created_at).slice(0, 10);
            if (d > latest) latest = d;
        });
        if (!latest) return;
        var now = new Date();
        var p = function (n) { return n < 10 ? '0' + n : '' + n; };
        var today = now.getFullYear() + '-' + p(now.getMonth() + 1) + '-' + p(now.getDate());
        var diff = Math.round((new Date(today.replace(/-/g, '/')) - new Date(latest.replace(/-/g, '/'))) / 86400000);
        if (!diff || diff < 0) return;
        MOCK.txns.forEach(function (t) {
            var d = new Date(String(t.created_at).replace(/-/g, '/'));
            d.setDate(d.getDate() + diff);
            t.created_at = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
                + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
        });
    })();

    function mode() {
        if (state.fallback) return 'fallback';
        return state.mock ? 'mock' : 'real';
    }
    function snapshot() {
        return { mock: state.mock || state.fallback, fallback: state.fallback, reason: state.reason, mode: mode() };
    }
    function notify() {
        var s = snapshot();
        listeners.forEach(function (fn) { try { fn(s); } catch (_) {} });
    }
    function onChange(fn) { if (typeof fn === 'function') listeners.push(fn); }
    function markFallback(reason) {
        if (state.fallback) { state.reason = reason || state.reason; return; }
        state.fallback = true;
        state.reason = reason || '后端未连接';
        notify();
    }
    function clearFallback() {
        if (!state.fallback) return;
        state.fallback = false;
        state.reason = '';
        notify();
    }

    // ---------- Mock 数据工具 ----------
    function inRange(createdAt, from, to) {
        var t = new Date(String(createdAt).replace(/-/g, '/')).getTime();
        if (from) { var f = new Date(String(from).replace(/-/g, '/')).getTime(); if (!isNaN(f) && t < f) return false; }
        if (to)   { var e = new Date(String(to).replace(/-/g, '/')).getTime(); if (!isNaN(e) && t > e) return false; }
        return true;
    }

    function filterTxns(q) {
        q = q || {};
        return MOCK.txns.filter(function (t) {
            if (q.uid && t.uid !== q.uid) return false;
            if (q.merchant_id && t.merchant_id !== q.merchant_id) return false;
            if (!inRange(t.created_at, q.from, q.to)) return false;
            return true;
        });
    }

    function buildStats(items) {
        var success = items.filter(function (t) { return t.status === 'SUCCESS'; });
        var totalAmount = success.reduce(function (s, t) { return s + t.amount_cents; }, 0);
        var successCount = success.length;
        var failedCount = items.filter(function (t) { return t.status === 'FAILED'; }).length;

        var byDay = {};
        items.forEach(function (t) {
            var day = String(t.created_at).slice(0, 10);
            if (!byDay[day]) byDay[day] = { stat_date: day, txn_count: 0, success_count: 0, failed_count: 0, success_amount_cents: 0 };
            var row = byDay[day];
            row.txn_count++;
            if (t.status === 'SUCCESS') { row.success_count++; row.success_amount_cents += t.amount_cents; }
            else if (t.status === 'FAILED') { row.failed_count++; }
        });
        var daily = Object.keys(byDay).sort().map(function (k) { return byDay[k]; });

        return {
            total_amount_cents: totalAmount,
            total_count: items.length,
            success_count: successCount,
            failed_count: failedCount,
            success_rate: items.length ? Number((successCount / items.length).toFixed(4)) : 0,
            daily: daily
        };
    }

    function cacheAccounts(list) {
        (list || []).forEach(function (a) { if (a && a.uid) names.accounts[a.uid] = a.name; });
    }
    function cacheMerchants(list) {
        (list || []).forEach(function (m) { if (m && m.merchant_id) names.merchants[m.merchant_id] = m.name; });
    }

    function matchKeyword(text, kw) {
        if (!kw) return true;
        return String(text || '').toLowerCase().indexOf(String(kw).toLowerCase()) >= 0;
    }

    // ---------- Mock 接口 ----------
    var mockApi = {
        txn: {
            list: function (params) {
                params = params || {};
                var items = filterTxns(params);
                var page = Math.max(1, Number(params.page) || 1);
                var size = Math.min(100, Math.max(1, Number(params.size) || 20));
                var total = items.length;
                var start = (page - 1) * size;
                return Promise.resolve({
                    total: total, page: page, size: size,
                    items: items.slice(start, start + size)
                });
            }
        },
        stats: {
            get: function (params) { return Promise.resolve(buildStats(filterTxns(params || {}))); }
        },
        account: {
            list: function (params) {
                var kw = params && params.keyword;
                var list = MOCK.accounts.filter(function (a) {
                    return matchKeyword(a.uid, kw) || matchKeyword(a.name, kw) || matchKeyword(a.template_key, kw);
                });
                cacheAccounts(list);
                return Promise.resolve(list.slice());
            },
            get: function (uid) {
                var a = MOCK.accounts.find(function (x) { return x.uid === uid; });
                return a ? Promise.resolve(a) : Promise.reject({ code: 404, msg: '账户不存在' });
            },
            create: function (body) {
                if (MOCK.accounts.some(function (a) { return a.uid === body.uid; })) {
                    return Promise.reject({ code: 409, msg: 'UID 已存在' });
                }
                var acc = {
                    uid: body.uid, name: body.name, template_key: body.template_key || body.uid,
                    balance_cents: body.init_balance_cents || 0, status: 'ACTIVE',
                    created_at: new Date().toISOString().slice(0, 19).replace('T', ' ')
                };
                MOCK.accounts.push(acc);
                cacheAccounts([acc]);
                return Promise.resolve(acc);
            },
            disable: function (uid) {
                var a = MOCK.accounts.find(function (x) { return x.uid === uid; });
                if (a) a.status = 'DISABLED';
                return Promise.resolve({ uid: uid, status: 'DISABLED' });
            }
        },
        merchant: {
            list: function () {
                var list = MOCK.merchants.slice();
                cacheMerchants(list);
                return Promise.resolve(list);
            },
            create: function (body) {
                if (MOCK.merchants.some(function (m) { return m.merchant_id === body.merchant_id; })) {
                    return Promise.reject({ code: 409, msg: '商户 ID 已存在' });
                }
                var m = {
                    merchant_id: body.merchant_id, name: body.name,
                    balance_cents: 0, partition_id: body.partition_id || 0, status: 'ACTIVE'
                };
                MOCK.merchants.push(m);
                cacheMerchants([m]);
                return Promise.resolve(m);
            }
        }
    };

    // ---------- 真实接口 ----------
    function realAccountList(params) {
        return global.XL.api.get('/api/accounts', {
            page: 1,
            size: 200,
            keyword: params && params.keyword
        }).then(function (d) {
            var items = (d && d.items) || [];
            cacheAccounts(items);
            return items;
        });
    }

    function realMerchantList() {
        return global.XL.api.get('/api/merchants', { page: 1, size: 200 }).then(function (d) {
            var items = (d && d.items) || [];
            cacheMerchants(items);
            return items;
        });
    }

    function resolve(pathStr) {
        var api = global.XL && global.XL.api;
        if (!api) return null;
        var fn = api;
        pathStr.split('.').forEach(function (k) { fn = fn && fn[k]; });
        return typeof fn === 'function' ? fn : null;
    }

    function unavailable(err) {
        if (!err) return false;
        if (err.http === 0) return true;                       // fetch 失败（网络 / 后端未起）
        if (err.code === 5000 && !err.http) return true;
        return false;
    }

    function fallbackAllowed(err, allow404) {
        return unavailable(err) || (allow404 && err && (err.http === 404 || err.code === 404));
    }

    /**
     * 真实调用包装：
     * - 真实模式失败（网络错误，或 allow404 且接口未就绪）→ 回落 Mock 并只通知一次
     * - 成功后清掉回落状态（后端恢复后自动回到真实数据）
     */
    function wrap(realFn, mockFn, allow404) {
        return function () {
            var args = arguments;
            if (state.mock || !MOCK) {
                return Promise.resolve(mockFn ? mockFn.apply(null, args) : null);
            }
            if (!realFn) {
                markFallback('接口未就绪');
                return Promise.resolve(mockFn.apply(null, args));
            }
            return realFn.apply(null, args).then(function (r) {
                clearFallback();
                return r;
            }, function (err) {
                if (fallbackAllowed(err, allow404)) {
                    markFallback((err && err.msg) || '后端未连接');
                    return mockFn.apply(null, args);
                }
                throw err;
            });
        };
    }

    function wrapExported(pathStr, mockFn, allow404) {
        var realFn = function () {
            var fn = resolve(pathStr);
            if (!fn) return Promise.reject({ code: 404, msg: '接口未就绪：' + pathStr, http: 404 });
            return fn.apply(global.XL.api, arguments);
        };
        return wrap(realFn, mockFn, allow404);
    }

    global.XL = global.XL || {};
    global.XL.adminApi = {
        USE_MOCK: startMock,
        mode: mode,
        onChange: onChange,
        txn: { list: wrapExported('txn.list', mockApi.txn.list) },
        stats: { get: wrapExported('stats.get', mockApi.stats.get) },
        account: {
            list: wrap(realAccountList, mockApi.account.list, true),
            get: wrapExported('account.get', mockApi.account.get),
            create: wrapExported('account.create', mockApi.account.create),
            disable: wrapExported('account.disable', mockApi.account.disable)
        },
        merchant: {
            list: wrap(realMerchantList, mockApi.merchant.list, true),
            create: wrapExported('merchant.create', mockApi.merchant.create)
        },
        // 名称反查：真实模式只认接口返回的缓存，避免把演示数据里的名字混进真实流水
        nameOfUid: function (uid) {
            if (names.accounts[uid]) return names.accounts[uid];
            if (MOCK && (state.mock || state.fallback)) {
                var a = MOCK.accounts.find(function (x) { return x.uid === uid; });
                if (a) return a.name;
            }
            return uid;
        },
        nameOfMid: function (mid) {
            if (names.merchants[mid]) return names.merchants[mid];
            if (MOCK && (state.mock || state.fallback)) {
                var m = MOCK.merchants.find(function (x) { return x.merchant_id === mid; });
                if (m) return m.name;
            }
            return mid;
        }
    };
})(typeof window !== 'undefined' ? window : globalThis);
