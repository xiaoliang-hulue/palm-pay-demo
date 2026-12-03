namespace PalmEnrollDemo
{
    partial class Form1
    {
        /// <summary>必需的设计器变量。</summary>
        private System.ComponentModel.IContainer components = null;

        /// <summary>清理所有正在使用的资源。</summary>
        protected override void Dispose(bool disposing)
        {
            if (disposing && (components != null))
            {
                components.Dispose();
            }
            base.Dispose(disposing);
        }

        #region Windows 窗体设计器生成的代码

        private void InitializeComponent()
        {
            this.webView = new Microsoft.Web.WebView2.WinForms.WebView2();
            this.axwhois_enroll_ocx1 = new Axwhois_enroll_ocxLib.Axwhois_enroll_ocx();
            this.axwhois_feature_extract1 = new Axwhois_feature_extractLib.Axwhois_feature_extract();
            ((System.ComponentModel.ISupportInitialize)(this.webView)).BeginInit();
            ((System.ComponentModel.ISupportInitialize)(this.axwhois_enroll_ocx1)).BeginInit();
            ((System.ComponentModel.ISupportInitialize)(this.axwhois_feature_extract1)).BeginInit();
            this.SuspendLayout();
            //
            // webView（小亮主题网页界面，铺满窗口）
            //
            this.webView.Dock = System.Windows.Forms.DockStyle.Fill;
            this.webView.Name = "webView";
            this.webView.TabIndex = 0;
            //
            // axwhois_enroll_ocx1（注册采集画面，运行时覆盖到网页的预览区）
            //
            this.axwhois_enroll_ocx1.Location = new System.Drawing.Point(0, 0);
            this.axwhois_enroll_ocx1.Name = "axwhois_enroll_ocx1";
            this.axwhois_enroll_ocx1.Size = new System.Drawing.Size(480, 360);
            this.axwhois_enroll_ocx1.TabIndex = 1;
            this.axwhois_enroll_ocx1.Visible = false;
            this.axwhois_enroll_ocx1.EnrollFinish += new Axwhois_enroll_ocxLib._Dwhois_enroll_ocxEvents_EnrollFinishEventHandler(this.axwhois_enroll_ocx1_EnrollFinish);
            //
            // axwhois_feature_extract1（识别采集画面）
            //
            this.axwhois_feature_extract1.Location = new System.Drawing.Point(0, 0);
            this.axwhois_feature_extract1.Name = "axwhois_feature_extract1";
            this.axwhois_feature_extract1.Size = new System.Drawing.Size(480, 360);
            this.axwhois_feature_extract1.TabIndex = 2;
            this.axwhois_feature_extract1.Visible = false;
            this.axwhois_feature_extract1.FeatureGot += new Axwhois_feature_extractLib._Dwhois_feature_extractEvents_FeatureGotEventHandler(this.axwhois_feature_extract1_FeatureGot);
            //
            // Form1
            //
            this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.None;
            this.ClientSize = new System.Drawing.Size(1264, 688);
            this.MinimumSize = new System.Drawing.Size(1080, 620);
            this.BackColor = System.Drawing.Color.White;
            this.Controls.Add(this.axwhois_feature_extract1);
            this.Controls.Add(this.axwhois_enroll_ocx1);
            this.Controls.Add(this.webView);
            this.Name = "Form1";
            this.StartPosition = System.Windows.Forms.FormStartPosition.CenterScreen;
            this.Text = "刷掌支付";
            this.Load += new System.EventHandler(this.Form1_Load);
            ((System.ComponentModel.ISupportInitialize)(this.webView)).EndInit();
            ((System.ComponentModel.ISupportInitialize)(this.axwhois_enroll_ocx1)).EndInit();
            ((System.ComponentModel.ISupportInitialize)(this.axwhois_feature_extract1)).EndInit();
            this.ResumeLayout(false);
        }

        #endregion

        private Microsoft.Web.WebView2.WinForms.WebView2 webView;
        private Axwhois_enroll_ocxLib.Axwhois_enroll_ocx axwhois_enroll_ocx1;
        private Axwhois_feature_extractLib.Axwhois_feature_extract axwhois_feature_extract1;
    }
}
