import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'canonical-localhost',
      configureServer(server) {
        server.middlewares.use((request, response, next) => {
          const hostname = request.headers.host?.split(':')[0]
          if (hostname !== '127.0.0.1') {
            next()
            return
          }

          const address = server.httpServer?.address()
          const port =
            address && typeof address === 'object'
              ? address.port
              : server.config.server.port
          response.writeHead(308, {
            Location: `http://localhost:${port}${request.url || '/'}`,
          })
          response.end()
        })
      },
    },
  ],
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8001'
    }
  }
})
