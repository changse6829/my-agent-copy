# 네이버 지도 공유 링크 4개에서 장소 목록이 읽히는지만 확인해요. 앱 파일은 건드리지 않아요.
# 링크는 ..\sample\input-1.txt에서 읽고, 결과는 화면과 result.json에 남겨요.
param(
  [string]$InputFile = (Join-Path $PSScriptRoot '..\sample\input-1.txt'),
  [string]$ApiBase = 'https://pages.map.naver.com/save-pages/api/maps-bookmark/v3/shares'
)
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

# 짧은 링크가 어디로 연결되는지만 읽어요(따라가지는 않아요).
function Get-ShareId([string]$Link) {
  $req = [Net.WebRequest]::Create($Link)
  $req.AllowAutoRedirect = $false
  $req.Timeout = 20000
  try { $res = $req.GetResponse() }
  catch {
    $ex = $_.Exception
    while ($ex -and -not ($ex -is [Net.WebException])) { $ex = $ex.InnerException }
    if (-not $ex -or -not $ex.Response) { throw }
    $res = $ex.Response
  }
  $location = $res.Headers['Location']
  $res.Close()
  if ($location -match '/folder/([0-9a-f]{32})') { return $Matches[1] }
  throw "공유 폴더 주소를 찾지 못했어요: $location"
}

function Get-Json([string]$Url) {
  $client = New-Object Net.WebClient
  $client.Encoding = [Text.Encoding]::UTF8
  # 가끔 생기는 서버 오류에 대비해 세 번까지 시도해요.
  for ($i = 1; $i -le 3; $i++) {
    try { return ($client.DownloadString($Url) | ConvertFrom-Json) }
    catch { if ($i -eq 3) { throw }; Start-Sleep -Seconds (3 * $i) }
  }
}

$results = @()
$category = '?'
foreach ($line in (Get-Content -LiteralPath $InputFile -Encoding UTF8)) {
  if ($line -match '^\s*-\s*\[(.+?)\]') { $category = $Matches[1]; continue }
  if ($line -notmatch '(https://naver\.me/\w+)') { continue }
  $link = $Matches[1]
  Write-Host ""
  Write-Host "[$category] $link"
  $item = [ordered]@{ category = $category; link = $link; ok = $false; error = $null; places = @() }
  try {
    $id = Get-ShareId $link
    $data = Get-Json "$ApiBase/$id/bookmarks?start=0&limit=500"
    if ($null -eq $data.bookmarkList) { throw '응답에 장소 목록(bookmarkList)이 없어요.' }
    $item.places = @($data.bookmarkList | ForEach-Object {
      [ordered]@{ name = $_.name; address = $_.address; lng = $_.px; lat = $_.py }
    })
    $complete = @($item.places | Where-Object { $_.name -and $_.address -and $_.lng -and $_.lat })
    $item.ok = ($item.places.Count -gt 0 -and $complete.Count -eq $item.places.Count)
    Write-Host ("  장소 {0}곳, 이름·주소·좌표가 모두 있는 곳 {1}곳" -f $item.places.Count, $complete.Count)
    $item.places | Select-Object -First 3 | ForEach-Object { Write-Host ("   - {0} / {1}" -f $_.name, $_.address) }
  }
  catch {
    $item.error = $_.Exception.Message
    Write-Host "  실패: $($item.error)"
  }
  $results += $item
}

$out = Join-Path $PSScriptRoot 'result.json'
[IO.File]::WriteAllText($out, (ConvertTo-Json -InputObject @($results) -Depth 6), (New-Object Text.UTF8Encoding $false))
$passed = @($results | Where-Object { $_.ok }).Count
Write-Host ""
Write-Host ("링크 {0}개 중 {1}개 성공. 결과 파일: {2}" -f $results.Count, $passed, $out)
