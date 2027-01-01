import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const at = (path: string) => new URL(path, import.meta.url)
const physics = readFileSync(at('./node_modules/@dimforge/rapier3d-compat/dist/rapier_wasm3d_bg.wasm'))

/** What the loading screen waits for, see src/boot/files.ts. */
const sizes: Record<string, { bytes: number; transfer: number }> = {
  'physics.wasm': { bytes: physics.length, transfer: gzipSync(physics).length },
}
for (const name of readdirSync(at('./src/assets/'))) {
  if (!/\.(glb|webp|hdr)$/.test(name)) continue
  const file = readFileSync(at(`./src/assets/${name}`))
  // Pictures are compressed already. The rest the server compresses, see public/_headers.
  sizes[name] = { bytes: file.length, transfer: name.endsWith('.webp') ? file.length : gzipSync(file).length }
}

/**
 * The physics package carries its engine as text inside the script, a third bigger and impossible
 * to follow while it downloads. Builds take that text out and use the same engine as a file.
 */
const physicsAsFile: Plugin = {
  name: 'physics-as-file',
  apply: 'build',
  transform(code, id) {
    if (!id.endsWith('rapier3d-compat/dist/rapier.mjs')) return
    const inline = /\w+\.toByteArray\("([A-Za-z0-9+/=]{100000,})"\)\.buffer/
    const text = code.match(inline)?.[1]
    if (!text || !Buffer.from(text, 'base64').equals(physics)) this.error('The physics package changed: its engine is not where it was')
    const holder = JSON.stringify(fileURLToPath(at('./src/boot/physics-file.ts')))
    return { code: `import { physicsFile } from ${holder};\n${code.replace(inline, 'physicsFile.bytes')}`, map: null }
  },
}

const toServer = { target: 'http://localhost:8787', changeOrigin: false }

export default defineConfig({
  plugins: [react(), physicsAsFile],
  define: { __FILE_SIZES__: JSON.stringify(sizes) },
  // Listen on the local network so a phone on the same Wi-Fi can open the game.
  // `npm run server` answers the addresses under /api, see daily/README.md.
  server: { host: true, proxy: { '/api': toServer, '/admin/api': toServer } },
  preview: { host: true },
  // The admin panel is a page of its own: players never download any of it.
  build: { chunkSizeWarningLimit: 1500, rolldownOptions: { input: ['index.html', 'admin/index.html'] } },
})
