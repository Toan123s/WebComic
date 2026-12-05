param(
    [string] $SourceDirectory = (Join-Path $PSScriptRoot '..\..\Pictures\Andy\Andy-020'),

    [string] $UploadsDirectory = (Join-Path $PSScriptRoot '..\..\uploads')
)

$ErrorActionPreference = 'Stop'

$sourceRoot = (Resolve-Path -LiteralPath $SourceDirectory).Path
$pagesDirectory = Join-Path $sourceRoot 'Pages-JPG'
$coverSource = Join-Path $sourceRoot 'Andy_Comics_020_cover.jpg'
$seedSql = Join-Path $PSScriptRoot 'AndyComics20.sql'
$uploadsRoot = [System.IO.Path]::GetFullPath($UploadsDirectory)

if (-not (Test-Path -LiteralPath $coverSource -PathType Leaf)) {
    throw "Cover image not found: $coverSource"
}
if (-not (Test-Path -LiteralPath $pagesDirectory -PathType Container)) {
    throw "Pages directory not found: $pagesDirectory"
}
if (-not (Test-Path -LiteralPath $seedSql -PathType Leaf)) {
    throw "Seed SQL not found: $seedSql"
}

$pageFiles = @()
for ($pageNumber = 0; $pageNumber -lt 52; $pageNumber++) {
    $fileName = 'Andy_Comics_020_{0:D4}.jpg' -f $pageNumber
    $sourcePath = Join-Path $pagesDirectory $fileName
    if (-not (Test-Path -LiteralPath $sourcePath -PathType Leaf)) {
        throw "Expected source page is missing: $sourcePath"
    }
    $pageFiles += [PSCustomObject]@{
        PageNumber = $pageNumber + 1
        SourcePath = $sourcePath
        FileName = '00000000-0000-4000-8000-{0:D12}.jpg' -f ($pageNumber + 1)
    }
}

$sqlcmd = Get-Command sqlcmd -ErrorAction SilentlyContinue
if (-not $sqlcmd) {
    throw 'sqlcmd was not found. Install SQL Server command-line tools or run the SQL seed manually.'
}

$sqlOutput = & $sqlcmd.Source -S localhost -d comichub -E -b -f 65001 -i $seedSql -h -1 -W -s '|'
if ($LASTEXITCODE -ne 0) {
    throw "Andy Comics SQL seed failed: $($sqlOutput -join [Environment]::NewLine)"
}

$seedLine = $sqlOutput |
    ForEach-Object { "$_".Trim() } |
    Where-Object { $_ -match '^ANDY20_SEED\|[0-9]+\|[0-9]+$' } |
    Select-Object -Last 1

if (-not $seedLine) {
    throw "The SQL seed completed without returning comic and chapter IDs: $($sqlOutput -join [Environment]::NewLine)"
}

$seedParts = $seedLine -split '\|'
$comicId = $seedParts[1]
$chapterId = $seedParts[2]
$coverFileName = '00000000-0000-4000-8000-000000000999.jpg'
$coverTarget = Join-Path $uploadsRoot "local\covers\$comicId\$coverFileName"

function Copy-SeedImage {
    param(
        [string] $Source,
        [string] $Destination
    )

    $destinationDirectory = Split-Path -Parent $Destination
    if (-not (Test-Path -LiteralPath $destinationDirectory)) {
        New-Item -ItemType Directory -Path $destinationDirectory -Force | Out-Null
    }

    if (Test-Path -LiteralPath $Destination -PathType Leaf) {
        $sourceHash = (Get-FileHash -LiteralPath $Source -Algorithm SHA256).Hash
        $destinationHash = (Get-FileHash -LiteralPath $Destination -Algorithm SHA256).Hash
        if ($sourceHash -ne $destinationHash) {
            throw "Refusing to overwrite a different existing image: $Destination"
        }
        return
    }

    Copy-Item -LiteralPath $Source -Destination $Destination
}

Copy-SeedImage -Source $coverSource -Destination $coverTarget

foreach ($page in $pageFiles) {
    $pageTarget = Join-Path $uploadsRoot (
        "local\chapters\$comicId\$chapterId\$($page.FileName)")
    Copy-SeedImage -Source $page.SourcePath -Destination $pageTarget
}

Write-Output "Seeded Andy Comics #20: comic $comicId, chapter $chapterId, 52 pages."
