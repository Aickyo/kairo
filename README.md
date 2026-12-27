<div align="center">

<img src="icons/icon-192.png" width="88" alt="">

# Kairo

**Ta journée, une case à la fois.**

Routines, tâches, agenda, courses et santé dans une seule application, à installer sur ton téléphone.<br>
Sans compte et sans publicité : tes données restent sur ton appareil.

**[Ouvrir Kairo](https://aickyo.github.io/kairo/)**

<a href="https://aickyo.github.io/kairo/presentation/kairo.mp4"><img src="presentation/apercu.webp" width="720" alt="Aperçu animé de Kairo : les routines, l'eau, le calendrier et les courses"></a>

[▶ Voir la vidéo avec le son](https://aickyo.github.io/kairo/presentation/kairo.mp4) · 28 secondes

</div>

## En images

| Accueil | Calendrier | Tâches |
| :---: | :---: | :---: |
| <img src="presentation/accueil.webp" width="240" alt="Accueil : le programme du jour, deux comptes à rebours et les tâches"> | <img src="presentation/calendrier.webp" width="240" alt="Calendrier du mois, avec quatre agendas en couleur"> | <img src="presentation/taches.webp" width="240" alt="Tâches : à faire aujourd'hui, urgentes, et les listes"> |
| **Courses** | **Santé** | **Recherche** |
| <img src="presentation/courses.webp" width="240" alt="Mode courses : les articles rangés par rayon"> | <img src="presentation/sante.webp" width="240" alt="Santé : un personnage en 3D entouré des pas, du poids, de l'eau et du sommeil"> | <img src="presentation/recherche.webp" width="240" alt="Recherche dans les rendez-vous et les listes"> |

Les noms, rendez-vous et mesures de ces images sont inventés.

## Ce que fait Kairo

- **Accueil** : le programme du jour, la prochaine étape à cocher, l'eau, la météo et les prochains RER B.
- **Comptes à rebours** : les jours avant un départ ou un concert. Les anniversaires viennent tout seuls de l'agenda.
- **Calendrier** : tes agendas Proton réunis, en lecture seule.
- **Tâches** : domaines, projets, étapes, répétitions et dates écrites en français (« samedi 10h »).
- **Courses** : une liste en grand, rangée par rayon, à cocher d'une main.
- **Santé** : pas, distance, poids, eau et sommeil.
- **Trajets** : les transports d'Île-de-France, sur une carte.
- **Le soir** : le bilan de la journée et le programme du lendemain.

## L'installer sur iPhone

1. Ouvre **[aickyo.github.io/kairo](https://aickyo.github.io/kairo/)** dans Safari.
2. Touche **Partager**, puis **Sur l'écran d'accueil**.
3. Lance Kairo depuis sa nouvelle icône **avant** de saisir quoi que ce soit : Safari et l'application installée ne partagent pas leurs données.

> [!IMPORTANT]
> Supprimer l'icône peut effacer tes données. Fais d'abord une copie : **Réglages → Général → Enregistrer une copie**. Les clés n'y sont pas incluses.

## Tes données

Tout est enregistré sur ton appareil. Kairo n'a ni serveur ni statistiques de visite. Voici ce qui en sort, et seulement si tu t'en sers :

| Fonction | Ce qui est envoyé | À qui |
| --- | --- | --- |
| Météo | La ville cherchée, puis sa position arrondie à 1 km environ | Open-Meteo |
| RER et trajets | Ta clé, les lieux de départ et d'arrivée | Île-de-France Mobilités |
| Carte | La zone affichée | IGN et OpenFreeMap |
| Agenda Proton | Rien depuis le téléphone, qui télécharge une copie chiffrée (AES-256) | GitHub |
| Lecture de l'agenda à la demande | Ta clé GitHub | GitHub |
| Notifications | Les heures, et des textes chiffrés que seul ton téléphone peut lire | Ton programme Cloudflare, puis Apple |

## Brancher le reste

<details>
<summary><b>L'agenda Proton</b></summary>

<br>

Proton n'autorise pas une application web à lire l'agenda. Une tâche GitHub le récupère donc toutes les 10 minutes environ, le chiffre et le dépose dans la branche `agenda`. Kairo le déchiffre sur le téléphone. Il faut ta propre copie de ce dépôt et un abonnement Proton payant.

1. Dans Proton Calendar, sur ordinateur : **Réglages → Tous les réglages → Calendriers**. Choisis l'agenda, puis **Partager avec tout le monde → Créer un lien**, en vue complète. Recommence pour chaque agenda.
2. Dans Kairo : **Réglages → Agenda → Ajouter un agenda**, puis **Créer une clé** et **Copier**.
3. Dans ton dépôt GitHub : **Settings → Secrets and variables → Actions → New repository secret**. Crée deux secrets :
   - `AGENDA_URL` : tes liens Proton, un par ligne ;
   - `AGENDA_CLE` : la clé copiée dans Kairo.
4. Onglet **Actions → Agenda → Run workflow**. Quand la coche verte s'affiche, synchronise dans Kairo.

> [!WARNING]
> N'écris jamais ces liens ni ces clés dans un fichier du dépôt : il est public.

**Pour ajouter un agenda plus tard**, remets **tous** les liens dans `AGENDA_URL`, le nouveau à la fin : GitHub n'affiche pas l'ancienne valeur.

**Sans abonnement payant**, exporte l'agenda en `.ics` depuis Proton et importe-le dans Kairo. Il ne se mettra pas à jour tout seul.

Proton peut mettre plusieurs heures à répercuter un changement. GitHub arrête aussi les tâches planifiées d'un dépôt public resté 60 jours sans activité.

</details>

<details>
<summary><b>Les horaires du RER et les trajets</b></summary>

<br>

1. Crée un compte gratuit sur [prim.iledefrance-mobilites.fr](https://prim.iledefrance-mobilites.fr).
2. Dans ton menu personnel, ouvre les jetons d'API et génère une clé. Elle ne s'affiche qu'une fois.
3. Colle-la dans Kairo : **Réglages → Accueil → Clé des horaires**.

La gare du widget est fixée dans le code. Les trajets, eux, marchent dans toute l'Île-de-France.

</details>

<details>
<summary><b>Les notifications</b></summary>

<br>

Une application web fermée ne peut pas se réveiller seule. Un petit programme gratuit chez Cloudflare s'en charge, pour les routines et les tâches qui ont une heure, les rendez-vous, les anniversaires, l'eau, le résumé du matin et le bilan du soir.

1. Crée un compte sur [dash.cloudflare.com](https://dash.cloudflare.com).
2. **Workers & Pages → Create application → Start with Hello World!** Nomme-le `kairo`, puis **Deploy**.
3. **Edit code** : remplace tout par le contenu de [`cloudflare/kairo.js`](cloudflare/kairo.js), puis **Deploy**.
4. Page **Workers KV** : crée un espace nommé `kairo`. Dans le programme, onglet **Bindings → Add binding → KV namespace**, avec `KAIRO` comme nom de variable.
5. Dans le programme, **Settings → Triggers → Cron Triggers** : ajoute `* * * * *`.
6. Dans Kairo, sur le téléphone : **Réglages → Notifs → Activer les notifications**, et colle l'adresse du programme.

</details>

<details>
<summary><b>Les pas et la distance</b></summary>

<br>

Une application web ne peut pas lire l'app Santé de l'iPhone. Un raccourci s'en charge : Kairo explique comment le préparer dans **Réglages → Santé → Raccourci de l'iPhone**.

</details>

## Pour les curieux

HTML, CSS et JavaScript, sans outil de construction : le dépôt se met en ligne tel quel sur GitHub Pages, et l'application s'ouvre aussi hors ligne. La seule bibliothèque est three.js, pour le personnage en 3D (voir [les licences](3d/LICENCES.txt)).

Le numéro de version et les nouveautés sont dans l'application : **Réglages → Général → Version**.
