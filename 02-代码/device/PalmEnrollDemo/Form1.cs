using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace PalmEnrollDemo
{
    public partial class Form1 : Form
    {
        // 本最小 demo 固定使用 0 号分区（模块加载时创建）
        private const int PartitionId = 0;

        // ================= 后端接入（契约 v1.1，端口 5080） =================
        private const string ApiBase = "http://127.0.0.1:5080";
        private const string MerchantId = "m001";
        private static readonly HttpClient Http = new HttpClient { Timeout = TimeSpan.FromSeconds(8) };

        // ================= 非托管匹配库（web_feature_match.dll，必须为 x86） =================
        [DllImport("web_feature_match.dll")]
        public static extern int create_partition(int id, int multi_thread);

        [DllImport("web_feature_match.dll")]
        public static extern int delete_partition(int id);

        [DllImport("web_feature_match.dll")]
        public static extern int push_template(string user_name, string user_template_str);

        [DllImport("web_feature_match.dll")]
        public static extern int assign_user_to_partition(int partition_id, string user_name);

        [DllImport("web_feature_match.dll")]
        public static extern int match_1vN(int partition_id, string feature_str, string md5);

        [DllImport("web_feature_match.dll")]
        public static extern IntPtr match_1vN_get_identify_user_name(int partition_id);

        [DllImport("web_feature_match.dll")]
        public static extern void match_1vN_reset_identify_process(int partition_id);

        [DllImport("web_feature_match.dll")]
        public static extern void clear_templates(int partition_id);

        // ================= 状态 =================
        private string pendingName = "";
        private string lastTemplateKey = "";     // 最近一次识别命中，供支付兜底
        private bool pendingAutoCreate = false;  // 屏上注册：采集完成后自动建户
        private string pendingUid = "";
        private string adminToken = "";          // 建户接口需要后台 token，登录一次后缓存
        private const int EnrollRounds = 3;      // 注册需采集三次
        private int enrollRound = 0;
        private bool enrollDone = false;
        private readonly List<string> enrollFeatures = new List<string>();
        private bool webReady;
        private string currentView = "customer"; // customer：消费者大屏 / operator：收银台操作台
        private Control activePreview = null;    // 当前应显示的采集控件（切视图时恢复）
        private readonly List<string> pendingMessages = new List<string>();
        private Rectangle previewRect = new Rectangle(0, 0, 480, 360);
        private string previewMode = "none";     // none：不显示 / slot：操作台画面 / hole：大屏圆环内
        private bool autoScan = true;            // 常开采集：待机时自动识别

        public Form1()
        {
            InitializeComponent();
        }

        // ================= 窗体加载 =================
        private void Form1_Load(object sender, EventArgs e)
        {
            // 1) 校验原生匹配库
            try
            {
                if (create_partition(PartitionId, 0) != 0)
                {
                    // D-011：这只证明匹配库与分区就绪，不代表 U02 已插上，故用中性色而非绿点
                    Device("muted", "匹配库就绪 · 分区 " + PartitionId);
                    Log("info", "分区初始化成功（partition " + PartitionId + "），可以开始注册/识别");
                }
                else
                {
                    Device(false, "分区初始化失败");
                    Log("err", "分区初始化失败，请确认 web_feature_match.dll 为 32 位且与 exe 同目录");
                }
            }
            catch (DllNotFoundException)
            {
                Device(false, "缺少匹配库");
                Log("err", "未找到 web_feature_match.dll，请确认它已复制到 exe 同目录");
            }
            catch (BadImageFormatException)
            {
                Device(false, "位数不匹配");
                Log("err", "web_feature_match.dll 位数不匹配，请以 x86 平台重新生成");
            }
            catch (Exception ex)
            {
                Log("err", "加载匹配库异常：" + ex.Message);
            }

            // 2) 启动网页界面
            InitWebView();

            // 3) 调试/演示开关
            //    --identify  启动后自动进入识别，便于验证画面叠层
            //    --paytest   无手掌时验证「查账户 → 扣款」HTTP 链路
            string[] cmdArgs = Environment.GetCommandLineArgs();
            bool hasDebugSwitch = false;
            foreach (string arg in cmdArgs)
            {
                if (arg == "--identify")
                {
                    hasDebugSwitch = true;
                    var timer = new Timer { Interval = 2500 };
                    timer.Tick += delegate
                    {
                        timer.Stop();
                        timer.Dispose();
                        DoIdentify();
                    };
                    timer.Start();
                }
                else if (arg == "--paytest")
                {
                    hasDebugSwitch = true;
                    var t1 = new Timer { Interval = 3000 };
                    t1.Tick += delegate
                    {
                        t1.Stop();
                        t1.Dispose();
                        QueryAccountAndPush("u1001");
                    };
                    t1.Start();

                    var t2 = new Timer { Interval = 5000 };
                    t2.Tick += delegate
                    {
                        t2.Stop();
                        t2.Dispose();
                        DoPay(1200, "T" + DateTime.Now.ToString("yyyyMMddHHmmss") + "888", "u1001");
                    };
                    t2.Start();
                }
            }

            // 4) 待机不自动采集：等用户点屏幕后再开始，保证每次都有明确反馈
            //    （常开模式在部分设备上无手掌时会误回调，暂不启用）
            autoScan = false;
        }

        private async void InitWebView()
        {
            try
            {
                string uiPath = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "ui", "index.html");
                if (!File.Exists(uiPath))
                {
                    MessageBox.Show("找不到界面文件：\n" + uiPath + "\n\n请确认 ui 目录已随生成复制到输出目录。",
                        "界面缺失", MessageBoxButtons.OK, MessageBoxIcon.Error);
                    return;
                }

                string userData = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "PalmPayWebView2");
                var env = await CoreWebView2Environment.CreateAsync(null, userData);
                await webView.EnsureCoreWebView2Async(env);

                webView.CoreWebView2.WebMessageReceived += OnWebMessage;
                webView.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
                webView.CoreWebView2.Settings.IsStatusBarEnabled = false;
                webView.CoreWebView2.Navigate(new Uri(uiPath).AbsoluteUri);

                webReady = true;
                Log("info", "界面已加载：小亮主题（WebView2）");
            }
            catch (Exception ex)
            {
                MessageBox.Show("初始化网页界面失败：\n" + ex.Message +
                    "\n\n请确认已安装 Microsoft Edge WebView2 Runtime。",
                    "界面初始化失败", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        // ================= 与网页通信 =================
        private void Post(string json)
        {
            if (!webReady || webView.CoreWebView2 == null)
            {
                pendingMessages.Add(json);
                return;
            }
            try { webView.CoreWebView2.PostWebMessageAsJson(json); }
            catch { /* 界面已关闭时忽略 */ }
        }

        private static string Esc(string s)
        {
            if (s == null) return "";
            return s.Replace("\\", "\\\\").Replace("\"", "\\\"")
                    .Replace("\r", "\\r").Replace("\n", "\\n");
        }

        private void Log(string level, string text)
        {
            Post("{\"type\":\"log\",\"level\":\"" + level + "\",\"text\":\"" + Esc(text) +
                 "\",\"time\":\"" + DateTime.Now.ToString("HH:mm:ss") + "\"}");
        }

        private void State(string state)
        {
            Post("{\"type\":\"state\",\"state\":\"" + state + "\"}");
        }

        private void Result(bool ok, string name, string meta)
        {
            Post("{\"type\":\"result\",\"ok\":" + (ok ? "true" : "false") +
                 ",\"name\":\"" + Esc(name) + "\",\"meta\":\"" + Esc(meta) + "\"}");
        }

        private void Device(bool ok, string text)
        {
            Device(ok ? "ok" : "error", text);
        }

        /// <summary>level: ok（绿）/ muted（中性）/ error（红）</summary>
        private void Device(string level, string text)
        {
            Post("{\"type\":\"device\",\"level\":\"" + level + "\",\"ok\":" +
                 (level == "ok" ? "true" : "false") +
                 ",\"text\":\"" + Esc(text) + "\"}");
        }

        private void Hint(string text)
        {
            Post("{\"type\":\"hint\",\"text\":\"" + Esc(text) + "\"}");
        }

        private void OnWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            string json = e.WebMessageAsJson;
            string cmd = Str(json, "cmd");

            switch (cmd)
            {
                case "ready":
                    // 页面 JS 就绪后再补发启动阶段的消息
                    foreach (string msg in pendingMessages) Post(msg);
                    pendingMessages.Clear();
                    break;
                case "previewRect":
                    ApplyPreviewRect(Str(json, "mode"), Num(json, "x"), Num(json, "y"),
                                     Num(json, "w"), Num(json, "h"), Num(json, "dpr"));
                    break;
                case "preview":
                    SetPreviewMode(Str(json, "mode"));
                    break;
                case "enroll":
                    pendingName = Str(json, "name").Trim();
                    pendingAutoCreate = json.IndexOf("\"autoCreate\":true") >= 0;
                    pendingUid = Str(json, "uid");
                    DoEnroll();
                    break;
                case "identify":
                    DoIdentify();
                    break;
                case "pay":
                    DoPay((int)Num(json, "amount_cents"),
                          Str(json, "txn_id"),
                          Str(json, "template_key"));
                    break;
                case "view":
                    currentView = Str(json, "name") == "operator" ? "operator" : "customer";
                    ApplyPreviewVisibility();
                    break;
            }
        }

        private static string Str(string json, string key)
        {
            var m = Regex.Match(json, "\"" + key + "\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");
            if (!m.Success) return "";
            return m.Groups[1].Value.Replace("\\\"", "\"").Replace("\\\\", "\\");
        }

        private static double Num(string json, string key)
        {
            var m = Regex.Match(json, "\"" + key + "\"\\s*:\\s*(-?[0-9.]+)");
            return m.Success ? double.Parse(m.Groups[1].Value) : 0;
        }

        // ================= 原生画面叠层定位 =================
        // 网页把「画面该放在哪」直接告诉壳：
        //   mode=slot 收银员操作台的采集槽（矩形）
        //   mode=hole 消费者大屏圆环内（圆形裁剪）
        //   mode=none 隐藏画面
        private void ApplyPreviewRect(string mode, double x, double y, double w, double h, double dpr)
        {
            if (w <= 0 || h <= 0) return;
            if (dpr <= 0) dpr = 1;

            previewRect = new Rectangle(
                (int)Math.Round(x * dpr),
                (int)Math.Round(y * dpr),
                (int)Math.Round(w * dpr),
                (int)Math.Round(h * dpr));

            if (!string.IsNullOrEmpty(mode)) previewMode = mode;

            RepositionOcx();
            ApplyPreviewVisibility();
        }

        private void SetPreviewMode(string mode)
        {
            previewMode = string.IsNullOrEmpty(mode) ? "none" : mode;
            ApplyPreviewVisibility();
        }

        private void RepositionOcx()
        {
            foreach (Control c in new Control[] { axwhois_enroll_ocx1, axwhois_feature_extract1 })
            {
                c.Location = previewRect.Location;
                c.Size = previewRect.Size;
                c.Region = previewMode == "hole" ? EllipseRegion(c.Size) : null;
            }
        }

        /// <summary>圆环内画面：把采集控件裁成圆形，避免方角盖住进度环。</summary>
        private static Region EllipseRegion(Size size)
        {
            using (var path = new System.Drawing.Drawing2D.GraphicsPath())
            {
                path.AddEllipse(0, 0, Math.Max(1, size.Width), Math.Max(1, size.Height));
                return new Region(path);
            }
        }

        private void ShowPreview(Control c)
        {
            activePreview = c;
            ApplyPreviewVisibility();
        }

        /// <summary>按 previewMode 决定显示哪个采集控件；none 时全部隐藏。</summary>
        private void ApplyPreviewVisibility()
        {
            axwhois_enroll_ocx1.Visible = false;
            axwhois_feature_extract1.Visible = false;

            if (previewMode == "none" || activePreview == null) return;

            activePreview.Location = previewRect.Location;
            activePreview.Size = previewRect.Size;
            activePreview.Region = previewMode == "hole" ? EllipseRegion(previewRect.Size) : null;
            activePreview.Visible = true;
            activePreview.BringToFront();
        }

        private void HidePreview()
        {
            axwhois_enroll_ocx1.Visible = false;
            axwhois_feature_extract1.Visible = false;
        }

        // ================= 注册 =================
        private void DoEnroll()
        {
            if (pendingName.Length == 0)
            {
                Log("err", "姓名为空，已取消本次注册");
                return;
            }

            try
            {
                axwhois_feature_extract1.stop();   // 释放设备，避免占用冲突
                autoScan = false;                  // 注册期间暂停常开识别
                enrollRound = 0;
                enrollDone = false;
                enrollFeatures.Clear();
                ShowPreview(axwhois_enroll_ocx1);
                State("enrolling");
                Hint("注册采集已启动 · 请将手掌置于镜头前");
                Log("info", "开始注册采集：" + pendingName + "（共 " + EnrollRounds + " 次）");
                StartEnrollRound();
            }
            catch (Exception ex)
            {
                HidePreview();
                State("fail");
                Log("err", "注册采集启动失败：" + ex.Message);
            }
        }

        /// <summary>开始一轮注册采集，并把进度推给界面。</summary>
        private void StartEnrollRound()
        {
            enrollRound++;
            Post("{\"type\":\"enrollProgress\",\"round\":" + enrollRound +
                 ",\"total\":" + EnrollRounds + "}");
            Log("info", "注册采集 · 第 " + enrollRound + "/" + EnrollRounds + " 次");
            try { axwhois_enroll_ocx1.start("", ""); }
            catch (Exception ex) { Log("err", "第 " + enrollRound + " 次采集启动失败：" + ex.Message); }
        }

        /// <summary>稍后重启一轮采集（先停掉上一轮，避免设备占用）。</summary>
        private void RestartEnrollRoundLater(int delayMs)
        {
            var t = new Timer { Interval = delayMs };
            t.Tick += delegate
            {
                t.Stop();
                t.Dispose();
                try { axwhois_enroll_ocx1.stop(); } catch { }
                if (enrollRound < EnrollRounds) StartEnrollRound();
            };
            t.Start();
        }

        private void axwhois_enroll_ocx1_EnrollFinish(object sender,
            Axwhois_enroll_ocxLib._Dwhois_enroll_ocxEvents_EnrollFinishEvent e)
        {
            string name = pendingName;

            try
            {
                string feature = e.feature_str;

                if (string.IsNullOrEmpty(feature) || feature.Length < 1000)
                {
                    Log("warn", "第 " + enrollRound + " 次未采到有效手掌，请重新放置");
                    Post("{\"type\":\"enrollProgress\",\"round\":" + enrollRound +
                         ",\"total\":" + EnrollRounds + ",\"retry\":true}");
                    RestartEnrollRoundLater(700);
                    return;
                }

                enrollFeatures.Add(feature);
                Log("ok", "第 " + enrollRound + "/" + EnrollRounds + " 次采集成功（特征长度 " + feature.Length + "）");

                if (enrollRound < EnrollRounds)
                {
                    RestartEnrollRoundLater(700);   // 继续下一轮
                    return;
                }

                // 三次采集完成：以第一帧作为模板
                enrollDone = true;
                string merged = enrollFeatures[0];

                // 屏上注册：先建户再绑定，由 AutoCreateAndBind 负责收尾
                if (pendingAutoCreate)
                {
                    AutoCreateAndBind(name, merged, pendingUid);
                    return;
                }

                push_template(name, merged);
                int ret = assign_user_to_partition(PartitionId, name);

                if (ret != 0)
                {
                    Log("ok", "注册成功：" + name + "（分区 " + PartitionId + "，特征长度 " + feature.Length + "）");
                    Result(true, name, "已注册 · 特征长度 " + feature.Length);
                }
                else
                {
                    Log("err", "注册未完成：分区分配失败（" + name + "）");
                    Result(false, name, "分区分配失败");
                }
            }
            catch (Exception ex)
            {
                Log("err", "注册异常：" + ex.Message);
                Result(false, name, ex.Message);
            }
            finally
            {
                // 只有三次采完（或出错）才收尾；中间轮次由 RestartEnrollRoundLater 接管
                if (enrollDone)
                {
                    try { axwhois_enroll_ocx1.stop(); } catch { }
                    HidePreview();
                    if (!pendingAutoCreate)
                    {
                        State("ok");
                        Hint("注册流程结束 · 可继续识别或注册下一位");
                        autoScan = true;
                        RestartScanLater(900);
                    }
                }
            }
        }

        // ================= 屏上注册：自动建户 + 绑定 =================

        /// <summary>特征串的 MD5，仅用于后端审计字段 feature_md5。</summary>
        private static string Md5Hex(string s)
        {
            using (var md5 = System.Security.Cryptography.MD5.Create())
            {
                byte[] hash = md5.ComputeHash(Encoding.UTF8.GetBytes(s ?? ""));
                var sb = new StringBuilder();
                foreach (byte b in hash) sb.Append(b.ToString("x2"));
                return sb.ToString();
            }
        }

        /// <summary>消费者在大屏输入姓名并完成采集后，自动创建账户再绑定模板。</summary>
        private async void AutoCreateAndBind(string name, string feature, string uid)
        {
            try
            {
                if (string.IsNullOrEmpty(uid)) uid = "U" + DateTime.Now.ToString("yyyyMMddHHmmss");

                string token = await EnsureAdminToken();
                string payload = "{\"uid\":\"" + Esc(uid) + "\",\"name\":\"" + Esc(name) +
                                 "\",\"init_balance_cents\":5000}";

                var req = new HttpRequestMessage(HttpMethod.Post, ApiBase + "/api/accounts");
                req.Content = new StringContent(payload, Encoding.UTF8, "application/json");
                if (!string.IsNullOrEmpty(token))
                    req.Headers.Add("Authorization", "Bearer " + token);

                using (req)
                using (var resp = await Http.SendAsync(req))
                {
                    string body = await resp.Content.ReadAsStringAsync();
                    int code = (int)Num(body, "code");
                    if (code != 0)
                    {
                        string msg = Str(body, "msg");
                        Post("{\"type\":\"enrollResult\",\"ok\":false,\"msg\":\"" + Esc(msg) + "\"}");
                        Result(false, name, msg);
                        Log("err", "建户失败：" + msg);
                        return;
                    }
                }

                // D-018 客户端闭环：建户后必须回调 /api/enroll 回填 template_key。
                // 否则后端按 template_key 反查账户会 404，新用户注册完无法支付。
                string enrollPayload = "{\"template_key\":\"" + Esc(uid) +
                                       "\",\"feature_md5\":\"" + Md5Hex(feature) +
                                       "\",\"uid\":\"" + Esc(uid) +
                                       "\",\"terminal_id\":\"POS-01\"}";
                using (var enrollContent = new StringContent(enrollPayload, Encoding.UTF8, "application/json"))
                using (var enrollResp = await Http.PostAsync(ApiBase + "/api/enroll", enrollContent))
                {
                    string enrollBody = await enrollResp.Content.ReadAsStringAsync();
                    if ((int)Num(enrollBody, "code") != 0)
                    {
                        string msg = Str(enrollBody, "msg");
                        Post("{\"type\":\"enrollResult\",\"ok\":false,\"msg\":\"" + Esc(msg) + "\"}");
                        Result(false, name, msg);
                        Log("err", "模板回填失败：" + msg);
                        return;
                    }
                }
                Log("info", "后端模板回填成功：" + uid);

                push_template(uid, feature);
                int ret = assign_user_to_partition(PartitionId, uid);

                if (ret != 0)
                {
                    lastTemplateKey = uid;
                    Post("{\"type\":\"enrollResult\",\"ok\":true,\"name\":\"" + Esc(name) +
                         "\",\"uid\":\"" + Esc(uid) + "\"}");
                    Result(true, name, "已建户并绑定 · " + uid);
                    Log("ok", "屏上注册成功：" + name + "（" + uid + "），初始余额 50.00 元");
                }
                else
                {
                    Post("{\"type\":\"enrollResult\",\"ok\":false,\"msg\":\"模板绑定失败\"}");
                    Log("err", "模板绑定失败：" + name);
                }
            }
            catch (Exception ex)
            {
                Post("{\"type\":\"enrollResult\",\"ok\":false,\"msg\":\"" + Esc(ex.Message) + "\"}");
                Log("err", "屏上注册异常：" + ex.Message);
            }
            finally
            {
                pendingAutoCreate = false;
                autoScan = true;
                State("ok");
                Hint("注册流程结束 · 可刷掌支付");
                RestartScanLater(900);
            }
        }

        /// <summary>建户接口属后台类，需要 token；登录一次后缓存复用。</summary>
        private async Task<string> EnsureAdminToken()
        {
            if (!string.IsNullOrEmpty(adminToken)) return adminToken;
            try
            {
                var content = new StringContent(
                    "{\"username\":\"admin\",\"password\":\"123456\"}",
                    Encoding.UTF8, "application/json");
                using (content)
                using (var resp = await Http.PostAsync(ApiBase + "/api/auth/login", content))
                {
                    string body = await resp.Content.ReadAsStringAsync();
                    adminToken = Str(body, "token");
                }
            }
            catch { /* 拿不到 token 时按无鉴权尝试，失败会在上层报错 */ }
            return adminToken;
        }

        // ================= 识别 =================

        /// <summary>延迟重启采集：实现"手掌放上去就有反应"的常开模式。</summary>
        private void RestartScanLater(int delayMs)
        {
            if (!autoScan) return;
            var t = new Timer { Interval = delayMs };
            t.Tick += delegate
            {
                t.Stop();
                t.Dispose();
                if (autoScan) DoIdentify();
            };
            t.Start();
        }

        private void DoIdentify()
        {
            try
            {
                axwhois_enroll_ocx1.stop();
                ShowPreview(axwhois_feature_extract1);
                State("identifying");
                Hint("识别采集已启动 · 请将手掌置于镜头前");
                Log("info", "开始识别采集");
                axwhois_feature_extract1.start("", "");
            }
            catch (Exception ex)
            {
                HidePreview();
                State("fail");
                Log("err", "识别采集启动失败：" + ex.Message);
            }
        }

        private void axwhois_feature_extract1_FeatureGot(object sender,
            Axwhois_feature_extractLib._Dwhois_feature_extractEvents_FeatureGotEvent e)
        {
            try
            {
                string temp = e.feature_str;
                Log("info", "识别回调：特征长度 " + (temp == null ? 0 : temp.Length));
                if (string.IsNullOrEmpty(temp) || temp.Length < 1000)
                {
                    // 常开采集下，无手掌时设备也会回调一个空/极短特征：这不是失败，静默重新等待
                    Log("info", "未检测到有效手掌，继续等待");
                    return;
                }

                if (match_1vN(PartitionId, temp, "") != 0)
                {
                    IntPtr ptr = match_1vN_get_identify_user_name(PartitionId);
                    string who = Marshal.PtrToStringAnsi(ptr);

                    if (!string.IsNullOrEmpty(who))
                    {
                        lastTemplateKey = who;
                        Log("ok", "识别成功：" + who);
                        Result(true, who, "分区 " + PartitionId + " 内 1vN 命中");
                        QueryAccountAndPush(who);   // D-001：立即查账户与余额，供收款使用
                    }
                    else
                    {
                        Log("err", "识别未命中（分区 " + PartitionId + " 内无匹配模板）");
                        Result(false, "未命中", "分区内无匹配模板");
                    }

                    match_1vN_reset_identify_process(PartitionId);
                }
                else
                {
                    Log("err", "识别失败：未匹配到模板");
                    Result(false, "未命中", "未匹配到模板");
                }
            }
            catch (Exception ex)
            {
                Log("err", "识别异常：" + ex.Message);
                Result(false, "—", ex.Message);
            }
            finally
            {
                try { axwhois_feature_extract1.stop(); } catch { }
                HidePreview();
                State("ok");
                Hint("识别流程结束 · 可再次刷掌");
                RestartScanLater(900);   // 常开：处理完立刻回到等待手掌
            }
        }

        // ================= 账户查询（D-001） =================

        /// <summary>识别命中后按 template_key 反查账户，把 uid / 姓名 / 余额推给网页。</summary>
        private async void QueryAccountAndPush(string templateKey)
        {
            if (string.IsNullOrEmpty(templateKey)) return;

            try
            {
                string url = ApiBase + "/api/accounts/by-template/" + Uri.EscapeDataString(templateKey);
                using (var resp = await Http.GetAsync(url))
                {
                    string body = await resp.Content.ReadAsStringAsync();

                    if (!resp.IsSuccessStatusCode)
                    {
                        int code = (int)Num(body, "code");
                        string msg = Str(body, "msg");
                        Post("{\"type\":\"account\",\"ok\":false,\"code\":" + code +
                             ",\"msg\":\"" + Esc(msg) + "\"}");
                        Log("warn", "该手掌未绑定账户（" + templateKey + "）：" + msg);
                        return;
                    }

                    string uid = Str(body, "uid");
                    string name = Str(body, "name");
                    long bal = (long)Num(body, "balance_cents");

                    Post("{\"type\":\"account\",\"ok\":true,\"uid\":\"" + Esc(uid) +
                         "\",\"name\":\"" + Esc(name) +
                         "\",\"templateKey\":\"" + Esc(templateKey) +
                         "\",\"balance_cents\":" + bal + "}");

                    Log("info", "已绑定账户：" + name + "（" + uid + "），余额 " +
                        (bal / 100.0).ToString("0.00") + " 元");
                }
            }
            catch (Exception ex)
            {
                Post("{\"type\":\"account\",\"ok\":false,\"code\":5000,\"msg\":\"" + Esc(ex.Message) + "\"}");
                Log("err", "查询账户失败：" + ex.Message + "（后端是否已启动？）");
            }
        }

        // ================= 收款扣款（D-001） =================

        /// <summary>网页点「确认收款」后调用；幂等由后端按 txn_id 保证。</summary>
        private async void DoPay(int amountCents, string txnId, string templateKey)
        {
            if (amountCents <= 0)
            {
                Post("{\"type\":\"payResult\",\"ok\":false,\"code\":2001,\"msg\":\"金额必须大于 0\"}");
                Log("err", "金额非法，已取消收款");
                return;
            }
            if (string.IsNullOrEmpty(txnId))
            {
                Post("{\"type\":\"payResult\",\"ok\":false,\"code\":2001,\"msg\":\"缺少流水号\"}");
                return;
            }
            if (string.IsNullOrEmpty(templateKey)) templateKey = lastTemplateKey;

            string payload = "{\"template_key\":\"" + Esc(templateKey) +
                             "\",\"merchant_id\":\"" + Esc(MerchantId) +
                             "\",\"amount_cents\":" + amountCents +
                             ",\"txn_id\":\"" + Esc(txnId) +
                             "\",\"terminal_id\":\"POS-01\"}";

            try
            {
                Log("info", "发起收款：" + (amountCents / 100.0).ToString("0.00") + " 元，流水号 " + txnId);

                using (var content = new StringContent(payload, Encoding.UTF8, "application/json"))
                using (var resp = await Http.PostAsync(ApiBase + "/api/pay", content))
                {
                    string body = await resp.Content.ReadAsStringAsync();
                    int code = (int)Num(body, "code");

                    if (code == 0)
                    {
                        long bal = (long)Num(body, "balance_after_cents");
                        string name = Str(body, "name");

                        Post("{\"type\":\"payResult\",\"ok\":true,\"txnId\":\"" + Esc(txnId) +
                             "\",\"name\":\"" + Esc(name) +
                             "\",\"amount_cents\":" + amountCents +
                             ",\"balance_after_cents\":" + bal +
                             ",\"code\":0,\"msg\":\"支付成功\"}");

                        Log("ok", "支付成功：" + (amountCents / 100.0).ToString("0.00") +
                            " 元 · 流水号 " + txnId + " · 余额 " + (bal / 100.0).ToString("0.00") + " 元");
                    }
                    else
                    {
                        string msg = Str(body, "msg");
                        Post("{\"type\":\"payResult\",\"ok\":false,\"txnId\":\"" + Esc(txnId) +
                             "\",\"amount_cents\":" + amountCents +
                             ",\"code\":" + code + ",\"msg\":\"" + Esc(msg) + "\"}");
                        Log("err", "支付失败（" + code + "）：" + msg);
                    }
                }
            }
            catch (Exception ex)
            {
                Post("{\"type\":\"payResult\",\"ok\":false,\"txnId\":\"" + Esc(txnId) +
                     "\",\"code\":5000,\"msg\":\"" + Esc(ex.Message) + "\"}");
                Log("err", "支付请求异常：" + ex.Message);
            }
        }
    }
}
