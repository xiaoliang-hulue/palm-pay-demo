/* 收银台交互层
 * 双视图：
 *   - 消费者视图（默认）：只显示「该做什么 / 你是谁（脱敏）/ 付多少 / 成没成」
 *   - 操作台视图（F2）：采集画面、注册、识别、金额输入、事件日志（收银员用）
 * 与 32 位采集壳通过 WebView2 postMessage 通信；普通浏览器下自动降级为演示模式。
 */
(function () {
  'use strict';

  var bridge = (window.chrome && window.chrome.webview) ? window.chrome.webview : null;
  var isDesktop = !!bridge;

  var $ = function (id) { return document.getElementById(id); };

  var el = {
    // 视图
    custView: $('custView'),
    opsView: $('opsView'),
    btnToOperator: $('btnToOperator'),
    btnToCustomer: $('btnToCustomer'),
    // 消费者
    custStage: $('custStage'),
    stageHole: $('stageHole'),
    ringProgress: $('ringProgress'),
    custTitle: $('custTitle'),
    custSub: $('custSub'),
    custPerson: $('custPerson'),
    custAvatar: $('custAvatar'),
    custName: $('custName'),
    custAmount: $('custAmount'),
    custAmountNum: $('custAmountNum'),
    custSteps: $('custSteps'),
    custDot: $('custDot'),
    custHint: $('custHint'),
    custResult: $('custResult'),
    custResultTitle: $('custResultTitle'),
    custResultAmount: $('custResultAmount'),
    custResultHint: $('custResultHint'),
    custResultIcon: $('custResultIcon'),
    // 失败态与屏上注册
    custFail: $('custFail'),
    btnCustRegister: $('btnCustRegister'),
    btnCustRetry: $('btnCustRetry'),
    custNameLayer: $('custNameLayer'),
    custNameInput: $('custNameInput'),
    btnNameCancel: $('btnNameCancel'),
    btnNameOk: $('btnNameOk'),
    custNameTip: $('custNameTip'),
    // 操作台
    name: $('nameInput'),
    btnEnroll: $('btnEnroll'),
    btnIdentify: $('btnIdentify'),
    btnClear: $('btnClearLog'),
    log: $('logList'),
    slot: $('previewSlot'),
    stage: document.querySelector('.stage'),
    stageTitle: $('stageTitle'),
    stageSub: $('stageSub'),
    stageTag: $('stageTag'),
    stageHint: $('stageHint'),
    placeholderTitle: $('placeholderTitle'),
    resultCard: $('resultCard'),
    resultBadge: $('resultBadge'),
    resultName: $('resultName'),
    resultMeta: $('resultMeta'),
    deviceDot: $('deviceDot'),
    deviceText: $('deviceText'),
    payZone: $('payZone'),
    amount: $('amountInput'),
    btnPay: $('btnPay'),
    payTip: $('payTip'),
    receipt: $('payReceipt'),
    rcptTxn: $('rcptTxn'),
    rcptBalance: $('rcptBalance'),
    rcptErrRow: $('rcptErrRow'),
    rcptErr: $('rcptErr')
  };

  var currentAccount = null;
  var currentTxnId = null;
  var view = 'customer';
  var resultTimer = null;
  var scanTimer = null;

  function clearScanTimer() {
    if (scanTimer) { clearTimeout(scanTimer); scanTimer = null; }
  }

  /* ---------------- 基础工具 ---------------- */
  function post(msg) { if (bridge) bridge.postMessage(msg); }

  function now() {
    var d = new Date();
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  function addLog(text, level) {
    var li = document.createElement('li');
    if (level) li.className = 'is-' + level;
    var t = document.createElement('span');
    t.className = 'log-time';
    t.textContent = now();
    var s = document.createElement('span');
    s.className = 'log-text';
    s.textContent = text;
    li.appendChild(t); li.appendChild(s);
    el.log.appendChild(li);
    el.log.scrollTop = el.log.scrollHeight;
  }

  function parseCents(str) {
    var s = String(str == null ? '' : str).trim();
    if (!s || !/^\d+(\.\d{1,2})?$/.test(s)) return null;
    var p = s.split('.');
    return (parseInt(p[0], 10) || 0) * 100 + (p[1] ? parseInt((p[1] + '0').slice(0, 2), 10) : 0);
  }

  function fmtYuan(cents) {
    if (cents == null || isNaN(cents)) return '0.00';
    return (cents / 100).toFixed(2);
  }

  function genTxnId() {
    var d = new Date();
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    return 'T' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) +
           p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) +
           Math.floor(Math.random() * 900 + 100);
  }

  /** 演示用随机金额：8.00–38.90 元 */
  function randomYuan() {
    var yuan = 8 + Math.floor(Math.random() * 31);
    var fen = [0, 0, 50, 90][Math.floor(Math.random() * 4)];
    return yuan + '.' + (fen < 10 ? '0' + fen : fen);
  }

  /** 姓名脱敏：只留首字，其余打码。小李 → 李*，测试A → 测* */
  function maskName(name) {
    if (!name) return '—';
    var s = String(name).trim();
    if (!s) return '—';
    return s.charAt(0) + '*';
  }

  /* ---------------- 视图切换 ---------------- */
  function setView(next) {
    view = next === 'operator' ? 'operator' : 'customer';
    el.custView.hidden = (view !== 'customer');
    el.opsView.hidden = (view !== 'operator');

    if (view === 'operator') {
      // 操作台：先把画面挪到采集槽，再切视图，避免画面在旧位置闪一下
      sendPreviewRect();
    } else if (!stageLive) {
      post({ cmd: 'preview', mode: 'none' });
    } else {
      stagePreview(true);   // 采集仍在进行：画面回到圆环内
    }
    post({ cmd: 'view', name: view });

    if (window.lucide) window.lucide.createIcons();
  }

  /* ---------------- 消费者视图状态机 ----------------
   * 所有状态都走「resetCust() 复位 → 单一状态渲染」，避免多个状态的 DOM 叠加。
   * 圆环 = 进度（0~100），圆环内 = 采集实时画面（注册/识别时）。
   */
  var RING_LEN = 703.7;      // 2πr，r = 112（与 app.css 中的 stroke-dasharray 一致）
  var stageLive = false;     // 圆环内是否正在显示实时画面

  function setRingProgress(pct) {
    if (!el.ringProgress) return;
    var p = Math.max(0, Math.min(100, pct));
    el.ringProgress.style.strokeDashoffset = (RING_LEN * (1 - p / 100)).toFixed(1);
  }

  /** 圆环内实时画面：把采集控件的矩形报给壳，由壳把 OCX 叠到该位置并裁成圆形 */
  function stagePreview(on) {
    if (!bridge) return;
    if (!on) {
      if (stageLive) { stageLive = false; post({ cmd: 'preview', mode: 'none' }); }
      return;
    }
    var r = el.stageHole.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;   // 页面不可见时不报
    stageLive = true;
    post({
      cmd: 'previewRect', mode: 'hole',
      x: Math.round(r.left), y: Math.round(r.top),
      w: Math.round(r.width), h: Math.round(r.height),
      dpr: window.devicePixelRatio || 1
    });
  }

  /** 统一设置圆环外观：状态类 + 环内语义图标 + 实时画面开关 */
  function renderStage(cls, icon, live) {
    el.custStage.className = 'cust-stage' + (cls ? ' ' + cls : '');
    el.stageHole.innerHTML = '<i data-lucide="' + (icon || 'hand') + '"></i>';
    if (window.lucide) window.lucide.createIcons();
    stagePreview(!!live);
  }

  /** 复位所有消费者视图元素（不动标题文案，交给各状态自行设置） */
  function resetCust() {
    clearScanTimer();
    clearCustResult();
    stageLive = false;
    post({ cmd: 'preview', mode: 'none' });
    el.custPerson.hidden = true;
    el.custAmount.hidden = true;
    el.custSteps.hidden = true;
    el.custFail.hidden = true;
    el.custDot.className = 'cust-dot';
  }

  function custIdle() {
    resetCust();
    renderStage('', 'hand', false);
    setRingProgress(0);
    el.custTitle.textContent = '请将手掌悬于感应区';
    el.custSub.textContent = '点击屏幕开始刷掌';
    el.custHint.textContent = '掌静脉识别 · 非接触支付';
  }

  /** 未识别失败态：明确告诉用户没成功，并给出注册入口 */
  function custFail(reason) {
    resetCust();
    renderStage('is-fail', 'x', false);
    setRingProgress(100);
    el.custTitle.textContent = reason || '未识别到您的掌静脉';
    el.custSub.textContent = '可以立即注册，或重新识别';
    el.custFail.hidden = false;
    el.custHint.textContent = '未识别到掌静脉';
  }

  function custScanning() {
    resetCust();
    renderStage('is-pulse', 'hand', true);
    setRingProgress(28);
    el.custTitle.textContent = '正在识别…';
    el.custSub.textContent = '请保持手掌稳定，约 1 秒完成';
    el.custDot.className = 'cust-dot is-busy';
    el.custHint.textContent = '识别中';

    // 点开始后 12 秒仍无结果，回到失败态（不会无限"正在识别"）
    scanTimer = setTimeout(function () {
      if (el.custPerson.hidden && el.custResult.hidden) custFail('未识别到您的掌静脉');
    }, 12000);
  }

  /** 注册三次采集的进度：第 N/3 次 —— 圆环按次数推进，环内继续显示实时画面 */
  function showEnrollProgress(round, total, retry) {
    resetCust();
    renderStage('is-pulse', 'hand', true);
    setRingProgress(Math.round(round / total * 100));
    el.custSteps.hidden = false;
    var dots = el.custSteps.children;
    for (var i = 0; i < dots.length; i++) {
      dots[i].className = 'step-dot' + (i < round ? ' is-done' : '');
    }
    el.custTitle.textContent = retry
      ? '未采到手掌，请重新放置'
      : '正在采集第 ' + round + ' / ' + total + ' 次';
    el.custSub.textContent = retry
      ? '把手掌对准感应区并保持不动'
      : (round === 1 ? '请将手掌悬于感应区' : '请抬起手掌，再重新放上去');
    el.custDot.className = 'cust-dot is-busy';
    el.custHint.textContent = '注册采集中 ' + round + '/' + total;
  }

  function custIdentified(name, cents) {
    resetCust();
    renderStage('is-ok', 'check', false);
    setRingProgress(100);
    el.custTitle.textContent = '识别成功';
    el.custSub.textContent = '请确认金额后完成支付';

    el.custPerson.hidden = false;
    el.custAvatar.textContent = (name || '—').charAt(0);
    el.custName.textContent = maskName(name);

    if (cents && cents > 0) {
      el.custAmount.hidden = false;
      el.custAmountNum.textContent = fmtYuan(cents);
    } else {
      el.custAmount.hidden = true;
    }
    el.custDot.className = 'cust-dot is-ok';
    el.custHint.textContent = '识别成功 · 等待确认';
  }

  /** 结果浮层：ok 用对勾+绿、fail 用叉+红；onDone 用于「注册后自动继续支付」 */
  function showCustResult(ok, title, amountText, hint, autoBackMs, onDone) {
    clearCustResult();
    el.custSteps.hidden = true;
    el.custResult.hidden = false;
    el.custResult.className = 'cust-result ' + (ok ? 'is-ok' : 'is-fail');
    el.custResultTitle.textContent = title;
    el.custResultAmount.textContent = amountText || '';
    el.custResultHint.textContent = hint || '';
    el.custResultIcon.innerHTML = '<i data-lucide="' + (ok ? 'check' : 'x') + '"></i>';
    if (window.lucide) window.lucide.createIcons();

    resultTimer = setTimeout(function () {
      resultTimer = null;
      el.custResult.hidden = true;
      if (onDone) { onDone(); return; }
      custIdle();
      hidePay();
      setResult(false, '—', '本次交易已结束');
    }, autoBackMs || 3000);
  }

  function clearCustResult() {
    if (resultTimer) { clearTimeout(resultTimer); resultTimer = null; }
    el.custResult.hidden = true;
  }

  /* ---------------- 操作台状态 ---------------- */
  function setStage(state) {
    var map = {
      idle:        { tag: '空闲',   live: false, title: '等待操作',       sub: '点击右侧「注册掌静脉」或「刷掌识别」开始' },
      enrolling:   { tag: '注册中', live: true,  title: '正在采集注册特征', sub: '请将手掌置于采集器上方' },
      identifying: { tag: '识别中', live: true,  title: '正在比对掌静脉',   sub: '保持手掌稳定，分区内 1vN 检索' },
      ok:          { tag: '完成',   live: false, title: '采集结束',        sub: '可继续注册或识别下一位' },
      fail:        { tag: '未命中', live: false, title: '采集结束',        sub: '未匹配到模板，请重试或先注册' }
    };
    var m = map[state] || map.idle;
    el.stageTag.textContent = m.tag;
    el.stageTitle.textContent = m.title;
    el.stageSub.textContent = m.sub;
    el.stage.classList.toggle('is-live', m.live);
  }

  function setResult(ok, name, meta) {
    el.resultCard.classList.remove('is-ok', 'is-fail');
    el.resultCard.classList.add(ok ? 'is-ok' : 'is-fail');
    el.resultName.textContent = name || '—';
    el.resultMeta.textContent = meta || '';
    el.resultBadge.className = 'badge ' + (ok ? 'success' : 'error');
    el.resultBadge.textContent = ok ? '成功' : '失败';
    if (!ok) hidePay();
  }

  function setDevice(level, text) {
    if (typeof level === 'boolean') level = level ? 'ok' : 'muted';
    el.deviceDot.className = 'status-dot ' + (level === 'ok' ? 'status-dot--ok'
                            : level === 'error' ? 'status-dot--error' : 'status-dot--muted');
    el.deviceText.textContent = text;
  }

  function hidePay() {
    currentAccount = null;
    currentTxnId = null;
    el.payZone.hidden = true;
    el.receipt.hidden = true;
    el.btnPay.disabled = false;
    el.custAmount.hidden = true;
  }

  function showAccount(acc) {
    if (!acc) { hidePay(); return; }
    currentAccount = acc;
    currentTxnId = genTxnId();
    el.receipt.hidden = true;
    el.payZone.hidden = false;
    el.payTip.textContent = '持卡人 ' + (acc.name || acc.uid) + ' · 当前余额 ' + fmtYuan(acc.balance_cents) + ' 元';
    addLog('可收款：' + (acc.name || acc.uid) + ' 余额 ' + fmtYuan(acc.balance_cents) + ' 元', 'info');

    // 演示：没填金额就随机生成一笔，保证消费者屏一定看得到金额
    if (!el.amount.value) el.amount.value = randomYuan();

    // 消费者屏：识别到人 + 应付金额
    var cents = parseCents(el.amount.value);
    custIdentified(acc.name || acc.uid, cents);
  }

  function submitPay() {
    if (!currentAccount) { addLog('请先刷掌识别持卡人', 'err'); return; }
    var cents = parseCents(el.amount.value);
    if (cents === null || cents <= 0) { addLog('请输入合法金额（如 12 或 12.50）', 'err'); el.amount.focus(); return; }
    if (!currentTxnId) currentTxnId = genTxnId();

    el.btnPay.disabled = true;
    post({
      cmd: 'pay',
      amount_cents: cents,
      txn_id: currentTxnId,
      template_key: currentAccount.templateKey || currentAccount.uid
    });
    addLog('提交收款 ' + fmtYuan(cents) + ' 元 · 流水号 ' + currentTxnId, 'info');
  }

  function showReceipt(ok, txnId, balanceAfter, code, msg, serverCents) {
    el.btnPay.disabled = false;
    el.receipt.hidden = false;
    el.rcptTxn.textContent = txnId || '—';
    el.rcptBalance.textContent = ok ? (fmtYuan(balanceAfter) + ' 元') : '未扣款';

    var cents = serverCents || parseCents(el.amount.value) || 0;

    if (ok) {
      el.rcptErrRow.hidden = true;
      el.receipt.className = 'pay-receipt is-ok';
      if (currentAccount) currentAccount.balance_cents = balanceAfter;
      el.payTip.textContent = '持卡人 ' + (currentAccount ? currentAccount.name : '') +
                              ' · 当前余额 ' + fmtYuan(balanceAfter) + ' 元';
      setView('customer');   // 支付结果要在消费者大屏上呈现
      showCustResult(true, '支付成功', '¥ ' + fmtYuan(cents), '余额已更新 · 3 秒后返回', 3000);
    } else {
      el.rcptErrRow.hidden = false;
      el.receipt.className = 'pay-receipt is-fail';
      el.rcptErr.textContent = (code ? '(' + code + ') ' : '') + (msg || '支付失败');
      showCustResult(false, failTitle(code, msg), '', msg || '请重试或改用其他方式', 3000);
    }
  }

  /** 把错误码翻成消费者能懂的一句话 */
  function failTitle(code, msg) {
    if (code === 1002) return '余额不足';
    if (code === 1003) return '超出单笔限额';
    if (code === 1004) return '账户不可用';
    if (code === 1005) return '请勿重复支付';
    if (code === 1001) return '未识别到账户';
    return '支付失败';
  }

  function sendPreviewRect() {
    if (!bridge || view !== 'operator') return;
    var r = el.slot.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    post({
      cmd: 'previewRect', mode: 'slot',
      x: Math.round(r.left), y: Math.round(r.top),
      w: Math.round(r.width), h: Math.round(r.height),
      dpr: window.devicePixelRatio || 1
    });
  }

  /* ---------------- 事件绑定 ---------------- */
  el.btnToOperator.addEventListener('click', function () { setView('operator'); });
  el.btnToCustomer.addEventListener('click', function () { setView('customer'); });

  // 消费者自助：点屏幕开始刷掌（真机与浏览器预览都走这里）
  el.custView.addEventListener('click', function (e) {
    if (e.target.closest('#btnToOperator')) return;
    if (e.target.closest('#custFail') || e.target.closest('#custNameLayer')) return;
    if (currentAccount || !el.custResult.hidden) return;
    if (!el.custFail.hidden) return;
    custScanning();
    if (bridge) post({ cmd: 'identify' });
    else demoIdentify();
  });

  /* ---- 未识别失败态：屏上注册 ---- */
  el.btnCustRegister.addEventListener('click', function () {
    el.custNameLayer.hidden = false;
    el.custNameTip.textContent = '';
    el.custNameInput.value = '';
    setTimeout(function () { el.custNameInput.focus(); }, 60);
  });

  el.btnCustRetry.addEventListener('click', function () {
    el.custFail.hidden = true;
    custScanning();
    post({ cmd: 'identify' });
  });

  el.btnNameCancel.addEventListener('click', function () { el.custNameLayer.hidden = true; });
  el.btnNameOk.addEventListener('click', startCustRegister);
  el.custNameInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') startCustRegister();
  });

  function startCustRegister() {
    var name = (el.custNameInput.value || '').trim();
    if (!name) { el.custNameTip.textContent = '请输入姓名'; return; }

    var d = new Date();
    var p = function (n) { return n < 10 ? '0' + n : '' + n; };
    var uid = 'U' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate())
            + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());

    el.custNameLayer.hidden = true;
    // 点击后立刻反馈，不等设备回调
    showEnrollProgress(1, 3);

    // 浏览器演示模式下没有采集壳，按三次采集的节奏模拟建户成功
    if (!bridge) {
      setTimeout(function () { showEnrollProgress(2, 3); }, 900);
      setTimeout(function () { showEnrollProgress(3, 3); }, 1800);
      setTimeout(function () {
        localStorage.setItem('demoEnrolled', '1');
        showCustResult(true, '注册成功', '', '即将继续刷掌支付', 1800, function () {
          custScanning();
          demoIdentify();
        });
        addLog('演示：注册成功 ' + name, 'ok');
      }, 2600);
      return;
    }

    post({ cmd: 'enroll', name: name, autoCreate: true, uid: uid });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'F2') {
      e.preventDefault();
      setView(view === 'customer' ? 'operator' : 'customer');
    }
  });

  el.btnEnroll.addEventListener('click', function () {
    var name = (el.name.value || '').trim();
    if (!name) { addLog('请先填写姓名 / 模板键', 'err'); el.name.focus(); return; }
    hidePay();
    post({ cmd: 'enroll', name: name });
  });

  el.btnIdentify.addEventListener('click', function () {
    hidePay();
    setView('customer');       // 刷掌时自动回到大屏，让用户看到结果
    custScanning();            // 大屏立即进入识别态（圆环 + 环内实时画面）
    post({ cmd: 'identify' });
  });

  el.btnPay.addEventListener('click', submitPay);
  el.amount.addEventListener('keydown', function (e) { if (e.key === 'Enter') submitPay(); });
  el.amount.addEventListener('input', function () {
    if (currentAccount) {
      currentTxnId = genTxnId();
      var c = parseCents(el.amount.value);
      if (c && c > 0) { el.custAmount.hidden = false; el.custAmountNum.textContent = fmtYuan(c); }
    }
  });
  el.btnClear.addEventListener('click', function () { el.log.innerHTML = ''; });

  /* ---------------- 原生消息 ---------------- */
  function handle(msg) {
    if (!msg || !msg.type) return;

    if (msg.type === 'log') {
      addLog(msg.text, msg.level);

    } else if (msg.type === 'state') {
      setStage(msg.state);
      // 大屏状态由本层状态机统一驱动（resetCust + 单一状态），此处不再改文案，
      // 否则常开采集的 state 变化会把注册进度/识别结果覆盖掉。

    } else if (msg.type === 'result') {
      setResult(!!msg.ok, msg.name, msg.meta);
      clearCustResult();
      if (msg.ok) {
        custIdentified(msg.name, parseCents(el.amount.value));
      } else if (msg.name === '未命中') {
        custFail('未识别到您的掌静脉');
      } else {
        custFail('采集失败，请重试');
      }

    } else if (msg.type === 'device') {
      setDevice(msg.level || msg.ok, msg.text);

    } else if (msg.type === 'hint') {
      el.stageHint.textContent = msg.text;

    } else if (msg.type === 'account') {
      if (msg.ok) {
        showAccount({
          uid: msg.uid, name: msg.name,
          templateKey: msg.templateKey, balance_cents: msg.balance_cents
        });
      } else {
        hidePay();
        addLog('该手掌未绑定账户：' + (msg.msg || ''), 'err');
        custFail('未找到您的支付账户');
      }

    } else if (msg.type === 'enrollProgress') {
      showEnrollProgress(msg.round || 1, msg.total || 3, !!msg.retry);

    } else if (msg.type === 'enrollResult') {
      if (msg.ok) {
        // 注册成功后自动回到刷掌，继续走支付流程
        showCustResult(true, '注册成功', '', '即将继续刷掌支付', 1800, function () {
          custScanning();
          if (bridge) post({ cmd: 'identify' });
          else demoIdentify();
        });
        addLog('屏上注册成功：' + (msg.name || '') + '（' + (msg.uid || '') + '）', 'ok');
      } else {
        showCustResult(false, '注册失败', '', msg.msg || '请稍后重试', 3000);
        addLog('屏上注册失败：' + (msg.msg || ''), 'err');
      }

    } else if (msg.type === 'payResult') {
      showReceipt(!!msg.ok, msg.txnId, msg.balance_after_cents, msg.code, msg.msg, msg.amount_cents);
    }
  }

  if (bridge) bridge.addEventListener('message', function (e) { handle(e.data); });

  /* ---------------- 启动 ---------------- */
  window.addEventListener('resize', sendPreviewRect);
  if (window.ResizeObserver) {
    var ro = new ResizeObserver(sendPreviewRect);
    ro.observe(el.slot);
  }

  setView('customer');
  custIdle();
  post({ cmd: 'ready' });

  /* ---------------- 浏览器演示模式 ---------------- */
  if (!isDesktop) {
    setDevice('muted', '演示模式（未连接采集壳）');
    addLog('浏览器预览：界面操作不会驱动真实设备', 'info');

    el.btnEnroll.addEventListener('click', function () {
      setView('operator');
      setStage('enrolling');
      setTimeout(function () {
        setStage('ok');
        setResult(true, el.name.value || '小李', '演示 · 特征长度 25608');
        showAccount({ uid: 'u1001', name: el.name.value || '小李', templateKey: 'u1001', balance_cents: 5000 });
        addLog('演示：注册成功', 'ok');
      }, 1000);
    });

    el.btnIdentify.addEventListener('click', demoIdentify);

    el.btnPay.addEventListener('click', function () {
      var cents = parseCents(el.amount.value);
      if (cents === null || cents <= 0) { addLog('请输入合法金额', 'err'); return; }
      setTimeout(function () {
        showReceipt(true, currentTxnId, Math.max(0, 5000 - cents), 0, '支付成功（演示）');
      }, 500);
    });
  }

  /** 浏览器预览用：首次识别失败（模拟未注册），注册成功后识别命中 */
  function demoIdentify() {
    setStage('identifying');
    custScanning();
    setTimeout(function () {
      setStage('ok');
      if (localStorage.getItem('demoEnrolled')) {
        setResult(true, '小李', '演示 · 分区 0 命中');
        showAccount({ uid: 'u1001', name: '小李', templateKey: 'u1001', balance_cents: 5000 });
        addLog('演示：识别成功', 'ok');
      } else {
        setResult(false, '未命中', '演示 · 该手掌未注册');
        custFail('未识别到您的掌静脉');
        addLog('演示：未命中', 'err');
      }
    }, 900);
  }

  if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
})();
