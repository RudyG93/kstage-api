// Le point de départ : `node dist/main.js` lance ce fichier, qui ouvre le serveur.
//
// Pourquoi « ./config.js » alors que le fichier s'appelle `config.ts` ? Node.js ne lit que la
// version compilée, en JavaScript. Next.js cache ce détail ; ici, on écrit le vrai nom.
import { AppConfig } from './config.js'
import { createApp } from './create-app.js'

const app = await createApp()

// L'hébergeur garde ses connexions ouvertes pour les réutiliser. Si Node.js les ferme avant
// lui (cinq secondes, d'origine), une demande tombe parfois dans le vide : erreur 502.
const server = app.getHttpServer()
server.keepAliveTimeout = 120_000
server.headersTimeout = 125_000

await app.listen(app.get(AppConfig).port)
