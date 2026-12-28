# 놀러 가는 날 동선 도우미: 앱 화면을 열고, 네이버 저장 목록 읽기와 ODsay 시간 조회를 대신해요.
# 이 컴퓨터(localhost)에서만 접속돼요. 끄려면 창을 닫아요.
param(
  [int]$Port = 8750,
  [string]$ConfigFile = (Join-Path ([Environment]::GetFolderPath('UserProfile')) 'route-config.json'),
  [string]$NaverShort = 'https://naver.me/',
  [string]$NaverApi = 'https://pages.map.naver.com/save-pages/api/maps-bookmark/v3/shares',
  [string]$OdsayApi = 'https://api.odsay.com/v1/api/searchPubTransPathT',
  [switch]$NoBrowser
)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$appFile = Join-Path $PSScriptRoot '..\app\index.html'
$inv = [Globalization.CultureInfo]::InvariantCulture

# 키와 집 위치는 프로젝트 폴더 밖(내 사용자 폴더)에 둬요. 없으면 빈 파일을 만들고 메모장으로 열어요.
if (-not (Test-Path -LiteralPath $ConfigFile)) {
  $template = "{`r`n  `"odsayKey`": `"`",`r`n  `"homeLink`": `"`",`r`n  `"homeLat`": null,`r`n  `"homeLng`": null`r`n}`r`n"
  [IO.File]::WriteAllText($ConfigFile, $template, (New-Object Text.UTF8Encoding $false))
  if (-not $NoBrowser) { Start-Process notepad.exe $ConfigFile }
}
Write-Host "설정 파일: $ConfigFile"

function Get-Json([string]$Url) {
  for ($i = 1; $i -le 3; $i++) {
    try {
      $client = New-Object Net.WebClient
      $client.Encoding = [Text.Encoding]::UTF8
      return ($client.DownloadString($Url) | ConvertFrom-Json)
    }
    # 오류 내용에 키가 든 주소가 섞이지 않게 짧은 말로 바꿔요.
    catch { if ($i -eq 3) { throw '서버에서 응답을 받지 못했어요. 잠시 뒤 다시 시도해 주세요.' }; Start-Sleep -Seconds $i }
  }
}

function Get-Places([string]$Link) {
  if ($Link -notmatch '^https://naver\.me/(\w+)$') { throw 'https://naver.me/ 로 시작하는 공유 링크만 읽어요.' }
  $req = [Net.WebRequest]::Create($NaverShort + $Matches[1])
  $req.AllowAutoRedirect = $false
  $req.Timeout = 20000
  try { $res = $req.GetResponse() }
  catch {
    $ex = $_.Exception
    while ($ex -and -not ($ex -is [Net.WebException])) { $ex = $ex.InnerException }
    if (-not $ex -or -not $ex.Response) { throw '링크에 접속하지 못했어요.' }
    $res = $ex.Response
  }
  $location = $res.Headers['Location']
  $res.Close()
  if ($location -notmatch '/folder/([0-9a-f]{32})') { throw '저장 목록 공유 링크가 아니에요.' }
  $data = Get-Json "$NaverApi/$($Matches[1])/bookmarks?start=0&limit=500"
  if ($null -eq $data.bookmarkList) { throw '장소 목록을 읽지 못했어요.' }
  return @($data.bookmarkList | Where-Object { $_.name -and $_.px -and $_.py } | ForEach-Object {
    @{ name = $_.name; address = [string]$_.address; lng = $_.px; lat = $_.py }
  })
}

function Read-Config {
  if (-not (Test-Path -LiteralPath $ConfigFile)) { return $null }
  return (Get-Content -LiteralPath $ConfigFile -Raw -Encoding UTF8 | ConvertFrom-Json)
}

$script:home_ = $null
function Get-Home($config) {
  if ($config.homeLat -and $config.homeLng) { return @{ lat = [double]$config.homeLat; lng = [double]$config.homeLng } }
  if ($config.homeLink) {
    if (-not $script:home_ -or $script:home_.link -ne $config.homeLink) {
      $first = @(Get-Places $config.homeLink)[0]
      if (-not $first) { throw '집 링크에서 장소를 찾지 못했어요.' }
      $script:home_ = @{ link = $config.homeLink; lat = [double]$first.lat; lng = [double]$first.lng }
    }
    return $script:home_
  }
  return $null
}

function Get-Minutes([double]$Lat, [double]$Lng) {
  $config = Read-Config
  if (-not $config -or -not $config.odsayKey) { return @{ error = '설정 파일(route-config.json)에 ODsay 키를 넣어 주세요.'; fatal = $true } }
  $from = Get-Home $config
  if (-not $from) { return @{ error = '설정 파일(route-config.json)에 집 위치(homeLink 또는 homeLat·homeLng)를 넣어 주세요.'; fatal = $true } }
  $query = 'SX={0}&SY={1}&EX={2}&EY={3}' -f $from.lng.ToString($inv), $from.lat.ToString($inv), $Lng.ToString($inv), $Lat.ToString($inv)
  $data = Get-Json "$($OdsayApi)?$query&apiKey=$([Uri]::EscapeDataString($config.odsayKey))"
  if ($data.error) {
    $e = @($data.error)[0]
    $code = [string]$e.code
    $message = "$($e.message)$($e.msg)"
    if ($code -eq '-98') {
      # 700m 이내는 대중교통 경로가 없어서 걸어가는 시간(시속 4km, 직선거리)으로 봐요.
      $dy = ($Lat - $from.lat) * 111.0
      $dx = ($Lng - $from.lng) * 111.0 * [Math]::Cos($from.lat * [Math]::PI / 180)
      return @{ minutes = [int][Math]::Max(1, [Math]::Ceiling([Math]::Sqrt($dx * $dx + $dy * $dy) / 4 * 60)); mode = '도보' }
    }
    $perPlace = @('-99', '3', '4', '5', '6') -contains $code
    return @{ error = "ODsay 오류 $($code): $message"; fatal = (-not $perPlace) }
  }
  $path = @($data.result.path)[0]
  if (-not $path) { return @{ error = 'ODsay에 대중교통 경로가 없어요.'; fatal = $false } }
  $mode = switch ([int]$path.pathType) { 1 { '지하철' } 2 { '버스' } 3 { '지하철+버스' } default { '대중교통' } }
  return @{ minutes = [int]$path.info.totalTime; mode = $mode }
}

function Send($context, [string]$Type, [string]$Body) {
  $bytes = [Text.Encoding]::UTF8.GetBytes($Body)
  $context.Response.ContentType = "$Type; charset=utf-8"
  $context.Response.Headers['Cache-Control'] = 'no-store'
  $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
  $context.Response.Close()
}

$listener = New-Object Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host "동선 앱: http://localhost:$Port/  (끄려면 이 창을 닫아요)"
if (-not $NoBrowser) { Start-Process "http://localhost:$Port/" }

while ($listener.IsListening) {
  $context = $listener.GetContext()
  try {
    $request = $context.Request
    $path = $request.Url.AbsolutePath
    if ($path -eq '/') { Send $context 'text/html' ([IO.File]::ReadAllText($appFile, [Text.Encoding]::UTF8)); continue }
    # 다른 웹사이트가 몰래 부르지 못하게 앱이 붙이는 표시를 확인해요.
    if (-not $path.StartsWith('/api/') -or $request.Headers['X-Route'] -ne '1') { $context.Response.StatusCode = 404; $context.Response.Close(); continue }
    $q = @{}
    foreach ($pair in $request.Url.Query.TrimStart('?').Split('&')) {
      $kv = $pair.Split('=', 2)
      if ($kv.Length -eq 2) { $q[$kv[0]] = [Uri]::UnescapeDataString($kv[1]) }
    }
    try {
      if ($path -eq '/api/import') { $result = @{ places = @(Get-Places $q.link) } }
      elseif ($path -eq '/api/time') { $result = Get-Minutes ([double]::Parse($q.lat, $inv)) ([double]::Parse($q.lng, $inv)) }
      else { $result = @{ error = '없는 요청이에요.' } }
    }
    catch { $result = @{ error = $_.Exception.Message; fatal = $true } }
    Send $context 'application/json' (ConvertTo-Json -InputObject $result -Depth 5 -Compress)
  }
  catch { Write-Host "요청 처리 실패: $($_.Exception.Message)" }
}
