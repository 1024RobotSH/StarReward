import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// base 路径必须与 GitHub 仓库名对应（PRD 17.2 + 补充决议 R16）
export default defineConfig({
  base: '/StarReward/',
  plugins: [react(), tailwindcss()],
})
