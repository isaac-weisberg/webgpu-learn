import { defineConfig } from 'vite'

export default defineConfig({
  devtools: {
    apply: 'serve',
  },
  assetsInclude: ['**/*.wgsl'],
})
