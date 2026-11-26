$ErrorActionPreference = 'Stop'
$taskDir = 'D:\Code\JourneyLink\deliverables'
$word = $null
$wordDoc = $null
$ppt = $null
$deck = $null
try {
    $word = New-Object -ComObject Word.Application
    $word.Visible = $false
    $word.DisplayAlerts = 0
    $wordDoc = $word.Documents.Open((Join-Path $taskDir 'JourneyLink_Bao_cao_phan_tich_2026-11-26.docx'))
    $wordDoc.ExportAsFixedFormat((Join-Path $taskDir 'JourneyLink_Bao_cao_phan_tich_2026-11-26.pdf'),17)
    $pages = $wordDoc.ComputeStatistics(2)
    Write-Output "Word pages: $pages"
    $wordDoc.Close(0)
    $wordDoc = $null
    $word.Quit()
    $word = $null
    $ppt = New-Object -ComObject PowerPoint.Application
    $deck = $ppt.Presentations.Open((Join-Path $taskDir 'JourneyLink_Slide_bao_cao_2026-11-26.pptx'),0,0,0)
    $deck.SaveAs((Join-Path $taskDir 'JourneyLink_Slide_bao_cao_2026-11-26.pdf'),32)
    $previewDir = Join-Path $taskDir 'preview'
    New-Item -ItemType Directory -Path $previewDir -Force | Out-Null
    $deck.Export($previewDir,'PNG',1600,900)
    $overflow = @()
    foreach ($slide in $deck.Slides) {
        foreach ($shape in $slide.Shapes) {
            if ($shape.HasTextFrame -and $shape.TextFrame.HasText) {
                if ($shape.TextFrame2.TextRange.BoundHeight -gt ($shape.Height + 2)) {
                    $overflow += "Slide $($slide.SlideIndex): $($shape.TextFrame.TextRange.Text.Substring(0,[Math]::Min(50,$shape.TextFrame.TextRange.Text.Length)))"
                }
            }
        }
    }
    Write-Output "Slides: $($deck.Slides.Count)"
    Write-Output "Text overflow count: $($overflow.Count)"
    $overflow | Write-Output
    $deck.Close()
    $deck = $null
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($ppt)
    $ppt = $null
} finally {
    if ($wordDoc) { $wordDoc.Close(0) }
    if ($word) { $word.Quit() }
    if ($deck) { $deck.Close() }
    if ($ppt) { [void][Runtime.InteropServices.Marshal]::ReleaseComObject($ppt) }
}
