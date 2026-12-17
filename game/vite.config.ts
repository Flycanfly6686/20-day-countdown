import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** 像素字型最大（約 400KB）：一打開網頁就開始平行下載，不用等樣式表載完才去抓 */
function preloadFont(): Plugin {
  return {
    name: 'preload-font',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const fonts = Object.keys(ctx.bundle ?? {}).filter((f) => f.endsWith('.woff2'));
        return fonts.map((f) => ({
          tag: 'link',
          attrs: { rel: 'preload', href: `./${f}`, as: 'font', type: 'font/woff2', crossorigin: '' },
          injectTo: 'head' as const,
        }));
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), preloadFont()],
  base: './',
});
