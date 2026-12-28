import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Dopo la build scrive in sw.js l'elenco dei file da salvare per l'uso offline.
// La versione dipende dal contenuto: cambia da sola a ogni pubblicazione che modifica qualcosa.
function precacheServiceWorker() {
  let dist
  return {
    name: 'precache-service-worker',
    apply: 'build',
    configResolved(config) {
      dist = join(config.root, config.build.outDir)
    },
    closeBundle() {
      const file = readdirSync(dist, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile())
        .map((f) => join(f.parentPath, f.name).slice(dist.length).replaceAll('\\', '/'))
        .filter((f) => f !== '/sw.js' && !f.startsWith('/vendor/'))
        .sort()
      const versione = createHash('sha256')
      for (const f of file) versione.update(f).update(readFileSync(join(dist, f)))

      const sw = join(dist, 'sw.js')
      writeFileSync(
        sw,
        readFileSync(sw, 'utf8')
          .replace("'__VERSIONE__'", JSON.stringify(versione.digest('hex').slice(0, 12)))
          .replace("['/index.html'] /* __PRECACHE__ */", JSON.stringify(file)),
      )
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), precacheServiceWorker()],
})
