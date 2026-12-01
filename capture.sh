#!/usr/bin/env bash
# Capture the deployed app in desktop and mobile Chromium views.
# Exit 75 for temporary browser/navigation infrastructure failures, 1 for defects.
set -euo pipefail

: "${CAPTURE_URL:?CAPTURE_URL is required}"
: "${CAPTURE_DIR:?CAPTURE_DIR is required}"

PROJECT_DIR="/home/runner/work/PlayGround/PlayGround"
capture_abs="$(realpath -m "$CAPTURE_DIR")"
case "$capture_abs" in
  "$PROJECT_DIR"|"$PROJECT_DIR"/*)
    echo "CAPTURE_DIR must be outside the source tree: $CAPTURE_DIR" >&2
    exit 1
    ;;
esac

now_ms() { date +%s%3N; }
timed() {
  local label="$1"
  shift
  local started
  started="$(now_ms)"
  local code=0
  "$@" || code=$?
  printf '[timing] %s: %d ms\n' "$label" "$(( $(now_ms) - started ))" >&2
  return "$code"
}

timed "prepare capture directory" mkdir -p "$capture_abs"
export CAPTURE_URL CAPTURE_DIR="$capture_abs"

capture_rc=0
timed "capture browser" node --input-type=module <<'NODE' || capture_rc=$?
import { createRequire } from 'node:module'
import { mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const url = process.env.CAPTURE_URL
const outDir = process.env.CAPTURE_DIR
if (!url || !outDir) {
  console.error('CAPTURE_URL and CAPTURE_DIR are required')
  process.exit(1)
}
mkdirSync(outDir, { recursive: true })

const runtime = join(process.env.HOME, '.local/share/omgithub-playwright')
const require = createRequire(join(runtime, 'package.json'))
const { chromium } = require('playwright')

const now = () => Date.now()
const timing = (label, started) => console.log(`[timing] ${label}: ${now() - started} ms`)
const transient = (message) => Object.assign(new Error(message), { exitCode: 75 })
const defect = (message) => Object.assign(new Error(message), { exitCode: 1 })
const isTransientError = (error) => {
  if (error?.exitCode) return error.exitCode === 75
  if (error?.name === 'TimeoutError') return true
  return /net::ERR_|ENOTFOUND|EAI_AGAIN|ECONN|socket hang up|Target closed|browser has been closed|Navigation timeout/i.test(String(error?.message || error))
}

let exitCode = 0
let browser
try {
  let started = now()
  browser = await chromium.launch({
    headless: true,
    timeout: 30000,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader'],
  })
  timing('browser launch', started)

  for (const view of [
    { name: 'desktop', width: 1440, height: 900, mobile: false },
    { name: 'mobile', width: 390, height: 844, mobile: true },
  ]) {
    const context = await browser.newContext({
      viewport: { width: view.width, height: view.height },
      deviceScaleFactor: 1,
      isMobile: view.mobile,
      hasTouch: view.mobile,
      userAgent: view.mobile
        ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
        : undefined,
    })
    const page = await context.newPage()
    page.setDefaultTimeout(30000)
    const pageErrors = []
    const failedResources = []
    page.on('pageerror', (error) => {
      console.error(`[pageerror:${view.name}] ${error.message}`)
      pageErrors.push(error.message)
    })
    page.on('response', (response) => {
      if (response.status() >= 400) failedResources.push(`${response.status()} ${response.url()}`)
    })

    started = now()
    let response
    try {
      response = await page.goto(url, { waitUntil: 'load', timeout: 45000 })
    } catch (error) {
      throw transient(`Navigation failed for ${url}: ${error.message}`)
    }
    timing(`navigate ${view.name}`, started)
    if (!response) throw transient(`No HTTP response for ${url}`)
    const status = response.status()
    if (status >= 500 || status === 408 || status === 429) throw transient(`HTTP ${status} for ${url}`)
    if (status >= 400) throw defect(`HTTP ${status} for ${url}`)

    started = now()
    await page.waitForFunction(() => document.fonts.status === 'loaded', null, { timeout: 15000, polling: 250 }).catch(() => {})
    const canvasCount = await page.locator('canvas').count()
    if (canvasCount) {
      await page.waitForFunction(() => {
        const canvas = document.querySelector('canvas')
        return canvas && canvas.width >= 100 && canvas.height >= 100
      }, null, { timeout: 15000, polling: 250 })
    }
    await page.waitForFunction(() => {
      const menu = document.querySelector('#menu')
      const hud = document.querySelector('#hud')
      const menuShown = menu && getComputedStyle(menu).display !== 'none' && menu.getBoundingClientRect().height > 100
      const hudShown = hud && getComputedStyle(hud).display !== 'none' && hud.getBoundingClientRect().height > 100 && !hud.classList.contains('hidden')
      return Boolean(menuShown || hudShown || (!menu && !hud && document.body.innerText.trim().length > 20))
    }, null, { timeout: 15000, polling: 250 })
    timing(`rendered ${view.name}`, started)

    started = now()
    const played = await page.evaluate(() => {
      const button = document.querySelector('#playBtn')
      if (!button) return false
      button.click()
      return true
    }).catch(() => false)
    if (played) {
      await page.waitForFunction(() => {
        const hud = document.querySelector('#hud')
        return hud && !hud.classList.contains('hidden')
      }, null, { timeout: 10000, polling: 250 }).catch(() => {})
      await page.waitForTimeout(1500)
    }
    timing(`match start ${view.name}`, started)

    started = now()
    const path = join(outDir, `final-${view.name}.png`)
    try {
      await page.screenshot({ path, animations: 'disabled', timeout: 30000 })
    } catch (error) {
      if (error.name === 'TimeoutError' || !browser.isConnected()) throw transient(`Screenshot failed for ${view.name}: ${error.message}`)
      throw error
    }
    const bytes = statSync(path).size
    timing(`screenshot ${view.name} (${bytes} bytes)`, started)
    if (bytes < 15000) throw defect(`Screenshot ${path} is only ${bytes} bytes; page looks blank`)
    if (pageErrors.length) throw defect(`Page errors on ${view.name}: ${pageErrors.join('; ')}`)
    const sameOriginFailures = failedResources.filter((item) => item.includes(new URL(url).origin))
    if (sameOriginFailures.length) throw defect(`Failed resources on ${view.name}: ${sameOriginFailures.join('; ')}`)

    started = now()
    await context.close()
    timing(`close ${view.name}`, started)
  }
} catch (error) {
  exitCode = error.exitCode || (isTransientError(error) ? 75 : 1)
  console.error(`[capture] ${error.message}`)
} finally {
  if (browser) {
    const started = now()
    try {
      await browser.close()
    } catch (error) {
      console.error(`[capture] browser close failed: ${error.message}`)
      if (!exitCode) exitCode = 75
    }
    timing('browser close', started)
  }
  process.exitCode = exitCode
}
NODE

exit "$capture_rc"
