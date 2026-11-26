import { Capacitor } from '@capacitor/core'
import { isNativePlatform } from '../lib/mobile'

export interface RemoteVersionInfo {
  version: string
  versionCode: number
  apkUrl: string
  releaseNotes: string
  publishedAt: string
  source?: 'github' | 'vercel'
}

export interface UpdateCheckResult {
  hasUpdate: boolean
  currentVersion: string
  currentVersionCode: number
  latestVersion?: string
  remoteInfo?: RemoteVersionInfo
}

function parseSemver(v: string): number[] {
  const clean = v.replace(/^v/i, '').trim()
  const parts = clean.split(/[.-]/).map(p => parseInt(p, 10)).filter(n => !isNaN(n))
  return parts.length ? parts : [0]
}

function compareSemver(v1: string, v2: string): number {
  const a = parseSemver(v1)
  const b = parseSemver(v2)
  const len = Math.max(a.length, b.length)
  for (let i = 0; i < len; i++) {
    const numA = a[i] || 0
    const numB = b[i] || 0
    if (numA > numB) return 1
    if (numA < numB) return -1
  }
  return 0
}

class AppUpdaterService {
  private getPlugin() {
    if (Capacitor.isPluginAvailable('ThogaiNotification')) {
      return (Capacitor.Plugins as any).ThogaiNotification
    }
    return null
  }

  /**
   * Get currently installed app version
   */
  public async getCurrentAppInfo(): Promise<{ versionCode: number; versionName: string }> {
    const plugin = this.getPlugin()
    if (plugin && typeof plugin.getAppInfo === 'function') {
      try {
        const info = await plugin.getAppInfo()
        return {
          versionCode: Number(info?.versionCode || 8),
          versionName: String(info?.versionName || '1.1.6')
        }
      } catch {}
    }
    return { versionCode: 8, versionName: '1.1.6' }
  }

  /**
   * Fetch update candidates from GitHub Releases AND Vercel version.json
   */
  public async checkForUpdate(): Promise<UpdateCheckResult> {
    const current = await this.getCurrentAppInfo()
    const candidates: RemoteVersionInfo[] = []

    // 1. Check GitHub Releases (if repo has published releases or tags)
    try {
      const ghRes = await fetch('https://api.github.com/repos/Rukashi46/THOGAI/releases/latest', {
        headers: {
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'THOGAI-App'
        }
      })
      if (ghRes.ok) {
        const data = await ghRes.json()
        const rawTag = data.tag_name || data.name || ''
        const version = rawTag.replace(/^v/i, '').trim()
        if (version) {
          let apkUrl = `https://github.com/Rukashi46/THOGAI/releases/download/${rawTag}/THOGAI.apk`
          if (Array.isArray(data.assets) && data.assets.length > 0) {
            const apkAsset = data.assets.find((a: any) => a.name && a.name.toLowerCase().endsWith('.apk'))
            if (apkAsset?.browser_download_url) {
              apkUrl = apkAsset.browser_download_url
            }
          }

          const sem = parseSemver(version)
          const approxCode = sem[0] * 1000 + sem[1] * 100 + (sem[2] || 0)

          candidates.push({
            version,
            versionCode: approxCode,
            apkUrl,
            releaseNotes: data.body || data.name || 'Latest update from GitHub Releases',
            publishedAt: data.published_at ? data.published_at.slice(0, 10) : new Date().toISOString().slice(0, 10),
            source: 'github'
          })
        }
      }
    } catch (e) {
      console.warn('GitHub release check error:', e)
    }

    // 2. Check Vercel version.json
    try {
      const res = await fetch(`https://thogai.vercel.app/version.json?_t=${Date.now()}`, {
        cache: 'no-cache'
      })
      if (res.ok) {
        const remote = (await res.json()) as RemoteVersionInfo
        if (remote && remote.version) {
          candidates.push({
            ...remote,
            source: 'vercel'
          })
        }
      }
    } catch (e) {
      console.warn('Vercel version.json check error:', e)
    }

    if (candidates.length === 0) {
      return {
        hasUpdate: false,
        currentVersion: current.versionName,
        currentVersionCode: current.versionCode,
        latestVersion: current.versionName
      }
    }

    // Pick highest version among candidates
    candidates.sort((a, b) => {
      const semComp = compareSemver(b.version, a.version)
      if (semComp !== 0) return semComp
      return Number(b.versionCode || 0) - Number(a.versionCode || 0)
    })

    const best = candidates[0]
    const isSemverNewer = compareSemver(best.version, current.versionName) > 0
    const isCodeNewer = Number(best.versionCode) > Number(current.versionCode)
    const hasUpdate = isSemverNewer || isCodeNewer

    return {
      hasUpdate,
      currentVersion: current.versionName,
      currentVersionCode: current.versionCode,
      latestVersion: best.version,
      remoteInfo: hasUpdate ? best : undefined
    }
  }

  /**
   * Check if app has permission to install unknown packages
   */
  public async canRequestInstalls(): Promise<boolean> {
    const plugin = this.getPlugin()
    if (plugin && typeof plugin.canRequestPackageInstalls === 'function') {
      try {
        const res = await plugin.canRequestPackageInstalls()
        return !!res?.canInstall
      } catch {}
    }
    return true
  }

  /**
   * Open Android system settings to grant Install Unknown Apps permission
   */
  public async openInstallSettings(): Promise<void> {
    const plugin = this.getPlugin()
    if (plugin && typeof plugin.openInstallPermissionSettings === 'function') {
      try {
        await plugin.openInstallPermissionSettings()
      } catch (e) {
        console.warn('Could not open install settings:', e)
      }
    }
  }

  /**
   * Download APK in background and trigger native Android installer
   */
  public async downloadAndInstall(apkUrl: string): Promise<boolean> {
    const plugin = this.getPlugin()
    if (plugin && typeof plugin.downloadAndInstallApk === 'function') {
      try {
        const res = await plugin.downloadAndInstallApk({ apkUrl })
        return !!res?.success
      } catch (e) {
        console.error('In-app APK installation failed:', e)
        throw e
      }
    } else {
      // Fallback for browser testing
      window.open(apkUrl, '_blank')
      return true
    }
  }
}

export const updaterService = new AppUpdaterService()
