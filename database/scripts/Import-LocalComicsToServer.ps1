<#
.SYNOPSIS
    Imports local ComicHub comics and their images into a server through the API.
.DESCRIPTION
    The default run is read-only and prints a preflight plan. Use -Execute only
    after reviewing the plan. Each source creator account needs AUTHOR and an
    active Creator subscription. Chapter pages retain their local database
    order; files named TrangN_AnhM are treated as separate pages and are not
    stitched together.
    Comics are submitted to moderation, but this script never publishes them.
.EXAMPLE
    .\database\scripts\Import-LocalComicsToServer.ps1
.EXAMPLE
    .\database\scripts\Import-LocalComicsToServer.ps1 -Execute
#>
param(
    [switch] $Execute,

    [string] $ApiBaseUrl = 'https://comichub-backend-cus3.onrender.com',

    [string] $SqlServer = 'localhost',

    [string] $Database = 'comichub',

    [string] $UploadsDirectory = (Join-Path $PSScriptRoot '..\..\uploads')
)

$ErrorActionPreference = 'Stop'
$apiRoot = $ApiBaseUrl.TrimEnd('/')
$uploadsRoot = [System.IO.Path]::GetFullPath($UploadsDirectory)
$statePath = Join-Path $uploadsRoot '.comic-import-state.json'
$maxFileBytes = 10MB
$maxBatchBytes = 45MB

function Invoke-SourceQuery {
    param([string] $Query)

    $connectionString = 'Data Source={0};Initial Catalog={1};Integrated Security=SSPI;TrustServerCertificate=True' -f `
        $SqlServer, $Database
    $connection = New-Object System.Data.SqlClient.SqlConnection($connectionString)
    $command = $connection.CreateCommand()
    $command.CommandText = $Query
    $adapter = New-Object System.Data.SqlClient.SqlDataAdapter($command)
    $table = New-Object System.Data.DataTable
    try {
        $connection.Open()
        [void] $adapter.Fill($table)
    }
    finally {
        $adapter.Dispose()
        $command.Dispose()
        $connection.Dispose()
    }
    return ,$table
}

function Get-AssetPath {
    param([string] $ObjectKey)

    if ([string]::IsNullOrWhiteSpace($ObjectKey) -or $ObjectKey -notmatch '^local/') {
        throw "Expected a local/ image key but received '$ObjectKey'."
    }
    $relativePath = $ObjectKey.Replace('/', '\')
    $fullPath = [System.IO.Path]::GetFullPath((Join-Path $uploadsRoot $relativePath))
    if (-not $fullPath.StartsWith(
            $uploadsRoot + [System.IO.Path]::DirectorySeparatorChar,
            [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "Image key resolves outside the uploads directory: $ObjectKey"
    }
    if (-not (Test-Path -LiteralPath $fullPath -PathType Leaf)) {
        throw "Image file does not exist: $fullPath"
    }
    return $fullPath
}

function Get-LocalComics {
    $comicsTable = Invoke-SourceQuery @'
SELECT c.id, c.title, c.slug, c.description, c.publication_status, c.cover_url,
       u.username AS author_username
FROM comics c
JOIN users u ON u.id = c.author_id
WHERE c.is_deleted = 0
  AND EXISTS (
      SELECT 1
      FROM chapters ch
      JOIN chapter_pages cp ON cp.chapter_id = ch.id
      WHERE ch.comic_id = c.id
        AND ch.is_deleted = 0
        AND cp.image_url LIKE 'local/%')
  AND NOT EXISTS (
      SELECT 1
      FROM chapters ch
      JOIN chapter_pages cp ON cp.chapter_id = ch.id
      WHERE ch.comic_id = c.id
        AND ch.is_deleted = 0
        AND cp.image_url NOT LIKE 'local/%')
ORDER BY c.slug;
'@

    $categoryTable = Invoke-SourceQuery @'
SELECT cc.comic_id, cat.slug
FROM comic_categories cc
JOIN categories cat ON cat.id = cc.category_id
ORDER BY cc.comic_id, cat.slug;
'@

    $chapterTable = Invoke-SourceQuery @'
SELECT ch.id, ch.comic_id, ch.chapter_number, ch.title
FROM chapters ch
WHERE ch.is_deleted = 0
  AND EXISTS (
      SELECT 1 FROM chapter_pages cp
      WHERE cp.chapter_id = ch.id AND cp.image_url LIKE 'local/%')
ORDER BY ch.comic_id, ch.chapter_number;
'@

    $pageTable = Invoke-SourceQuery @'
SELECT cp.chapter_id, cp.page_number, cp.image_url
FROM chapter_pages cp
JOIN chapters ch ON ch.id = cp.chapter_id
WHERE ch.is_deleted = 0
  AND cp.image_url LIKE 'local/%'
ORDER BY cp.chapter_id, cp.page_number;
'@

    $comicById = @{}
    foreach ($row in $comicsTable.Rows) {
        $id = [long] $row.id
        $coverKey = $null
        if (-not [string]::IsNullOrWhiteSpace([string] $row.cover_url)) {
            if ([string] $row.cover_url -notmatch '^/api/comics/\d+/cover/([^/?]+)$') {
                throw "Comic $id has an unsupported cover URL: $($row.cover_url)"
            }
            $coverKey = "local/covers/$id/$($Matches[1])"
        }
        $comicById[$id] = [PSCustomObject] @{
            SourceId = $id
            Title = [string] $row.title
            Slug = [string] $row.slug
            SourceAuthor = [string] $row.author_username
            Description = if ($row.IsNull('description')) { '' } else { [string] $row.description }
            PublicationStatus = [string] $row.publication_status
            CoverKey = $coverKey
            CoverPath = $null
            Categories = New-Object System.Collections.Generic.List[string]
            Chapters = New-Object System.Collections.Generic.List[object]
        }
    }

    foreach ($row in $categoryTable.Rows) {
        $comicId = [long] $row.comic_id
        if ($comicById.ContainsKey($comicId)) {
            $comicById[$comicId].Categories.Add([string] $row.slug)
        }
    }

    $chapterById = @{}
    foreach ($row in $chapterTable.Rows) {
        $comicId = [long] $row.comic_id
        if (-not $comicById.ContainsKey($comicId)) {
            continue
        }
        $chapter = [PSCustomObject] @{
            SourceId = [long] $row.id
            ChapterNumber = [decimal] $row.chapter_number
            Title = [string] $row.title
            Pages = New-Object System.Collections.Generic.List[object]
        }
        $comicById[$comicId].Chapters.Add($chapter)
        $chapterById[$chapter.SourceId] = $chapter
    }

    foreach ($row in $pageTable.Rows) {
        $chapterId = [long] $row.chapter_id
        if ($chapterById.ContainsKey($chapterId)) {
            $page = [PSCustomObject] @{
                PageNumber = [int] $row.page_number
                ObjectKey = [string] $row.image_url
                Path = $null
                Length = 0L
            }
            $chapterById[$chapterId].Pages.Add($page)
        }
    }

    $comics = @($comicById.Values | Sort-Object Slug)
    foreach ($comic in $comics) {
        if ($comic.Chapters.Count -eq 0) {
            throw "Comic '$($comic.Slug)' has no local chapter pages."
        }
        foreach ($chapter in $comic.Chapters) {
            if ($chapter.Pages.Count -eq 0) {
                throw "Chapter '$($chapter.Title)' has no local pages."
            }
            $expected = 1
            foreach ($page in $chapter.Pages) {
                if ($page.PageNumber -ne $expected) {
                    throw "Chapter '$($chapter.Title)' has a page-number gap at $expected."
                }
                $page.Path = Get-AssetPath $page.ObjectKey
                $page.Length = (Get-Item -LiteralPath $page.Path).Length
                if ($page.Length -gt $maxFileBytes) {
                    throw "Image exceeds the backend 10 MB limit: $($page.Path)"
                }
                $expected++
            }
        }
        if ($comic.CoverKey) {
            $comic.CoverPath = Get-AssetPath $comic.CoverKey
            if ((Get-Item -LiteralPath $comic.CoverPath).Length -gt $maxFileBytes) {
                throw "Cover exceeds the backend 10 MB limit: $($comic.CoverPath)"
            }
        }
    }
    return $comics
}

function Save-ImportState {
    param($State)
    $State | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $statePath -Encoding UTF8
}

function Invoke-Api {
    param(
        [string] $Method,
        [string] $Path,
        $Body = $null,
        [System.Net.Http.HttpContent] $Content = $null
    )

    $request = New-Object System.Net.Http.HttpRequestMessage(
        ([System.Net.Http.HttpMethod]::new($Method)),
        [Uri]::new($apiRoot + $Path))
    if (-not [string]::IsNullOrWhiteSpace($script:accessToken)) {
        $request.Headers.Authorization =
            New-Object System.Net.Http.Headers.AuthenticationHeaderValue('Bearer', $script:accessToken)
    }
    if ($null -ne $Content) {
        $request.Content = $Content
    }
    elseif ($null -ne $Body) {
        $json = ConvertTo-Json -InputObject $Body -Depth 20 -Compress
        $request.Content = New-Object System.Net.Http.StringContent(
            $json, [System.Text.Encoding]::UTF8, 'application/json')
    }

    try {
        $response = $script:httpClient.SendAsync($request).GetAwaiter().GetResult()
        $responseBody = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        if (-not $response.IsSuccessStatusCode) {
            throw "API $Method $Path returned $([int] $response.StatusCode): $responseBody"
        }
        if ([string]::IsNullOrWhiteSpace($responseBody)) {
            return $null
        }
        return $responseBody | ConvertFrom-Json
    }
    finally {
        $request.Dispose()
        if ($null -ne $response) {
            $response.Dispose()
        }
    }
}

function Connect-TargetCreator {
    param([string] $Username)

    $securePassword = Read-Host (
        "Production password for creator '{0}'" -f $Username) -AsSecureString
    $passwordHandle = [IntPtr]::Zero
    $password = $null
    $loginResponse = $null
    $loginContent = $null
    try {
        $passwordHandle = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
        $password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordHandle)
        $loginJson = ConvertTo-Json -InputObject @{
            username = $Username
            password = $password
        } -Compress
        $loginContent = New-Object System.Net.Http.StringContent(
            $loginJson, [System.Text.Encoding]::UTF8, 'application/json')
        $loginResponse = $script:httpClient.PostAsync(
            $apiRoot + '/api/auth/login', $loginContent).GetAwaiter().GetResult()
        $loginBody = $loginResponse.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        if (-not $loginResponse.IsSuccessStatusCode) {
            throw "Login for creator '$Username' failed with HTTP $([int] $loginResponse.StatusCode)."
        }

        $session = $loginBody | ConvertFrom-Json
        if ($session.roles -notcontains 'AUTHOR') {
            throw "Production account '$Username' does not have the AUTHOR role."
        }

        $script:accessToken = [string] $session.accessToken
        $session = $null
        $loginBody = $null
        $loginJson = $null
        $subscription = Invoke-Api -Method 'GET' -Path '/api/subscriptions/me'
        if (-not $subscription.creatorAccessActive) {
            throw "Production account '$Username' needs an active Creator subscription."
        }
        $ownedComics = @(Invoke-Api -Method 'GET' -Path '/api/comics/mine')
        return [PSCustomObject] @{
            Username = $Username
            AccessToken = $script:accessToken
            OwnedComics = $ownedComics
        }
    }
    finally {
        $script:accessToken = $null
        if ($passwordHandle -ne [IntPtr]::Zero) {
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordHandle)
        }
        $securePassword.Dispose()
        if ($null -ne $loginContent) {
            $loginContent.Dispose()
        }
        if ($null -ne $loginResponse) {
            $loginResponse.Dispose()
        }
        $password = $null
    }
}

function New-MultipartContent {
    param(
        [object[]] $Files,
        [string] $FieldName
    )

    $multipart = New-Object System.Net.Http.MultipartFormDataContent
    foreach ($file in $Files) {
        $stream = [System.IO.File]::OpenRead($file.Path)
        $fileContent = New-Object System.Net.Http.StreamContent($stream)
        $extension = [System.IO.Path]::GetExtension($file.Path).ToLowerInvariant()
        $contentType = switch ($extension) {
            '.png' { 'image/png' }
            '.jpg' { 'image/jpeg' }
            '.jpeg' { 'image/jpeg' }
            '.webp' { 'image/webp' }
            default {
                $stream.Dispose()
                $multipart.Dispose()
                throw "Unsupported image format: $extension"
            }
        }
        $fileContent.Headers.ContentType =
            New-Object System.Net.Http.Headers.MediaTypeHeaderValue($contentType)
        $multipart.Add($fileContent, $FieldName, [System.IO.Path]::GetFileName($file.Path))
    }
    return $multipart
}

$comics = Get-LocalComics
if ($comics.Count -eq 0) {
    throw "No comics with local image keys were found in '$Database'."
}

$totalPages = 0
$totalBytes = 0L
foreach ($comic in $comics) {
    foreach ($chapter in $comic.Chapters) {
        $totalPages += $chapter.Pages.Count
        $totalBytes += [long] (($chapter.Pages | Measure-Object Length -Sum).Sum)
    }
    if ($comic.CoverPath) {
        $totalBytes += (Get-Item -LiteralPath $comic.CoverPath).Length
    }
}

Write-Output ("Source comics: {0}; chapters: {1}; pages: {2}; images: {3:N1} MiB" -f `
    $comics.Count,
    (($comics | ForEach-Object { $_.Chapters.Count } | Measure-Object -Sum).Sum),
    $totalPages,
    ($totalBytes / 1MB))
foreach ($comic in $comics) {
    $comicPages = ($comic.Chapters | ForEach-Object { $_.Pages.Count } |
        Measure-Object -Sum).Sum
    Write-Output ("  {0} - owner {1}; {2} chapter(s), {3} page(s), categories: {4}" -f `
        $comic.Title, $comic.SourceAuthor, $comic.Chapters.Count, $comicPages,
        ($comic.Categories -join ', '))
}

if (-not $Execute) {
    Write-Output 'Plan only. Review the list, then rerun with -Execute to upload through the API.'
    return
}

Add-Type -AssemblyName System.Net.Http
$script:httpClient = New-Object System.Net.Http.HttpClient
$script:httpClient.Timeout = [TimeSpan]::FromMinutes(10)
$script:accessToken = $null
$ownerUsernames = @($comics | ForEach-Object { $_.SourceAuthor } | Sort-Object -Unique)
$ownerMapping = @(
    $comics | Sort-Object SourceId | ForEach-Object {
        '{0}={1}' -f $_.SourceId, $_.SourceAuthor
    }
) -join ';'
$ownerContexts = @{}
try {
    $targetCategories = Invoke-Api -Method 'GET' -Path '/api/categories'
    $categoryIdsBySlug = @{}
    foreach ($category in $targetCategories) {
        $categoryIdsBySlug[[string] $category.slug] = [int] $category.id
    }
    $requiredCategorySlugs = @(
        foreach ($sourceComic in $comics) {
            foreach ($slug in $sourceComic.Categories) {
                $slug
            }
        }
    ) | Sort-Object -Unique
    $missingCategories = @($requiredCategorySlugs | Where-Object {
        -not $categoryIdsBySlug.ContainsKey($_)
    })
    if ($missingCategories.Count -gt 0) {
        throw "Create these categories on the target first (requires ADMIN): $($missingCategories -join ', ')"
    }

    $state = @{}
    if (Test-Path -LiteralPath $statePath -PathType Leaf) {
        $loadedState = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
        foreach ($property in $loadedState.PSObject.Properties) {
            $state[$property.Name] = $property.Value
        }
        if ($null -eq $state['_target'] -or
                $state['_target'].apiBaseUrl -ne $apiRoot -or
                $state['_target'].ownerMapping -ne $ownerMapping) {
            throw 'The saved import state belongs to a different server or owner mapping.'
        }
    }
    else {
        $state['_target'] = [PSCustomObject] @{
            apiBaseUrl = $apiRoot
            ownerMapping = $ownerMapping
        }
    }

    foreach ($username in $ownerUsernames) {
        Write-Output "Checking production creator account '$username'."
        $ownerContexts[$username] = Connect-TargetCreator $username
    }

    foreach ($sourceComic in $comics) {
        $stateKey = [string] $sourceComic.SourceId
        if (-not $state.ContainsKey($stateKey)) {
            $ownedComics = $ownerContexts[$sourceComic.SourceAuthor].OwnedComics
            $existing = @($ownedComics | Where-Object { $_.title -eq $sourceComic.Title })
            if ($existing.Count -gt 0) {
                throw "A comic titled '$($sourceComic.Title)' already exists in account '$($sourceComic.SourceAuthor)'. Reconcile it before importing."
            }
        }
    }

    foreach ($sourceComic in $comics) {
        $script:accessToken = $ownerContexts[$sourceComic.SourceAuthor].AccessToken
        $ownedComics = $ownerContexts[$sourceComic.SourceAuthor].OwnedComics
        $stateKey = [string] $sourceComic.SourceId
        $targetComicId = $null
        $targetComic = $null
        if ($state.ContainsKey($stateKey)) {
            $targetComicId = [long] $state[$stateKey].targetComicId
            $targetComic = Invoke-Api -Method 'GET' -Path "/api/comics/$targetComicId"
            if ($targetComic.title -ne $sourceComic.Title) {
                throw "Saved import state does not match source comic '$($sourceComic.Title)'."
            }
            if ($targetComic.moderationStatus -ne 'DRAFT' -and
                    $targetComic.moderationStatus -ne 'REJECTED') {
                Write-Output ("Resumed '{0}' at status {1}; it was not changed." -f `
                    $sourceComic.Title, $targetComic.moderationStatus)
                continue
            }
        }
        else {
            $existing = @($ownedComics | Where-Object { $_.title -eq $sourceComic.Title })
            if ($existing.Count -gt 0) {
                throw "A comic titled '$($sourceComic.Title)' already exists in this account. Reconcile it before importing."
            }
            $created = Invoke-Api -Method 'POST' -Path '/api/comics' -Body @{
                title = $sourceComic.Title
                description = $sourceComic.Description
                publicationStatus = $sourceComic.PublicationStatus
            }
            $targetComicId = [long] $created.id
            $state[$stateKey] = [PSCustomObject] @{
                targetComicId = $targetComicId
            }
            Save-ImportState $state
            $targetComic = $created
        }

        if ($sourceComic.Categories.Count -gt 0) {
            $targetCategoryIds = @(
                $sourceComic.Categories |
                    ForEach-Object { $categoryIdsBySlug[$_] } |
                    Sort-Object -Unique
            )
            [void] (Invoke-Api -Method 'PUT' `
                -Path "/api/comics/$targetComicId/categories" `
                -Body @{ categoryIds = $targetCategoryIds })
        }

        if ($sourceComic.CoverPath -and [string]::IsNullOrWhiteSpace($targetComic.coverUrl)) {
            $cover = [PSCustomObject] @{
                Path = $sourceComic.CoverPath
            }
            $coverContent = New-MultipartContent -Files @($cover) -FieldName 'file'
            try {
                [void] (Invoke-Api -Method 'POST' `
                    -Path "/api/comics/$targetComicId/cover" `
                    -Content $coverContent)
            }
            finally {
                $coverContent.Dispose()
            }
        }

        $targetChapters = @(Invoke-Api -Method 'GET' `
            -Path "/api/comics/$targetComicId/chapters"
        )
        foreach ($sourceChapter in $sourceComic.Chapters) {
            $targetChapter = @($targetChapters | Where-Object {
                [decimal] $_.chapterNumber -eq $sourceChapter.ChapterNumber
            }) | Select-Object -First 1
            if ($null -eq $targetChapter) {
                $targetChapter = Invoke-Api -Method 'POST' `
                    -Path "/api/comics/$targetComicId/chapters" `
                    -Body @{
                        chapterNumber = $sourceChapter.ChapterNumber
                        title = $sourceChapter.Title
                    }
                $targetChapters += $targetChapter
            }

            $targetPages = Invoke-Api -Method 'GET' `
                -Path "/api/chapters/$($targetChapter.id)/pages"
            $existingPageCount = 0
            if ($null -ne $targetPages) {
                $existingPageCount = @($targetPages).Count
            }
            if ($existingPageCount -gt $sourceChapter.Pages.Count) {
                throw "Target chapter '$($sourceChapter.Title)' has more pages than the source."
            }

            $remainingPages = @($sourceChapter.Pages | Select-Object -Skip $existingPageCount)
            $batch = New-Object System.Collections.Generic.List[object]
            $batchBytes = 0L
            foreach ($page in $remainingPages) {
                if ($batch.Count -gt 0 -and ($batchBytes + $page.Length) -gt $maxBatchBytes) {
                    $content = New-MultipartContent -Files $batch.ToArray() -FieldName 'files'
                    try {
                        $uploaded = Invoke-Api -Method 'POST' `
                            -Path "/api/chapters/$($targetChapter.id)/pages" `
                            -Content $content
                        if (@($uploaded).Count -ne $batch.Count) {
                            throw "Upload response count did not match the batch for '$($sourceChapter.Title)'."
                        }
                    }
                    finally {
                        $content.Dispose()
                    }
                    $existingPageCount += $batch.Count
                    Write-Output ("  Uploaded {0}/{1} pages: {2}" -f `
                        $existingPageCount, $sourceChapter.Pages.Count, $sourceChapter.Title)
                    $batch.Clear()
                    $batchBytes = 0L
                }
                $batch.Add($page)
                $batchBytes += [long] $page.Length
            }
            if ($batch.Count -gt 0) {
                $content = New-MultipartContent -Files $batch.ToArray() -FieldName 'files'
                try {
                    $uploaded = Invoke-Api -Method 'POST' `
                        -Path "/api/chapters/$($targetChapter.id)/pages" `
                        -Content $content
                    if (@($uploaded).Count -ne $batch.Count) {
                        throw "Upload response count did not match the batch for '$($sourceChapter.Title)'."
                    }
                }
                finally {
                    $content.Dispose()
                }
                $existingPageCount += $batch.Count
                Write-Output ("  Uploaded {0}/{1} pages: {2}" -f `
                    $existingPageCount, $sourceChapter.Pages.Count, $sourceChapter.Title)
            }
            if ($existingPageCount -ne $sourceChapter.Pages.Count) {
                throw "Page import is incomplete for '$($sourceChapter.Title)'."
            }
        }

        if ($targetComic.moderationStatus -eq 'DRAFT' -or
                $targetComic.moderationStatus -eq 'REJECTED') {
            $submitted = Invoke-Api -Method 'POST' `
                -Path "/api/comics/$targetComicId/submit"
            if ($submitted.moderationStatus -eq 'PUBLISHED') {
                throw "Unexpected published status for '$($sourceComic.Title)'; inspect moderation configuration."
            }
            Write-Output ("Submitted '{0}' for moderation; resulting status: {1}" -f `
                $sourceComic.Title, $submitted.moderationStatus)
        }
        else {
            Write-Output ("'{0}' is already at status {1}; it was not resubmitted." -f `
                $sourceComic.Title, $targetComic.moderationStatus)
        }
    }

    Write-Output "Import complete. Comic/chapter pages are not published by this script."
    Write-Output "Local resume state: $statePath"
}
finally {
    $script:accessToken = $null
    foreach ($ownerContext in $ownerContexts.Values) {
        $ownerContext.AccessToken = $null
    }
    $script:httpClient.Dispose()
}
