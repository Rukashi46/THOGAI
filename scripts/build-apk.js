import { execSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const rootDir = path.resolve(__dirname, '..')

const isRelease = process.argv.includes('--release')
const gradleTask = isRelease ? 'assembleRelease' : 'assembleDebug'
const isWindows = process.platform === 'win32'
const gradlewCmd = isWindows ? 'gradlew.bat' : './gradlew'

console.log(`\n========================================`)
console.log(`🚀 Building THOGAI APK (${isRelease ? 'Release' : 'Debug'})...`)
console.log(`========================================\n`)

try {
  const androidDir = path.join(rootDir, 'android')

  // Step 0: Synchronize version.json with build.gradle & package.json
  const gradlePath = path.join(androidDir, 'app', 'build.gradle')
  if (fs.existsSync(gradlePath)) {
    const gradleContent = fs.readFileSync(gradlePath, 'utf8')
    const vcMatch = gradleContent.match(/versionCode\s+(\d+)/)
    const vnMatch = gradleContent.match(/versionName\s+"([^"]+)"/)
    const currentVersionCode = vcMatch ? parseInt(vcMatch[1], 10) : 9
    const currentVersionName = vnMatch ? vnMatch[1] : '1.1.7'

    const versionJsonPath = path.join(rootDir, 'public', 'version.json')
    let releaseNotes = 'Enhanced update detection with dual GitHub Releases and Vercel checking, seamless APK redirects, AI receipt scanner, and predictive cash flow.'
    if (fs.existsSync(versionJsonPath)) {
      try {
        const existing = JSON.parse(fs.readFileSync(versionJsonPath, 'utf8'))
        if (existing.releaseNotes) releaseNotes = existing.releaseNotes
      } catch {}
    }

    const versionData = {
      version: currentVersionName,
      versionCode: currentVersionCode,
      apkUrl: 'https://thogai.vercel.app/THOGAI.apk',
      releaseNotes,
      publishedAt: new Date().toISOString().slice(0, 10)
    }
    fs.writeFileSync(versionJsonPath, JSON.stringify(versionData, null, 2))
    console.log(`📝 Synchronized public/version.json to v${currentVersionName} (code ${currentVersionCode})`)
  }

  // Step 1: Web build
  console.log('\n📦 Step 1/3: Compiling web assets with Vite...')
  execSync('npm run build', { cwd: rootDir, stdio: 'inherit' })

  // Ensure dist has the newest version.json
  const distVersionPath = path.join(rootDir, 'dist', 'version.json')
  const pubVersionPath = path.join(rootDir, 'public', 'version.json')
  if (fs.existsSync(pubVersionPath) && fs.existsSync(path.join(rootDir, 'dist'))) {
    fs.copyFileSync(pubVersionPath, distVersionPath)
  }

  // Step 2: Capacitor sync
  console.log('\n📲 Step 2/3: Syncing web assets to Android platform...')
  execSync('npx cap sync android', { cwd: rootDir, stdio: 'inherit' })

  // Step 3: Gradle APK compilation
  console.log(`\n⚙️ Step 3/3: Compiling Android APK with Gradle (${gradleTask})...`)
  execSync(`${gradlewCmd} ${gradleTask}`, { cwd: androidDir, stdio: 'inherit' })

  // Step 4: Copy APK to root dist-apk folder
  const apkSourceSubdir = isRelease ? 'release' : 'debug'
  const apkSourceName = isRelease ? 'app-release-unsigned.apk' : 'app-debug.apk'
  const sourceApkPath = path.join(androidDir, 'app', 'build', 'outputs', 'apk', apkSourceSubdir, apkSourceName)

  const outputDir = path.join(rootDir, 'dist-apk')
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true })
  }

  const outputApkName = isRelease ? 'THOGAI-release.apk' : 'THOGAI.apk'
  const targetApkPath = path.join(outputDir, outputApkName)

  if (fs.existsSync(sourceApkPath)) {
    fs.copyFileSync(sourceApkPath, targetApkPath)

    // Also mirror to public folder so the APK is always available for web download at /THOGAI.apk
    const publicApkPath = path.join(rootDir, 'public', 'THOGAI.apk')
    try {
      fs.copyFileSync(sourceApkPath, publicApkPath)
      console.log(`   🌐 Mirrored to web download: ${publicApkPath}`)
    } catch (e) {
      console.warn('   ⚠️ Could not copy to public folder:', e.message)
    }

    const stats = fs.statSync(targetApkPath)
    const sizeMb = (stats.size / (1024 * 1024)).toFixed(2)

    console.log(`\n========================================`)
    console.log(`✅ SUCCESS! Android APK built successfully:`)
    console.log(`   📍 Location: ${targetApkPath}`)
    console.log(`   ⚖️ Size:     ${sizeMb} MB (${stats.size.toLocaleString()} bytes)`)
    console.log(`========================================\n`)
  } else {
    console.warn(`⚠️ Warning: Expected APK at ${sourceApkPath} was not found. Check Gradle outputs.`)
  }
} catch (err) {
  console.error('\n❌ APK Build failed:', err.message)
  process.exit(1)
}
