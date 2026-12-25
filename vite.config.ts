import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: { target: 'es2020', assetsInlineLimit: 10000000, chunkSizeWarningLimit: 1100 },
  server: { fs: { deny: ['**/local/**', '**/.git/**', '**/.env*'] } },
})
