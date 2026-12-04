/**
 * 统一 API 封装
 * =============
 * - 自动拼接 API_BASE
 * - 返回 { code, msg, data } 结构（后端约定）
 * - 支持 admin token（X-Admin-Token header）
 * - 网络/HTTP 错误统一抛 ApiError，业务错误返回 {code !== 0}
 */
(function (global) {
    var C = global.PALMPAY_CONFIG;

    function ApiError(code, msg, http) {
        this.code = code; this.msg = msg; this.http = http;
        Error.captureStackTrace(this, ApiError);
    }
    ApiError.prototype = Object.create(Error.prototype);
    ApiError.prototype.name = 'ApiError';

    function url(path, params) {
        var full = (C.API_BASE.replace(/\/+$/, '') + '/' + path.replace(/^\/+/, ''));
        if (params && Object.keys(params).length) {
            var q = [];
            for (var k in params) {
                if (params[k] === undefined || params[k] === null || params[k] === '') continue;
                q.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
            }
            full += (full.indexOf('?') >= 0 ? '&' : '?') + q.join('&');
        }
        return full;
    }

    async function request(method, path, body, params) {
        var headers = { 'Content-Type': 'application/json; charset=utf-8' };
        // 后端只认 Authorization: Bearer（见 backend/app.py 的 _auth_token）。
        // 旧版误用 X-Admin-Token，导致 USE_MOCK=false 时所有受保护接口 401。
        if (global.XL && global.XL.auth && global.XL.auth.token()) {
            headers['Authorization'] = 'Bearer ' + global.XL.auth.token();
        }
        var init = { method: method, headers: headers, mode: 'cors' };
        if (body !== undefined && body !== null && method !== 'GET') {
            init.body = typeof body === 'string' ? body : JSON.stringify(body);
        }

        var resp;
        try {
            resp = await fetch(url(path, params), init);
        } catch (err) {
            throw new ApiError(5000, '网络异常：' + err.message, 0);
        }

        var text = await resp.text();
        var json;
        try { json = text ? JSON.parse(text) : { code: 0, msg: 'ok', data: null }; }
        catch (_) { json = { code: 5000, msg: '响应非 JSON' }; }

        if (json.code !== 0) throw new ApiError(json.code, json.msg, resp.status);
        return json.data;
    }

    var Api = {
        get:    function (path, params)      { return request('GET',    path, null, params); },
        post:   function (path, body)        { return request('POST',   path, body); },
        put:    function (path, body)        { return request('PUT',    path, body); },
        remove: function (path)              { return request('DELETE', path); },
        ApiError: ApiError
    };

    global.XL = global.XL || {};
    global.XL.api = Api;

    // 便于各应用 import 具体接口时再分层，但也提供一次性快捷方法
    global.XL.api.account = {
        create:      function (b)       { return Api.post('/api/accounts', b); },
        get:         function (uid)     { return Api.get('/api/accounts/' + encodeURIComponent(uid)); },
        byTemplate:  function (key)    { return Api.get('/api/accounts/by-template/' + encodeURIComponent(key)); },
        disable:     function (uid)     { return Api.post('/api/accounts/' + encodeURIComponent(uid) + '/disable', {}); }
    };
    global.XL.api.auth = {
        login: function (username, password) { return Api.post('/api/auth/login', { username: username, password: password }); }
    };
    global.XL.api.enroll  = { submit: function (b) { return Api.post('/api/enroll', b); } };
    global.XL.api.pay     = { submit: function (b) { return Api.post('/api/pay', b); } };
    global.XL.api.merchant = { create: function (b) { return Api.post('/api/merchants', b); } };
    global.XL.api.txn     = { list:  function (params) { return Api.get('/api/txn', params); } };
    global.XL.api.stats   = { get:   function (params) { return Api.get('/api/stats', params); } };
})(typeof window !== 'undefined' ? window : globalThis);
