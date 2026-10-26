import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Все запросы к /api проксируются на бэкенд. Для браузера это один и тот же origin,
// поэтому httpOnly-cookie (access_token / refresh_token) работают без настройки CORS.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const target = env.API_URL || 'http://localhost:8000';

  return {
    plugins: [react()],
    server: {
      port: 3000,
      proxy: {
        '/api': {
          target,
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
  };
});
