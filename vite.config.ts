import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// base 路径必须与 GitHub 仓库名对应（PRD 17.2 + 补充决议 R16）
export default defineConfig({
  base: '/StarReward/',

  build: {
    // 兼容旧版 iOS Safari：Vite 7 默认目标是 baseline-widely-available（≈Safari 16+），
    // 旧设备会因无法解析新语法而白屏；降到 es2019 后由 esbuild 转译全部依赖
    target: 'es2019',
  },

  plugins: [
    react(),
    tailwindcss(),

    // PWA（PRD 16.2 / 17.2）：
    // - Service Worker 仅缓存静态资源，不触碰 IndexedDB —— 更新不清空业务数据（PRD 16.5）。
    // - autoUpdate：新版本后台安装，下次打开生效；安装失败时继续使用旧版本。
    VitePWA({
      registerType: 'autoUpdate',

      workbox: {
        cleanupOutdatedCaches: true,
        // 不预缓存 index.html：导航请求走网络优先（NetworkFirst），
        // 保证已安装 PWA 每次打开都拿到最新入口页并加载新哈希资源，
        // 避免旧 Service Worker 一直供应旧版本代码（2026-11-28 修复）。
        globPatterns: ['**/*.{js,css,png,svg,ico,woff2,json}'],
      },

      manifest: {
        name: '星愿',
        short_name: '星愿',
        description: '记录成长，收集星星，实现愿望',
        theme_color: '#FFF9F0',
        background_color: '#FFF9F0',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
})
