
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
    root: 'frontend',
    base: '/menu-react/',
    plugins: [react()],
    build: {
        outDir: '../src/public/menu-react',
        emptyOutDir: true,
    },
});
