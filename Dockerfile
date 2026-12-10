# --------------------------------------------------------------
# Etapa 1 – build da aplicação (Vite)
FROM node:20-alpine AS builder

# Diretório de trabalho
WORKDIR /app

# Copia apenas os arquivos de dependência para aproveitar o cache
COPY package*.json ./
RUN npm ci --silent

# Copia todo o código fonte
COPY . .

# Build de produção
RUN npm run build
# --------------------------------------------------------------

# Etapa 2 – servir os arquivos estáticos com Nginx (imagem mínima)
FROM nginx:alpine

# Copia o build gerado na etapa anterior
COPY --from=builder /app/dist /usr/share/nginx/html

# Nginx config: no-cache for index.html, immutable for hashed assets
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Exponha a porta padrão do Nginx
EXPOSE 80

# Inicia o Nginx em modo foreground
CMD ["nginx", "-g", "daemon off;"]
