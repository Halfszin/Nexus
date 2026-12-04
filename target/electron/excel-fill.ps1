# Preenche uma cópia do template TANGO no Excel nativo e exporta o PDF para assinatura, em duas etapas:
#   modo "preencher": escreve as células do pedido na cópia, confere e salva (sem PDF);
#   (o app grava então o texto das caixas de seleção direto no .xlsm — o Excel não atualiza as caixas sem macros)
#   modo "pdf": abre a cópia pronta, só leitura, e exporta o PDF.
# Macros e eventos ficam desligados; proteções do arquivo não são contornadas; layout, linhas e impressão não mudam.
param([Parameter(Mandatory = $true)][string]$Job)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8   # mensagens de erro chegam ao app com acentos certos

$j = Get-Content -Raw -Encoding UTF8 $Job | ConvertFrom-Json
$pdf = $j.modo -eq 'pdf'
if (-not $pdf) { Copy-Item -LiteralPath $j.template -Destination $j.xlsm }   # trabalha na cópia, nunca no original

$xl = New-Object -ComObject Excel.Application
$xl.Visible = $false
$xl.DisplayAlerts = $false
$xl.AskToUpdateLinks = $false
$xl.AutomationSecurity = 3   # msoAutomationSecurityForceDisable
$xl.EnableEvents = $false
$ok = $false
$codigo = 0
$etapa = 'abertura do arquivo'
try {
  $wb = $xl.Workbooks.Open($j.xlsm, 0, $pdf)   # 0 = não atualizar vínculos externos; no PDF, só leitura
  $ws = $wb.Worksheets.Item('Pedido de Vendas')
  if ($ws.Range('J3').Text -ne $j.versao) {
    throw "template na versão '$($ws.Range('J3').Text)', o app foi mapeado para '$($j.versao)': atualizar o mapeamento antes de usar"
  }
  if ($pdf) {
    $etapa = 'exportação do PDF'
    $ws.ExportAsFixedFormat(0, $j.pdf, 0, $true, $false)   # PDF, qualidade padrão, área de impressão original
    $wb.Close($false)
    $ok = $true
  }
  else {
    # o JSON vira Int32/Int64/Double/String no PowerShell; o Excel recebe sempre Double (número) ou String (texto),
    # porque Int32 direto numa propriedade COM falha com "não é possível converter Int32 em String"
    foreach ($p in $j.celulas.PSObject.Properties) {
      $etapa = "célula $($p.Name)"
      $v = $p.Value
      if ($v -is [int] -or $v -is [long] -or $v -is [double] -or $v -is [decimal]) { $ws.Range($p.Name).Value2 = [double]$v }
      else {
        # só algarismos (IE, número): a célula vira texto antes, para guardar o zero à esquerda sem o apóstrofo à mostra
        if ([string]$v -match '^\d+$') { $ws.Range($p.Name).NumberFormat = '@' }
        $ws.Range($p.Name).Value2 = [string]$v   # célula protegida gera erro: o pedido não é gerado
      }
    }
    # configuração personalizada: cada item na sua parte do template. As linhas 49 a 93 são divididas pelos títulos
    # CONFIGURAÇÃO DE KIT LV / KIT CV / OPCIONAL (que não são tocados); linha sem item fica com '-', como no template
    if ($j.secoes) {
      $etapa = 'itens da configuração'
      $titulo = @{}
      for ($r = 49; $r -le 93; $r++) {
        $t = (1..12 | ForEach-Object { [string]$ws.Cells.Item($r, $_).Text }) -join ' '
        if ($t -match 'CONFIGURA') {
          if ($t -match 'KIT\s*LV') { $titulo['LV'] = $r }
          elseif ($t -match 'KIT\s*CV') { $titulo['CV'] = $r }
          elseif ($t -match 'OPCIONA') { $titulo['OPCIONAL'] = $r }
        }
      }
      if ($titulo.Count -lt 3 -or -not ($titulo.LV -lt $titulo.CV -and $titulo.CV -lt $titulo.OPCIONAL)) {
        throw "não achei os títulos CONFIGURAÇÃO DE KIT LV, KIT CV e OPCIONAL nas linhas 49 a 93 do template"
      }
      $partes = [ordered]@{
        EX = @(49, ($titulo.LV - 1)); LV = @(($titulo.LV + 1), ($titulo.CV - 1))
        CV = @(($titulo.CV + 1), ($titulo.OPCIONAL - 1)); OPCIONAL = @(($titulo.OPCIONAL + 1), 93)
      }
      $nomes = @{ EX = 'EX'; LV = 'KIT LV'; CV = 'KIT CV'; OPCIONAL = 'OPCIONAL' }
      foreach ($s in $partes.Keys) {
        $de = $partes[$s][0]; $ate = $partes[$s][1]
        $lista = @($j.secoes.$s | Where-Object { $_ })
        if ($lista.Count -gt ($ate - $de + 1)) { throw "a parte $($nomes[$s]) tem $($lista.Count) itens e o template só tem $($ate - $de + 1) linhas" }
        for ($r = $de; $r -le $ate; $r++) {
          $i = $r - $de
          if ($i -lt $lista.Count) {
            $ws.Range("B$r").Value2 = [double]$lista[$i].qtd
            $ws.Range("F$r").Value2 = [string]$lista[$i].descricao
          }
          else { $ws.Range("B$r").Value2 = '-'; $ws.Range("F$r").Value2 = '-' }
        }
      }
    }

    $etapa = 'conferência'
    $xl.CalculateFull()

    # as mesmas conferências da macro Workbook_BeforeSave do template, e o total
    $erros = @()
    foreach ($c in 'A16', 'A19', 'P16', 'P20', 'P21', 'P22') {
      if ($ws.Range($c).Value2 -ne $true) { $erros += "validação do template falhou em $c" }
    }
    if ([math]::Abs([double]$ws.Range('L94').Value2 - [double]$j.total) -gt 0.005) {
      $erros += "total L94 = $($ws.Range('L94').Value2), esperado $($j.total)"
    }
    if ($erros.Count) { throw ($erros -join '; ') }

    # texto que cada caixa de seleção deve mostrar = o que a célula embaixo dela mostra
    $caixas = [ordered]@{}
    foreach ($p in $j.controles.PSObject.Properties) {
      if ($null -ne $j.celulas.($p.Value)) { $caixas[[string]$p.Name] = [string]$ws.Range([string]$p.Value).Text }
    }
    $etapa = 'gravação'
    $wb.Save()
    $wb.Close($false)
    $ok = $true
    Write-Output ($caixas | ConvertTo-Json -Compress)   # o app grava esses textos nas caixas do .xlsm
  }
}
catch {
  # só a mensagem, sem o texto técnico do PowerShell: o que falhou e onde
  [Console]::Error.WriteLine("Falhou em $etapa (linha $($_.InvocationInfo.ScriptLineNumber) do script): $($_.Exception.Message)")
  $codigo = 1
}
finally {
  if (-not $ok -and $wb) { $wb.Close($false) }
  $xl.EnableEvents = $true
  $xl.Quit()
  [void][Runtime.InteropServices.Marshal]::ReleaseComObject($xl)
  if (-not $ok -and -not $pdf) { Remove-Item -LiteralPath $j.xlsm -ErrorAction SilentlyContinue }   # não deixa cópia incompleta
}
if ($codigo) { exit $codigo }
