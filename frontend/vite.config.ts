import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';
import type { PluginOption } from 'vite';
import vue from '@vitejs/plugin-vue';
import Icons from 'unplugin-icons/vite';
import license, { type Dependency } from 'rollup-plugin-license';

function formatThirdPartyNotice(dependencies: readonly Dependency[]): string {
  return dependencies
    .map((dep) =>
      [
        `${dep.name}@${dep.version}`,
        `License: ${dep.license ?? 'unknown'}`,
        '',
        dep.licenseText ?? '',
        dep.noticeText ?? ''
      ]
        .join('\n')
        .trim()
    )
    .join('\n\n' + '-'.repeat(72) + '\n\n') + '\n';
}

function thirdPartyNotice(): PluginOption[] {
  let dependencies: readonly Dependency[] = [];
  return [
    license({ thirdParty: (found) => { dependencies = found; } }),
    {
      name: 'plainshelf:third-party-notice',
      apply: 'build',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'licenses/third-party.txt',
          source: formatThirdPartyNotice(dependencies)
        });
      }
    }
  ];
}

const pdfjsWasmDir = new URL('./node_modules/pdfjs-dist/wasm/', import.meta.url);
const pdfjsVersion: string = JSON.parse(
  readFileSync(new URL('./node_modules/pdfjs-dist/package.json', import.meta.url), 'utf8')
).version;
const pdfjsDecoderFiles = [
  'openjpeg_nowasm_fallback.js',
  'jbig2_nowasm_fallback.js',
  'LICENSE_OPENJPEG',
  'LICENSE_PDFJS_OPENJPEG',
  'LICENSE_JBIG2',
  'LICENSE_PDFJS_JBIG2'
];

function pdfjsImageDecoders(): PluginOption {
  const dir = `pdfjs-${pdfjsVersion}`;
  const read = (name: string) => readFileSync(new URL(name, pdfjsWasmDir));
  return {
    name: 'plainshelf:pdfjs-image-decoders',
    configureServer(server) {
      server.middlewares.use(`/${dir}/`, (req, res, next) => {
        const name = req.url?.slice(1).split('?')[0] ?? '';
        if (!pdfjsDecoderFiles.includes(name)) return next();
        res.setHeader('Content-Type', name.endsWith('.js') ? 'text/javascript' : 'text/plain');
        res.end(read(name));
      });
    },
    generateBundle() {
      for (const name of pdfjsDecoderFiles) {
        this.emitFile({ type: 'asset', fileName: `${dir}/${name}`, source: read(name) });
      }
    }
  };
}

export default defineConfig({
  plugins: [
    vue(),
    Icons({ compiler: 'vue3', scale: 1 }),
    thirdPartyNotice(),
    pdfjsImageDecoders()
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '#testing': fileURLToPath(new URL('./testing', import.meta.url))
    }
  },
  // PSW-76: `default` keeps Vitest's own output; the second reporter appends the
  // ten slowest cases so a slowdown is readable at the tail of the CI log.
  test: {
    // Unmounts whatever testing/mount.ts mounted, so no test file owns its own
    // teardown any more.
    setupFiles: ['./testing/setup.ts'],
    css: { include: [/\/src\/styles\.css(\?raw)?$/] },
    reporters: ['default', './scripts/slowest-tests-reporter.mjs']
  },
  server: {
    port: 5173,
    host: '0.0.0.0',
    proxy: {
      '/api': 'http://localhost:20000'
    }
  }
});
