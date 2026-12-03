/**
 * 运行时配置
 * =========
 * 每个应用（user/admin）在入口 HTML 里先 define PALMPAY_CONFIG 再引入 shared/*.js。
 * 默认值为开发环境（localhost）。
 */
(function (global) {
    var C = global.PALMPAY_CONFIG || {};
    global.PALMPAY_CONFIG = {
        /** 后端基地址 */
        API_BASE: C.API_BASE || 'http://127.0.0.1:5080',
        /** 当前应用：'user' | 'admin'，由入口 HTML 设置 */
        APP: C.APP || 'user',
        /** 管理端默认登录账号 */
        ADMIN_USERNAME: C.ADMIN_USERNAME || 'admin',
        ADMIN_PASSWORD: C.ADMIN_PASSWORD || '123456',
        /** 单笔限额（分），与后端保持一致 */
        SINGLE_LIMIT_CENTS: C.SINGLE_LIMIT_CENTS || 10000
    };
})(typeof window !== 'undefined' ? window : globalThis);
