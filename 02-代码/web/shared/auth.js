/**
 * 管理端鉴权
 * ==========
 * - localStorage 持久化 session（刷新后自动恢复）
 * - 角色 model：{ role: 'ADMIN' | 'USER' | null, token: string, username: string }
 * - 仅管理端（APP === 'admin'）使用；用户端收银台不登录
 */
(function (global) {
    var C = global.PALMPAY_CONFIG;
    var KEY = 'palm_admin_session';

    function read() {
        try {
            var raw = localStorage.getItem(KEY);
            return raw ? JSON.parse(raw) : null;
        } catch (_) { return null; }
    }
    function write(obj) { localStorage.setItem(KEY, JSON.stringify(obj)); }
    function clear()    { localStorage.removeItem(KEY); }

    function session() {
        var s = read();
        if (!s || !s.role) return null;
        return s;
    }
    function isLoggedIn() { return !!session(); }
    function isAdmin()    { var s = session(); return !!s && s.role === 'ADMIN'; }
    function token()      { var s = session(); return s ? s.token : ''; }

    /** 登录：后端验证 admin/123456；demo 模式可绕过后端（config.LOCAL_AUTH=1） */
    async function login(username, password) {
        var LOCAL_BYPASS = !!global.PALMPAY_LOCAL_AUTH;
        if (LOCAL_BYPASS) {
            if (username === C.ADMIN_USERNAME && password === C.ADMIN_PASSWORD) {
                var s = { role: 'ADMIN', token: 'local-' + Date.now(), username: username };
                write(s);
                return s;
            }
            throw { code: 2001, msg: '用户名或密码错误' };
        }
        var r = await global.XL.api.auth.login(username, password);
        var s = { role: r.role || 'ADMIN', token: r.token, username: username };
        write(s);
        return s;
    }

    function logout() { clear(); }

    global.XL = global.XL || {};
    global.XL.auth = {
        session: session,
        isLoggedIn: isLoggedIn,
        isAdmin: isAdmin,
        token: token,
        login: login,
        logout: logout
    };
})(typeof window !== 'undefined' ? window : globalThis);
