# Converte a proposta .docx em PDF pelo próprio Word (fica idêntico ao que o Word mostra). O .docx não é alterado.
param([Parameter(Mandatory = $true)][string]$Docx, [Parameter(Mandatory = $true)][string]$Pdf)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$word = New-Object -ComObject Word.Application
try {
  $word.Visible = $false
  $word.DisplayAlerts = 0
  $doc = $word.Documents.Open($Docx, $false, $true)   # sem conversão, só leitura
  $doc.ExportAsFixedFormat($Pdf, 17)                  # 17 = PDF
  $doc.Close($false)
}
catch {
  [Console]::Error.WriteLine("O Word não conseguiu gerar o PDF: $($_.Exception.Message)")
  exit 1
}
finally {
  $word.Quit()
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($word)
}
