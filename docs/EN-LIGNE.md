# Mettre l'API en ligne

À faire une fois, dans cet ordre. Les mots de passe se collent dans Supabase et Render, jamais dans le dépôt ni dans une discussion.

## 1. Les vues, dans la base de KStage

`db/02-api.sql` devient, sans y changer un mot, la prochaine migration du dépôt KStage. Elle ne crée que des choses nouvelles : un schéma `api`, six vues, un utilisateur. Aucune table n'est modifiée.

Juste avant, vérifier que rien ne sera oublié : cette requête liste les sources d'où viennent les dates, et chacune doit être dans `api.sources`, ou refusée exprès.

```sql
select s.type, e.type, count(*)
from events as e left join sources as s on s.id = e.source_id
where e.type in ('release', 'concert') and not e.hidden
group by 1, 2;
```

Pour revenir en arrière :

```sql
drop schema api cascade;
drop role kstage_api;
```

## 2. Le mot de passe de l'utilisateur, dans Supabase

1. Créer un mot de passe de 32 caractères, lettres et chiffres seulement : un `@` ou un `/` casserait l'adresse de l'étape 3.
2. Dans **SQL Editor**, exécuter `alter role kstage_api password '…';`, puis supprimer cette requête de l'historique.
3. Dans **Connect**, choisir **Session pooler** et noter l'hôte, par exemple `aws-0-eu-west-3.pooler.supabase.com`.

« Session pooler », parce que Render ne sait pas joindre la base directement : elle n'a qu'une adresse IPv6.

## 3. Le serveur, chez Render

1. **New**, puis **Blueprint**, et choisir le dépôt `kstage-api`. Render lit `render.yaml`.
2. Vérifier que l'offre affichée est **Free**. Ne pas ajouter de carte bancaire.
3. Render demande `DATABASE_URL` :

```
postgres://kstage_api.RÉFÉRENCE_DU_PROJET:MOT_DE_PASSE@HÔTE_DU_POOLER:5432/postgres
```

Ne rien ajouter après `postgres`, surtout pas `sslmode` : le chiffrement est déjà réglé, avec le certificat de Supabase.

## 4. La documentation, chez GitHub

1. **Settings**, **Pages**, source **GitHub Actions**.
2. **Settings**, **Secrets and variables**, **Actions**, onglet **Variables** : créer `ONLINE` avec la valeur `true`. Elle allume la publication de la page et le contrôle quotidien.
3. Si l'adresse donnée par Render n'est pas `https://kstage-api.onrender.com`, la corriger dans `site/config.js`.

## 5. Vérifier

- La documentation s'ouvre sur un téléphone, et la phrase du haut donne une réponse.
- `curl -H 'CF-Connecting-IP: 1.2.3.4'` répété 70 fois finit en 429 : on ne peut pas tricher sur son adresse.
- Dans Supabase, `kstage_api` n'a jamais plus de trois connexions.
- Toutes les réponses sont comparées à ce que le site affiche.

## Et après

- **Après 60 jours sans rien changer dans le dépôt** : GitHub coupe le contrôle quotidien, après un e-mail. Le rallumer : onglet **Actions**, puis **CI**, puis **Enable workflow**.
- **Changer de nom de domaine** : une ligne dans `site/config.js`, et `DOCS_URL` chez Render si la page déménage aussi.
- **Changer une vue** : modifier `db/02-api.sql`, puis porter le changement dans une migration KStage. Tant que les deux diffèrent, le contrôle `kstage` est rouge.
- **Retirer une colonne dans KStage** : PostgreSQL refuse tant qu'une vue de l'API la lit. Changer la vue d'abord.
- **Tout arrêter** : suspendre le service chez Render. Le site ne dépend pas de l'API.
