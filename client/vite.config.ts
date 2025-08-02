import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    target: ['chrome91', 'firefox90', 'safari15', 'edge91'], // BigInt support: Chrome 67+, Firefox 68+, Safari 14+
  },
  esbuild: {
    target: 'es2020', // BigInt support
  },
  optimizeDeps: {
    esbuildOptions: {
      target: 'es2020',
    },
  },
})