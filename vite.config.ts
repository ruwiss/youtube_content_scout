import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { crx } from '@crxjs/vite-plugin'
import manifest from './manifest.config.ts'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * CRXJS lists the on-demand content script as web-accessible for every
 * http(s) site. chrome.scripting.executeScript reads it straight from the
 * package and does not need that, so drop the entry (keeps the extension
 * undetectable from web pages).
 */
function stripContentScriptWar(): Plugin {
  let outDir = 'dist'
  return {
    name: 'strip-content-script-war',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    writeBundle() {
      const file = resolve(outDir, 'manifest.json')
      const json = JSON.parse(readFileSync(file, 'utf8'))
      const war = (json.web_accessible_resources ?? []).filter(
        (e: { resources?: string[] }) =>
          !(e.resources ?? []).every((r) => r.startsWith('src/content/')),
      )
      if (war.length) json.web_accessible_resources = war
      else delete json.web_accessible_resources
      writeFileSync(file, JSON.stringify(json, null, 2))
    },
  }
}

export default defineConfig({
  plugins: [react(), crx({ manifest }), stripContentScriptWar()],
  build: {
    rollupOptions: {
      input: {
        dashboard: 'src/dashboard/dashboard.html',
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    hmr: { port: 5173 },
  },
})
