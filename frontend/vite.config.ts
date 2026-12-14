import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

const tfliteBundle = fileURLToPath(new URL('./node_modules/@tensorflow/tfjs-tflite/dist/tf-tflite.es2017.js', import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@tensorflow/tfjs-tflite': tfliteBundle,
    },
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
  build: { outDir: 'dist' },
});
