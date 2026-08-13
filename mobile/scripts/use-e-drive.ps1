<#!
.SYNOPSIS
Configures the current PowerShell session to keep SupaShop mobile build caches on E:.

.DESCRIPTION
Dot-source this script before a local Android build:
  . .\scripts\use-e-drive.ps1
  npm install
  npx expo run:android
#>

$SupaShopCacheRoot = 'E:\SupaShopCache'
$NpmCache = Join-Path $SupaShopCacheRoot 'npm'
$GradleCache = Join-Path $SupaShopCacheRoot 'gradle'
$AndroidBuildCache = Join-Path $SupaShopCacheRoot 'android-build'

New-Item -ItemType Directory -Force -Path $NpmCache, $GradleCache, $AndroidBuildCache | Out-Null

$env:NPM_CONFIG_CACHE = $NpmCache
$env:GRADLE_USER_HOME = $GradleCache
$env:ANDROID_SDK_HOME = $AndroidBuildCache

Write-Host "SupaShop mobile caches are using $SupaShopCacheRoot"
Write-Host 'This applies to the current PowerShell window. Run your npm or Expo command next.'
