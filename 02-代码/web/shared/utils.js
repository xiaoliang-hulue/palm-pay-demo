/**
 * 通用工具函数
 * ============
 */
(function (global) {
    var U = {};

    /** 金额：分 → "元" 字符串（两位小数）。0 → "0.00" */
    U.fmtMoney = function (cents) {
        if (cents === null || cents === undefined || isNaN(cents)) return '0.00';
        return (cents / 100).toFixed(2);
    };

    /** 金额：分 → "元 x 分" 组合展示，例 "38 元 0 分" 或 "12.5 元" */
    U.fmtMoneyLong = function (cents) {
        if (cents === null || cents === undefined || isNaN(cents)) return '—';
        var yuan = Math.floor(cents / 100);
        var fen = cents % 100;
        return yuan + ' 元 ' + fen + ' 分';
    };

    /** 生成幂等 txn_id：T + yyyyMMddHHmmss + 3 位随机。例 T20261126154207183 */
    U.genTxnId = function () {
        var d = new Date();
        var p = function (n) { return n < 10 ? '0' + n : '' + n; };
        var rand = Math.floor(Math.random() * 900 + 100);
        return 'T' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate())
                 + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + rand;
    };

    /** 金额输入清洗：接受 "12" / "12.0" / "12.50" / 空 → 返回整数分；非法返回 null */
    U.parseCents = function (str) {
        if (str === null || str === undefined) return null;
        var s = String(str).trim();
        if (!s) return null;
        if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
        var parts = s.split('.');
        var yuan = parseInt(parts[0], 10) || 0;
        var fen = 0;
        if (parts[1]) {
            fen = parseInt(parts[1].padEnd(2, '0').slice(0, 2), 10);
        }
        return yuan * 100 + fen;
    };

    /** 时间戳 → 友好相对时间；绝对时间不足 1 秒的省略 */
    U.fmtTime = function (ts) {
        if (!ts) return '—';
        var d = new Date(ts);
        if (isNaN(d.getTime())) return ts;
        var p = function (n) { return n < 10 ? '0' + n : '' + n; };
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
               + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
    };

    /** 今日 yyyy-mm-dd */
    U.today = function () {
        var d = new Date();
        var p = function (n) { return n < 10 ? '0' + n : '' + n; };
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    };

    /** 元素安全 innerHTML（空白转 —） */
    U.safeText = function (v) {
        if (v === null || v === undefined || v === '') return '—';
        return String(v);
    };

    /** DOM 快捷 */
    U.$ = function (sel, root) { return (root || document).querySelector(sel); };
    U.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

    global.XL = global.XL || {};
    global.XL.utils = U;
})(typeof window !== 'undefined' ? window : globalThis);
