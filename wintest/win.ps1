$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8; $OutputEncoding = [Text.Encoding]::UTF8
$T = "$env:RUNNER_TEMP\t"; $R = "$T\爆款 工作台"; $env:WORKBENCH_HOME = "$T\爆款工作台数据"
$api = "http://127.0.0.1:4999"; $env:WORKBENCH_NO_OPEN = "1"
$StatusFile = "$env:WORKBENCH_HOME\运行\状态.json"; $U = "http://127.0.0.1:3000"
function St { try { [IO.File]::ReadAllText($StatusFile) | ConvertFrom-Json } catch { $null } }
function Wait-Run($old, $sec = 100) { $t = Get-Date; while (((Get-Date) - $t).TotalSeconds -lt $sec) { $s = St; if ($s -and $s.state -eq 'run' -and -not $s.text -and $s.id -ne $old) { "   {0:n0} 秒后运行中 版本={1} bg={2} 失败={3} 停过={4}" -f ((Get-Date) - $t).TotalSeconds, $s.version, $s.bg, $s.failed.why, $s.stops.Count; return }; Start-Sleep 1 }; "   !!! 超时 " + ($s | ConvertTo-Json -Compress) }
function Procs { Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'start\.mjs|auto\.mjs|next.dist.bin' -and $_.Name -eq 'node.exe' } | ForEach-Object { $w = (Get-Process -Id $_.ProcessId -EA 0).MainWindowHandle; "   pid=$($_.ProcessId) 父=$($_.ParentProcessId) 窗口=$w  $($_.CommandLine)" } }
function Post($d) { Invoke-RestMethod "$U/api/update" -Method Post -ContentType 'application/json' -Body (@{do = $d } | ConvertTo-Json) -WebSession $script:W | ConvertTo-Json -Compress }
# 不用管道接输出：后台程序会把管道一起带走，等不到头
function Run-File($file, $a, $last, $sec = 240) { $o = "$T\o$(Get-Random).txt"; $i = "$T\in.txt"; [IO.File]::WriteAllText($i, "`r`n`r`n")
  $t = Get-Date; $p = Start-Process $file -ArgumentList $a -WorkingDirectory $R -RedirectStandardOutput $o -RedirectStandardInput $i -PassThru -NoNewWindow
  $ok = $p.WaitForExit($sec * 1000); "   [{0:n0} 秒 结束={1} 退出码={2}]" -f ((Get-Date) - $t).TotalSeconds, $ok, $p.ExitCode; if (-not $ok) { taskkill /PID $p.Id /T /F }
  Get-Content $o -Encoding UTF8 | Select-Object -Last $last }
"node $(node -v)  $([Environment]::OSVersion.VersionString)"
New-Item -ItemType Directory -Force $R, $env:WORKBENCH_HOME, "$T\v" | Out-Null
robocopy . $R /E /XD .git wintest .github /NFL /NDL /NJH /NJS | Out-Null
Set-Content "$R\.npmrc" "registry=https://registry.npmjs.org"
foreach ($v in 'v1', 'v2', 'v3bad') { robocopy $R "$T\v\$v" /E /NFL /NDL /NJH /NJS | Out-Null }
Set-Content "$T\v\v2\src\lib\newfile.ts" "// x"; Set-Content "$T\v\v3bad\src\lib\api.ts" "export const = broken"
Set-Content "$R\.workbench-version" "v1"; Set-Content "$T\head" "v1"
[IO.File]::WriteAllText("$env:WORKBENCH_HOME\设置.json", '{"updateRepo":"a/b","aiApiKey":"x"}')
Start-Process node -ArgumentList "wintest\mock.mjs", $T -WindowStyle Hidden
"== 0 真的 GitHub 压缩包，中文文件名解压对不对"
node -e "import('file:///' + process.argv[1].replace(/\\/g,'/')).then(async m => { const d = await m.download({updateRepo:'guofoson-stack/xhs-workbenchmax'}, process.env.GITHUB_SHA); console.log(d.err || (await import('node:fs')).readdirSync(d.src).join(' | ')); d.done(); })" "$R\scripts\update.mjs"
$env:WORKBENCH_UPDATE_API = $api
"== 1 双击开机自动运行（含第一次装依赖、构建）"
Run-File "$R\开机自动运行.bat" "x" 24 400
Wait-Run ''
Procs
reg query HKCU\Software\Microsoft\Windows\CurrentVersion\Run /v XhsWorkbench
"== 2 弄停"
Invoke-RestMethod "$U/api/setup" -Method Post -ContentType 'application/json' -Body '{"name":"a","password":"test1234"}' -SessionVariable W | Out-Null
$i = (St).id; $sv = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'next.dist.bin' }; Stop-Process -Id $sv.ProcessId -Force; Start-Sleep 8; (Invoke-RestMethod "$U/api/me" -WebSession $W | ConvertTo-Json -Compress); Wait-Run '' 30
"== 3 模拟开机：先全部关掉，再照启动项那条命令跑"
$p = [IO.File]::ReadAllText("$env:WORKBENCH_HOME\运行\进程.json") | ConvertFrom-Json; taskkill /PID $p.pid /F; Start-Sleep 3; "   关掉以后还剩："; Procs
$c = (Get-ItemProperty HKCU:\Software\Microsoft\Windows\CurrentVersion\Run).XhsWorkbench; "   $c"
$cr = Invoke-CimMethod Win32_Process -MethodName Create -Arguments @{ CommandLine = $c }; "   ReturnValue=$($cr.ReturnValue)"
Start-Sleep 10; Procs; "   有没有起来（这一条不带测试用的环境变量，数据在用户文件夹）："; try { (Invoke-WebRequest "$U/login" -UseBasicParsing -TimeoutSec 20).StatusCode } catch { "$_" }
Get-ChildItem "$HOME\爆款工作台数据\运行" -EA 0 | ForEach-Object Name
Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'start\.mjs' } | ForEach-Object { taskkill /PID $_.ProcessId /T /F }
"== 4 网页上更新"
Start-Process node -ArgumentList "`"$R\scripts\auto.mjs`"", "boot" -WindowStyle Hidden; Wait-Run $i 60; $i = (St).id
Set-Content "$T\head" "v2"; Post update; Start-Sleep 3; Wait-Run $i; Test-Path "$R\src\lib\newfile.ts"; Get-ChildItem $R -Force -Filter .workbench* | ForEach-Object Name
"== 5 坏的新版本"
$i = (St).id; Set-Content "$T\head" "v3bad"; Post update; Start-Sleep 3; Wait-Run $i; Get-ChildItem $R -Force -Filter .workbench* | ForEach-Object Name; (Invoke-RestMethod "$U/api/me" -WebSession $W | ConvertTo-Json -Compress)
"== 6 重新启动"
$i = (St).id; Post restart; Wait-Run $i 60; Procs
"== 6.5 缺了 bat 会不会补"
Remove-Item "$R\开机自动运行.bat"
"== 7 开着自动时双击启动工作台.bat"
$i = (St).id; Run-File "$R\启动工作台.bat" "x" 14 60; "   没有重启过：$($i -eq (St).id)"
Test-Path "$R\开机自动运行.bat"; Run-File "$R\开机自动运行.bat" "x" 8 60
"== 8 关掉"
Run-File node "scripts\auto.mjs off" 5 60; Procs; reg query HKCU\Software\Microsoft\Windows\CurrentVersion\Run /v XhsWorkbench
"== 运行记录"
Get-Content "$env:WORKBENCH_HOME\运行\运行记录.txt" -Encoding UTF8 | Where-Object { $_ -match '^\d{4}-' }
