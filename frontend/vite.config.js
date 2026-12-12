import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Em desenvolvimento (npm run dev), /api vai para o backend na 3001
  server: {
    proxy: { '/api': 'http://localhost:3001' },
  },
});
