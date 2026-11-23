import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const authTarget = env.API_URL || 'http://localhost:8000';
  const academyTarget = env.ACADEMY_API_URL || 'http://localhost:8001';
  const geminiTarget = env.GEMINI_API_URL || 'http://localhost:8002';

  const strip = (prefix) => (path) => path.replace(new RegExp(`^${prefix}`), '');

  const sharedConfig = {
    port: 3000,
    allowedHosts: true,
    proxy: {
      '/api': { target: authTarget, changeOrigin: true, rewrite: strip('/api') },
      '/academy-api': { target: academyTarget, changeOrigin: true, rewrite: strip('/academy-api') },
      '/gemini-api': { target: geminiTarget, changeOrigin: true, rewrite: strip('/gemini-api') },
    },
  };

  return {
    plugins: [react()],
    server: sharedConfig,
    preview: sharedConfig,
  };
});
