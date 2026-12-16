import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from "@tailwindcss/vite"
import http from "node:http";
import path from "path";

function sameOriginPreviewPlugin() {
  return {
    name: "same-origin-preview-proxy",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url || "/";
        if (
          url.startsWith("/@") ||
          url.startsWith("/src/") ||
          url.startsWith("/node_modules/") ||
          url.startsWith("/assets/") ||
          url.startsWith("/api/") ||
          url.startsWith("/runtime/")
        ) {
          return next();
        }

        let runtimeId = null;
        let targetPath = url;

        const previewMatch = /^\/preview\/([^/?#]+)(.*)$/.exec(url);
        if (previewMatch) {
          runtimeId = decodeURIComponent(previewMatch[1]);
          const rest = previewMatch[2] || "/";
          targetPath = rest.startsWith("?") ? `/${rest}` : rest || "/";
        } else {
          const referer = req.headers.referer || "";
          const refMatch = /\/preview\/([^/?#]+)/.exec(referer);
          if (refMatch) {
            runtimeId = decodeURIComponent(refMatch[1]);
          }
        }

        if (!runtimeId) {
          return next();
        }

        const headers = { ...req.headers };
        headers.host = `${runtimeId}.preview.localhost`;

        const proxyReq = http.request(
          {
            hostname: "localhost",
            port: 80,
            path: targetPath,
            method: req.method,
            headers,
          },
          (proxyRes) => {
            res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
            proxyRes.pipe(res);
          },
        );

        proxyReq.on("error", (err) => {
          if (!res.headersSent) {
            res.writeHead(502, { "Content-Type": "text/plain" });
            res.end(`Preview proxy error: ${err.message}`);
          }
        });

        req.pipe(proxyReq);
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), sameOriginPreviewPlugin()],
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
