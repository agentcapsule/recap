import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig(({ command }) => {
  const enableStudio =
    process.env.VITE_STUDIO === '1' ||
    (command === 'serve' && process.env.VITE_STUDIO !== '0')

  return {
    base: './',
    define: {
      __ENABLE_STUDIO__: JSON.stringify(enableStudio),
    },
    plugins: [viteSingleFile()],
    build: { target: 'es2020', assetsInlineLimit: 10000000, chunkSizeWarningLimit: 2500 },
    server: { fs: { deny: ['**/local/**', '**/.git/**', '**/.env*'] } },
  }
})
