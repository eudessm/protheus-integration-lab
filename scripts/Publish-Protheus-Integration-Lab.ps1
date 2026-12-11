$ErrorActionPreference = "Stop"

$Owner = "eudessm"
$RepoName = "protheus-integration-lab"
$FullName = "$Owner/$RepoName"
$Source = Join-Path $PSScriptRoot "protheus-integration-lab"
$Destination = "C:\Git\GitHub\$RepoName"

Write-Host "=== PUBLICAÇÃO SEGURA: $FullName ===" -ForegroundColor Cyan

if (-not (Test-Path (Join-Path $Source "package.json"))) {
    throw "Pasta fonte não encontrada: $Source. Extraia o ZIP mantendo a pasta protheus-integration-lab ao lado deste script."
}
if (Test-Path $Destination) {
    throw "Destino já existe: $Destination. Nada foi sobrescrito. Revise o diretório manualmente antes de continuar."
}
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw "Git não encontrado no PATH." }
if (-not (Get-Command gh -ErrorAction SilentlyContinue)) { throw "GitHub CLI (gh) não encontrado no PATH." }

& gh auth status | Out-Host
if ($LASTEXITCODE -ne 0) { throw "GitHub CLI não está autenticado." }

& gh repo view $FullName *> $null
if ($LASTEXITCODE -eq 0) { throw "O repositório $FullName já existe. Por segurança, a publicação foi interrompida." }

New-Item -ItemType Directory -Path $Destination | Out-Null
Copy-Item -Path (Join-Path $Source "*") -Destination $Destination -Recurse -Force
Set-Location $Destination

Write-Host "=== TESTES E CHECAGENS ===" -ForegroundColor Cyan
& node --version
& npm test
if ($LASTEXITCODE -ne 0) { throw "Testes falharam. O repositório remoto não foi criado." }
& npm run check
if ($LASTEXITCODE -ne 0) { throw "Checagem de sintaxe falhou. O repositório remoto não foi criado." }

Write-Host "=== GIT INIT / COMMIT ===" -ForegroundColor Cyan
& git init -b main
if ($LASTEXITCODE -ne 0) { throw "git init falhou." }
& git add --all
if ($LASTEXITCODE -ne 0) { throw "git add falhou." }
& git diff --cached --quiet
if ($LASTEXITCODE -eq 0) { throw "Nenhum arquivo staged. Commit cancelado." }
& git commit -m "feat: add Protheus integration monitoring lab"
if ($LASTEXITCODE -ne 0) { throw "git commit falhou." }

Write-Host "=== CRIAR REPOSITÓRIO PÚBLICO E ENVIAR ===" -ForegroundColor Cyan
& gh repo create $FullName --public --source $Destination --remote origin --push
if ($LASTEXITCODE -ne 0) { throw "Criação ou push falhou. Preserve a pasta local e revise o estado com git status." }

$Remote = gh repo view $FullName --json name,owner,visibility,defaultBranchRef,url | ConvertFrom-Json
$LocalSha = (git rev-parse HEAD).Trim()
$RemoteSha = (git ls-remote origin refs/heads/main).Split("`t")[0]
if ($Remote.owner.login -ne $Owner -or $Remote.visibility -ne "PUBLIC" -or $Remote.defaultBranchRef.name -ne "main" -or $RemoteSha -ne $LocalSha) {
    throw "A verificação final não corresponde ao esperado. Local=$LocalSha; remoto=$RemoteSha; visibilidade=$($Remote.visibility); branch=$($Remote.defaultBranchRef.name)."
}

Write-Host "=== PUBLICAÇÃO CONFIRMADA ===" -ForegroundColor Green
Write-Host "URL: $($Remote.url)"
Write-Host "Branch: $($Remote.defaultBranchRef.name)"
Write-Host "Commit: $LocalSha"
& git status --short --branch
Write-Host "Abra o projeto com: Set-Location '$Destination'; npm start" -ForegroundColor Cyan
