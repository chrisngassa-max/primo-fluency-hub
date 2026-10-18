#Requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][ValidateSet('Transmettre','Recevoir')][string]$Action,
    [string]$RepoRoot = 'D:\SITES\CAPTCF',
    [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
$node = (Get-Command node -ErrorAction Stop).Source
$tool = Join-Path $RepoRoot 'scripts\sync\captcf-photo.mjs'
if (-not (Test-Path -LiteralPath $tool)) { throw "Outil de photo Git absent : $tool" }
if ($DryRun) { & $node $tool Verifier $RepoRoot } else { & $node $tool $Action $RepoRoot }
if ($LASTEXITCODE -ne 0) { throw "Transmission/reception echouee (code $LASTEXITCODE). Voir le BLOCAGE ci-dessus." }
