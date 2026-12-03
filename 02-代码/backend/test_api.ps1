﻿# 掌静脉支付后端 · 接口自测（PowerShell 5）
# 用法：powershell -ExecutionPolicy Bypass -File backend\test_api.ps1
# 说明：本文件需保存为 UTF-8 with BOM，否则 Windows PowerShell 会按 ANSI 解析导致中文乱码。

$ErrorActionPreference = 'Stop'
$Base = 'http://127.0.0.1:5080'
$script:pass = 0
$script:fail = 0
$script:last = $null
$script:token = $null   # D-008：登录成功后赋值，后台接口自动携带

function Call {
    param([string]$Method, [string]$Path, $Body)
    $uri = $Base + $Path
    # D-008：登录后拿到的 token 自动带到后台受保护接口；公开接口会忽略它
    $hdrs = @{}
    if ($script:token) { $hdrs['Authorization'] = 'Bearer ' + $script:token }
    try {
        if ($Method -eq 'GET') {
            $r = Invoke-WebRequest -Uri $uri -UseBasicParsing -TimeoutSec 10 -Headers $hdrs
        } else {
            $json = if ($null -ne $Body) { $Body | ConvertTo-Json -Compress -Depth 5 } else { '{}' }
            $bytes = [Text.Encoding]::UTF8.GetBytes($json)
            $r = Invoke-WebRequest -Uri $uri -Method POST -ContentType 'application/json; charset=utf-8' -Body $bytes -UseBasicParsing -TimeoutSec 10 -Headers $hdrs
        }
        return @{ Status = [int]$r.StatusCode; Body = ($r.Content | ConvertFrom-Json) }
    } catch {
        $status = 0
        if ($null -ne $_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
        $body = $null
        if ($null -ne $_.ErrorDetails -and $_.ErrorDetails.Message) {
            try { $body = $_.ErrorDetails.Message | ConvertFrom-Json } catch { }
        }
        if ($null -eq $body) { $body = [pscustomobject]@{ code = -1; msg = $_.Exception.Message } }
        return @{ Status = $status; Body = $body }
    }
}

function Check {
    param([string]$Name, $Result, [int]$ExpectCode)
    $code = $Result.Body.code
    $okFlag = ($code -eq $ExpectCode)
    if ($okFlag) { $script:pass++ } else { $script:fail++ }
    $mark = if ($okFlag) { 'PASS' } else { 'FAIL' }
    Write-Host ("[{0}] {1}  (http={2} code={3} | {4})" -f $mark, $Name, $Result.Status, $code, $Result.Body.msg)
    $script:last = $Result.Body
}

Write-Host '=== 0. 等待服务就绪 ==='
$ready = $false
for ($i = 0; $i -lt 20; $i++) {
    $h = Call 'GET' '/api/health'
    if ($h.Status -eq 200) { $ready = $true; break }
    Start-Sleep -Milliseconds 300
}
if (-not $ready) {
    Write-Host '服务未启动：请先运行  python backend/app.py'
    exit 1
}
Write-Host ("健康检查 OK，单笔限额 {0} 分" -f $h.Body.data.limit_cents)

$stamp = Get-Date -Format 'HHmmss'
$newUid = "u9$stamp"
$payTxn = "T$stamp-1"

Write-Host "`n=== 1. 登录 ==="
$loginR = Call 'POST' '/api/auth/login' @{ username = 'admin'; password = '123456' }
Check '登录成功 admin/123456' $loginR 0
if ($loginR.Body.code -eq 0) { $script:token = $loginR.Body.data.token }
Check '登录失败（密码错）' (Call 'POST' '/api/auth/login' @{ username = 'admin'; password = 'x' }) 2001

Write-Host "`n=== 2. 账户 ==="
Check '查询已有账户 u1001' (Call 'GET' '/api/accounts/u1001') 0
$balBefore = $script:last.data.balance_cents
Check '按模板键查账户 u1001' (Call 'GET' '/api/accounts/by-template/u1001') 0
Check '查询不存在的账户' (Call 'GET' '/api/accounts/u9999') 1001
Check '新建账户（余额 50 元）' (Call 'POST' '/api/accounts' @{ uid = $newUid; name = '自测用户'; template_key = $newUid; init_balance_cents = 5000 }) 0
Check '重复建账户应冲突' (Call 'POST' '/api/accounts' @{ uid = $newUid; name = '自测用户'; template_key = $newUid }) 2001

Write-Host "`n=== 3. 注册绑定 ==="
Check '绑定掌静脉模板' (Call 'POST' '/api/enroll' @{ template_key = 'u1001'; feature_md5 = '9f2cbe1'; terminal_id = 'POS-01' }) 0
Check '绑定不存在的模板' (Call 'POST' '/api/enroll' @{ template_key = 'nobody'; feature_md5 = 'abc' }) 1001

Write-Host "`n=== 4. 支付 ==="
Check '正常扣款 12.00 元' (Call 'POST' '/api/pay' @{ template_key = 'u1001'; merchant_id = 'm001'; amount_cents = 1200; txn_id = $payTxn; terminal_id = 'POS-01' }) 0
Write-Host ("        扣款后余额：{0} 分（{1:N2} 元）" -f $script:last.data.balance_after_cents, ($script:last.data.balance_after_cents / 100))
Check '同一 txn_id 重放（幂等）' (Call 'POST' '/api/pay' @{ template_key = 'u1001'; merchant_id = 'm001'; amount_cents = 1200; txn_id = $payTxn }) 1005
Check '余额不足（u1002 扣 40 元）' (Call 'POST' '/api/pay' @{ template_key = 'u1002'; merchant_id = 'm001'; amount_cents = 4000; txn_id = "T$stamp-2" }) 1002
Check '超单笔限额（200 元）' (Call 'POST' '/api/pay' @{ template_key = 'u1001'; merchant_id = 'm001'; amount_cents = 20000; txn_id = "T$stamp-3" }) 1003
Check '缺少 txn_id' (Call 'POST' '/api/pay' @{ template_key = 'u1001'; merchant_id = 'm001'; amount_cents = 100 }) 2001
Check '金额为 0' (Call 'POST' '/api/pay' @{ template_key = 'u1001'; merchant_id = 'm001'; amount_cents = 0; txn_id = "T$stamp-4" }) 2001
Check '商户不存在' (Call 'POST' '/api/pay' @{ template_key = 'u1001'; merchant_id = 'm999'; amount_cents = 100; txn_id = "T$stamp-5" }) 2001

Write-Host "`n=== 5. 停用账户 ==="
Check '停用自测账户' (Call 'POST' ("/api/accounts/$newUid/disable") @{}) 0
Check '停用后再支付应拒绝' (Call 'POST' '/api/pay' @{ template_key = $newUid; merchant_id = 'm001'; amount_cents = 100; txn_id = "T$stamp-6" }) 1004

Write-Host "`n=== 6. 流水与报表 ==="
Check '流水列表（第 1 页）' (Call 'GET' '/api/txn?page=1&size=5') 0
Write-Host ("        共 {0} 条，本页 {1} 条" -f $script:last.data.total, $script:last.data.items.Count)
Check '流水按商户筛选 m001' (Call 'GET' '/api/txn?merchant_id=m001') 0
Check '统计报表' (Call 'GET' '/api/stats') 0
Write-Host ("        累计 {0} 笔 / {1:N2} 元 / 成功率 {2:P1}" -f $script:last.data.total_count, ($script:last.data.total_amount_cents / 100), $script:last.data.success_rate)
Write-Host ("        每日统计 {0} 天" -f $script:last.data.daily.Count)

Write-Host "`n=== 7. 事务一致性 ==="
$after = (Call 'GET' '/api/accounts/u1001').Body.data
$expect = $balBefore - 1200
$okBalance = ($after.balance_cents -eq $expect)
if ($okBalance) { $script:pass++ } else { $script:fail++ }
$mark1 = if ($okBalance) { 'PASS' } else { 'FAIL' }
Write-Host ("[{0}] 余额扣减正确：{1} - 1200 = {2}，实际 {3}" -f $mark1, $balBefore, $expect, $after.balance_cents)

$items = (Call 'GET' "/api/txn?uid=u1001&size=100").Body.data.items
$dup = @($items | Where-Object { $_.txn_id -eq $payTxn }).Count
$okTxn = ($dup -eq 1)
if ($okTxn) { $script:pass++ } else { $script:fail++ }
$mark2 = if ($okTxn) { 'PASS' } else { 'FAIL' }
Write-Host ("[{0}] 幂等落库唯一：txn_id={1} 记录数 {2}" -f $mark2, $payTxn, $dup)

Write-Host "`n================ 结果 ================"
Write-Host ("通过 {0} 项，失败 {1} 项" -f $script:pass, $script:fail)
if ($script:fail -gt 0) { exit 1 }
