# L'image se fabrique en deux temps. Le premier a tous les outils et compile le code ; le
# second ne reçoit que le résultat. TypeScript et les tests n'ont rien à faire en ligne.

FROM node:26-alpine AS build
WORKDIR /app
# Les dépendances d'abord, le code ensuite : tant que package.json ne change pas, Docker
# réutilise l'étape la plus longue.
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM node:26-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY certs ./certs
# Pas d'administrateur : une faille dans l'API ne donnerait pas les clés du conteneur.
USER node
EXPOSE 3000
CMD ["node", "--enable-source-maps", "dist/main.js"]
