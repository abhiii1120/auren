import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from "@tailwindcss/vite"
import path from "path";
// https://vite.dev/config/
export default defineConfig({
  plugins: [react(),tailwindcss()],
   server: {
    proxy: {
      "/api": {
        target: "http://localhost",
        changeOrigin: true,
        secure: true,
      },
      "/runtime":{
         target: 'http://localhost',
        changeOrigin: false,
        rewrite: (path) => path.replace(/^\/runtime\/[^/]+/, '') || '/',
        configure(proxy) {
          proxy.on('proxyReq',(proxyRequest,request) => {
            const runtimeId = request.headers['x-runtime-id']

            if(typeof runtimeId === 'string' && runtimeId){
              proxyRequest.setHeader('host',`${runtimeId}.file-system.localhost`)
              proxyRequest.removeHeader('x-runtime-id')
            }
          })
        }
      }
    },
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "react-vendor",
              test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/,
              priority: 20,
            },
            {
              name: "state-network",
              test: /node_modules[\\/](@reduxjs|react-redux|redux|immer|axios)[\\/]/,
              priority: 15,
            },
            {
              name: "motion-vendor",
              test: /node_modules[\\/](motion|framer-motion)[\\/]/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
  resolve:{
    alias:{
      "@": path.resolve(import.meta.dirname, "./src"),
    }
  }
})
