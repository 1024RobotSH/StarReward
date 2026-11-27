import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// base 路径必须与 GitHub 仓库名对应（PRD 17.2 + 补充决议 R16）
export default defineConfig({
  base: '/StarReward/',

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
      },

      manifest: {
        name: '星愿',
        short_name: '星愿',
        description: '记录成长，收集星星，实现愿望',
        theme_color: '#FFF7E8',
        background_color: '#FFF7E8',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
    }),
  ],
})
