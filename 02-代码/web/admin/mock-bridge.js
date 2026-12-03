/**
 * 管理端 Mock 适配层（仅作用于 web/admin，不改 web/shared）
 * ==================================================================
 * - USE_MOCK = true ：读 mock/data.js（window.MOCK_DATA），本地模拟各接口；
 * - USE_MOCK = false：透传 XL.api.* 真实后端。
 * - 两种模式返回结构与 openapi.yaml 一致：流水 { total,page,size,items }，
 *   报表 { total_amount_cents,total_count,success_count,failed_count,success_rate,daily }。
 * - 金额一律「分」，时间格式 YYYY-MM-DD HH:MM:SS。
 */
(function (global) {
    var C = global.PALMPAY_CONFIG || {};
    var USE_MOCK = C.USE_MOCK !== false; // 默认演示模式

    var MOCK = global.MOCK_DATA || null;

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
            list: function () { return Promise.resolve(MOCK.accounts.slice()); },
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
                return Promise.resolve(acc);
            },
            disable: function (uid) {
                var a = MOCK.accounts.find(function (x) { return x.uid === uid; });
                if (a) a.status = 'DISABLED';
                return Promise.resolve({ uid: uid, status: 'DISABLED' });
            }
        },
        merchant: {
            list: function () { return Promise.resolve(MOCK.merchants.slice()); },
            create: function (body) {
                if (MOCK.merchants.some(function (m) { return m.merchant_id === body.merchant_id; })) {
                    return Promise.reject({ code: 409, msg: '商户 ID 已存在' });
                }
                var m = {
                    merchant_id: body.merchant_id, name: body.name,
                    balance_cents: 0, partition_id: body.partition_id || 0, status: 'ACTIVE'
                };
                MOCK.merchants.push(m);
                return Promise.resolve(m);
            }
        }
    };

    // ---------- 对外：按开关选择 Mock / 真实 ----------
    function pick(mockFn, realFn) {
        return function () { return USE_MOCK ? mockFn.apply(null, arguments) : realFn.apply(null, arguments); };
    }

    function realApi() { return global.XL && global.XL.api; }
    function real(fnPath) {
        return function () {
            var api = realApi();
            var fn = api;
            fnPath.split('.').forEach(function (k) { fn = fn && fn[k]; });
            if (!fn) return Promise.reject({ code: 404, msg: '后端接口未就绪' });
            return fn.apply(api, arguments);
        };
    }
    global.XL = global.XL || {};
    global.XL.adminApi = {
        USE_MOCK: USE_MOCK,
        txn: { list: pick(mockApi.txn.list, real('txn.list')) },
        stats: { get: pick(mockApi.stats.get, real('stats.get')) },
        account: {
            list: pick(mockApi.account.list, function () { return Promise.reject({ code: 404, msg: '后端暂无账户列表接口' }); }),
            get: pick(mockApi.account.get, real('account.get')),
            create: pick(mockApi.account.create, real('account.create')),
            disable: pick(mockApi.account.disable, real('account.disable'))
        },
        merchant: {
            list: pick(mockApi.merchant.list, function () { return Promise.reject({ code: 404, msg: '后端暂无商户列表接口' }); }),
            create: pick(mockApi.merchant.create, real('merchant.create'))
        },
        // 名称反查（Mock 用本地表；真实模式按 ID 兜底）
        nameOfUid: function (uid) {
            var a = MOCK && MOCK.accounts.find(function (x) { return x.uid === uid; });
            return a ? a.name : uid;
        },
        nameOfMid: function (mid) {
            var m = MOCK && MOCK.merchants.find(function (x) { return x.merchant_id === mid; });
            return m ? m.name : mid;
        }
    };
})(typeof window !== 'undefined' ? window : globalThis);
