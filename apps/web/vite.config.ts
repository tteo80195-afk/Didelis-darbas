import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { compileCatalog, formatDiagnostic } from '@hc/catalog';

const catalogRoot = fileURLToPath(new URL('../../packages/catalog', import.meta.url));
const catalogVersion = (JSON.parse(readFileSync(`${catalogRoot}/package.json`, 'utf8')) as { version: string }).version;

/** Compiles the YAML catalog at dev/build time into `virtual:catalog` (reloads when a YAML file changes). */
function catalogPlugin(): Plugin {
  const id = 'virtual:catalog';
  const resolved = '\0' + id;
  return {
    name: 'hc-catalog',
    resolveId: (s) => (s === id ? resolved : undefined),
    load(s) {
      if (s !== resolved) return;
      const { catalog, diagnostics } = compileCatalog(catalogRoot, { version: catalogVersion });
      for (const d of diagnostics) this.warn(formatDiagnostic(d));
      return `export default ${JSON.stringify(catalog)};`;
    },
    configureServer(server) {
      server.watcher.add(catalogRoot);
      server.watcher.on('change', (file) => {
        if (!file.startsWith(catalogRoot) || !/\.ya?ml$/.test(file)) return;
        const mod = server.moduleGraph.getModuleById(resolved);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), catalogPlugin()],
  resolve: { alias: { '@hc/catalog/browser': fileURLToPath(new URL('../../packages/catalog/src/browser.ts', import.meta.url)) } },
  build: { chunkSizeWarningLimit: 2000 },
});
