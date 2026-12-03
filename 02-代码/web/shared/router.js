/**
 * 极简 hash 路由 + 守卫
 * ======================
 * - hash 形式：#/path或 #/path?k=v&k2=v2
 * - 注册表：[{ path, template, meta }]，meta 可含 requiresAuth / requiresAdmin
 * - 全局守卫按 meta 判断，**公开路由不拦截**（经验教训：别做成全站封锁）
 * - 未满足守卫时 redirect 到 meta.redirect（admin 端默认 #/login）
 */
(function (global) {
    var routes = [];
    var current = null;
    var fallback = null; // 404 路由
    var outlet = null;
    var listeners = [];

    /** 注册路由 */
    function add(route) { routes.push(route); return route; }
    function setFallback(route) { fallback = route; }
    function setOutlet(el)     { outlet = el; }

    /** 解析 hash → { path, query } */
    function parse() {
        var raw = (location.hash || '#/').replace(/^#/, '');
        var parts = raw.split('?');
        var path = parts[0] || '/';
        var query = {};
        if (parts[1]) {
            parts[1].split('&').forEach(function (kv) {
                var i = kv.indexOf('=');
                if (i < 0) { query[kv] = ''; return; }
                query[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1));
            });
        }
        return { path: path, query: query };
    }

    function match(route, path) {
        // 简单前缀匹配：'/users' 也匹配 '/users/123' 这种子路径（路由自行取 query 参数）
        var rp = route.path.replace(/\/+$/, '');
        if (rp === '') rp = '/';
        var pp = path.replace(/\/+$/, '') || '/';
        return rp === pp || pp.indexOf(rp + '/') === 0;
    }

    /** 核心：路由守卫（按 meta 分区，不要全站拦截） */
    function guard(route) {
        var auth = global.XL && global.XL.auth;
        if (!route.meta) return null;
        if (route.meta.requiresAdmin) {
            if (!auth || !auth.isAdmin()) {
                var redirect = route.meta.redirect || '#/login';
                location.replace(redirect);
                return redirect;
            }
        } else if (route.meta.requiresAuth) {
            if (!auth || !auth.isLoggedIn()) {
                location.replace(route.meta.redirect || '#/login');
                return route.meta.redirect || '#/login';
            }
        }
        return null;
    }

    /** 渲染路由 */
    async function run() {
        if (!outlet) return;
        var p = parse();
        var route = null;
        for (var i = 0; i < routes.length; i++) {
            if (match(routes[i], p.path)) { route = routes[i]; break; }
        }
        if (!route) route = fallback;
        if (!route) return;

        var denied = guard(route);
        if (denied) return;

        current = { path: p.path, query: p.query, route: route };
        listeners.forEach(function (fn) { try { fn(current); } catch (_) {} });

        outlet.innerHTML = typeof route.template === 'function'
            ? route.template(p.query)
            : route.template;

        if (typeof route.mounted === 'function') {
            try { await route.mounted(p.query); } catch (_) {}
        }
    }

    function start() {
        window.addEventListener('hashchange', run);
        run();
    }

    function go(path) { location.hash = path; }
    function onMounted(fn) { listeners.push(fn); }

    global.XL = global.XL || {};
    global.XL.router = {
        add: add,
        setFallback: setFallback,
        setOutlet: setOutlet,
        start: start,
        run: run,
        go: go,
        onMounted: onMounted
    };
})(typeof window !== 'undefined' ? window : globalThis);
