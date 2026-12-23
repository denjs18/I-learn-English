# Aisance

Application pour apprendre l'anglais quand on est francophone, du tout début jusqu'à l'aisance. Elle s'installe sur l'écran d'accueil du téléphone, fonctionne hors ligne, et ne demande ni compte ni serveur.

- **4 840 mots et expressions** en 57 thèmes, avec traduction, phrase d'exemple et voix
- **28 leçons de grammaire**, 18 dialogues, 10 textes à écouter, 12 leçons de prononciation, 15 sujets de conversation, 102 verbes irréguliers
- **Test de niveau adaptatif**, séances composées chaque jour, bilan environ une fois par semaine qui réajuste le niveau et le rythme
- **Parler** : on raconte sa journée ou on joue une scène ; Claude répond, corrige et explique en français. Les phrases corrigées et les mots manquants reviennent dans les séances. Cette conversation utilise le compte Claude de la personne et se passe dans la version ouverte dans Claude
- **Prépare-moi à…** : on décrit une situation qui arrive ; Claude donne les mots, des phrases prêtes et les questions probables, puis joue la scène
- **Mode écouteurs** : une phrase en français, un silence pour la dire, la bonne version ; tout tient dans une seule piste audio, prévue pour continuer téléphone verrouillé
- **Claude en coach** : l'app prépare un bilan de conversation ; la réponse de Claude contient un code qui règle l'app et ajoute les mots qui ont manqué

Les choix pédagogiques et leurs sources sont dans [docs/METHODE.md](docs/METHODE.md).

## L'installer sur un téléphone

L'app est en ligne ici : **https://denjs18.github.io/I-learn-English/**

- **iPhone** : ouvrir l'adresse dans Safari, bouton Partager, puis « Sur l'écran d'accueil »
- **Android** : ouvrir l'adresse dans Chrome, menu ⋮, puis « Ajouter à l'écran d'accueil »

Ouvrir ensuite l'app depuis son icône **avant** de passer le test de niveau : sur iPhone, la progression faite dans Safari ne suit pas dans l'app installée.

Chaque envoi sur `main` lance les tests, puis met en ligne le dossier `app/` (*Settings → Pages → Source : GitHub Actions*).

La progression reste dans le téléphone. *Progrès → Réglages* permet de la copier, de la restaurer, d'ajouter une personne et de télécharger toutes les voix.

## Travailler dessus

Aucune dépendance pour l'app : du JavaScript lu directement par le navigateur.

```sh
npm run build     # vérifie content/ et fabrique app/data/content.json
npm test          # tests du moteur
npm start         # sert app/ en local
```

| Dossier | Rôle |
|---|---|
| `content/` | Tout le contenu, en fichiers texte faciles à modifier |
| `app/js/engine.js` | Mémoire, niveau, composition des séances, bilans (sans affichage, testé) |
| `app/js/exercises.js`, `flows.js`, `screens.js` | Exercices, enchaînements, écrans |
| `tools/` | Fabrication du contenu et des voix |

**Ajouter un mot** : une ligne `anglais|français|niveau|exemple|traduction` dans `content/vocab/`, puis `npm run build`.

**Changer les voix** : chaque texte est un MP3 dans un dossier de travail, nommé selon `tools/voicelib.py` (voix + texte). `tools/voices.py` fabrique ceux qui manquent avec Kokoro ; on peut y déposer des MP3 venant d'un autre outil sous les mêmes noms. `tools/pack.py` assemble ensuite les paquets de `app/audio/`. Un texte sans fichier est lu par la voix du téléphone.

## Licences des ressources

Voir [docs/ATTRIBUTIONS.md](docs/ATTRIBUTIONS.md).
