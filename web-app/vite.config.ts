import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const GENERATED_DIR = path.join(REPO_ROOT, '.web-build', 'generated');
const CORE_PATH = path.join(GENERATED_DIR, 'math_viz_core.js');
const BUILD_INFO_PATH = path.join(GENERATED_DIR, 'build-info.json');
const FINAL_HTML_PATH = path.join(REPO_ROOT, 'index.html');

function sha256Hex(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function katexWoff2OnlyPlugin(): Plugin {
  return {
    name: 'katex-woff2-only',
    enforce: 'pre',
    transform(code, id) {
      const normalized = id.replace(/\\/g, '/');
      if (!normalized.endsWith('/katex/dist/katex.min.css')) return null;
      // Strip .woff and .ttf fallback urls so only compact woff2 fonts get inlined.
      const stripped = code.replace(
        /src:url\([^)]+\.woff2\)\s*format\("woff2"\)[^;}]*/g,
        (match) => {
          const woff2 = match.match(/url\([^)]+\.woff2\)\s*format\("woff2"\)/);
          return woff2 ? `src:${woff2[0]}` : match;
        }
      );
      return { code: stripped, map: null };
    }
  };
}

function mathVizCoreInlinePlugin(): Plugin {
  let buildInfo: {
    sourceHash: string;
    artifactSha256: string;
    toolchain: string;
    format: string;
    product: string;
  } | null = null;
  let coreText = '';

  const loadCore = () => {
    if (!fs.existsSync(BUILD_INFO_PATH) || !fs.existsSync(CORE_PATH)) {
      throw new Error('Missing .web-build/generated/math_viz_core.js or build-info.json. Run wasm/build_wasm.ps1 first.');
    }
    const parsed = JSON.parse(fs.readFileSync(BUILD_INFO_PATH, 'utf8'));
    if (parsed.product !== 'math_viz' || !/^[0-9a-f]{64}$/.test(parsed.sourceHash)) {
      throw new Error('Invalid WASM build-info.json metadata.');
    }
    const coreBuf = fs.readFileSync(CORE_PATH);
    const actualSha = sha256Hex(coreBuf);
    if (actualSha !== parsed.artifactSha256) {
      throw new Error(`WASM core SHA-256 mismatch: expected ${parsed.artifactSha256}, got ${actualSha}`);
    }
    const text = coreBuf.toString('utf8');
    if (!text.includes('createNativeCore')) {
      throw new Error('Generated core is missing createNativeCore.');
    }
    if (/<\/script/i.test(text)) {
      throw new Error('Generated core contains unsafe </script sequence.');
    }
    buildInfo = parsed;
    coreText = text;
  };

  return {
    name: 'math-viz-core-inline',
    apply: 'build',
    buildStart() {
      loadCore();
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        if (!buildInfo || !coreText) loadCore();
        let output = html.replace('__SOURCE_HASH__', buildInfo!.sourceHash);
        // Remove Vite's crossorigin attribute so file:// never flags it.
        output = output.replace(/\scrossorigin(?:="[^"]*")?/g, '');
        // Use a function replacement so `$` characters inside Emscripten JS are never interpreted.
        output = output.replace('<!--__MATH_VIZ_CORE__-->', () => `<script>\n${coreText}\n</script>`);
        return output;
      }
    },
    closeBundle() {
      const distHtml = path.join(__dirname, 'dist', 'index.html');
      if (!fs.existsSync(distHtml) || !buildInfo) return;
      const htmlBuf = fs.readFileSync(distHtml);
      const htmlStr = htmlBuf.toString('utf8');
      if (/<script[^>]+src=["'][^"']+["']/i.test(htmlStr)) {
        throw new Error('Single-file invariant violated: external <script src> found.');
      }
      if (/<link[^>]+href=["']https?:/i.test(htmlStr)) {
        throw new Error('Single-file invariant violated: external http(s) <link> found.');
      }
      // Atomic replace to root e:\math\index.html
      const tmp = FINAL_HTML_PATH + '.tmp';
      fs.writeFileSync(tmp, htmlBuf);
      fs.renameSync(tmp, FINAL_HTML_PATH);
      const webInfo = {
        format: 'math_viz-vite-singlefile-v2',
        sourceHash: buildInfo.sourceHash,
        toolchain: buildInfo.toolchain,
        coreSha256: buildInfo.artifactSha256,
        coreBytes: fs.statSync(CORE_PATH).size,
        htmlBytes: htmlBuf.length,
        htmlSha256: sha256Hex(htmlBuf),
        output: 'index.html'
      };
      fs.writeFileSync(
        path.join(GENERATED_DIR, 'web-build-info.json'),
        JSON.stringify(webInfo, null, 2) + '\n',
        'utf8'
      );
      console.log(
        `[math_viz] Built ${FINAL_HTML_PATH} — ${htmlBuf.length.toLocaleString('en-US')} bytes (SHA-256 ${webInfo.htmlSha256.slice(0, 16)}…)`
      );
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [
    katexWoff2OnlyPlugin(),
    react(),
    tailwindcss(),
    viteSingleFile({ useRecommendedBuildConfig: true, removeViteModuleLoader: true }),
    mathVizCoreInlinePlugin()
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    modulePreload: false,
    minify: 'esbuild',
    rollupOptions: {
      output: {
        inlineDynamicImports: true
      }
    }
  }
});
