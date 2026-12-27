// Le point de départ : `node dist/main.js` lance ce fichier, qui ouvre le serveur.
import { AppConfig } from './config.js'
import { createApp } from './create-app.js'

const app = await createApp()
await app.listen(app.get(AppConfig).port)
