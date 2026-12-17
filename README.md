# FNF ModBox

<img src="docs/icon.png" width="96" align="right" alt="">

**Site : https://drastix235.github.io/fnf-modbox/**

Appli Android qui sert de catalogue et d'installateur de mods Friday Night Funkin'.

## 📥 Télécharger

**[Télécharger FNF-ModBox.apk (dernière version)](https://github.com/Drastix235/fnf-modbox/releases/latest/download/FNF-ModBox.apk)**

1. Ouvre le fichier sur ton téléphone Android (8.0 à 17) et accepte « Installer des applis inconnues ».
2. Dans l'appli, suis la « Mise en route » : installer le moteur Psych Engine, autoriser l'accès aux fichiers, lancer le moteur une fois.
3. Choisis un mod, appuie sur **Installer**, puis sur **▶ Jouer**.

## Fonctions

- **Catalogue** : mods de la catégorie *Psych Mod Folders* de GameBanana (populaires, mieux notés, nouveautés), ports Android, recherche.
- **Compatibilité** : pour chaque fichier, l'appli lit la liste du contenu de l'archive (API GameBanana `RawFileList`) **avant** de la télécharger, et elle indique :
  - ✅ Compatible mobile : dossier de mod Psych trouvé ;
  - ✅ Port Android (APK) : un fichier `.apk`, seul ou dans une archive ;
  - ❌ Jeu PC seulement : archive Windows (`.exe`) sans dossier de mod ;
  - ❌ Mod Codename : Codename Engine n'a pas de version Android.
  Elle met en avant le meilleur fichier avec un badge « ★ Recommandé ».
- **Installation en un clic** : elle télécharge le fichier depuis GameBanana, le décompresse (`.zip`, `.7z`, `.rar` RAR4), trouve le vrai dossier du mod quelle que soit la façon dont l'auteur l'a rangé, puis le place dans `mods/` du moteur. Les APK passent par l'installateur Android.
- **Moteur** : installe les ports Android de Psych Engine (FunkinPortingMobile) depuis leurs releases GitHub :
  - 0.7.3 (recommandé) : mods dans `/storage/emulated/0/.PsychMobile0.7.3/mods`
  - 1.0.4 (bêta) : mods dans `/storage/emulated/0/.PsychMobile1.0.4/mods`
  - ou un dossier perso.

Aucun mod n'est inclus dans l'appli : tout est téléchargé à la source, avec le crédit aux auteurs.

## Compiler

Sans Gradle, avec le SDK dans `C:/claude/android-sdk` (build-tools 37, android.jar API 37 = Android 17) et le JDK :

```bash
bash android/build.sh            # -> FNF-ModBox.apk
bash android/build.sh --install  # + adb install
```

Bibliothèques dans `android/libs` (Maven Central) : commons-compress 1.21 + xz 1.9 (zip/7z), junrar 7.5.5 + slf4j-api 1.7.36 (rar).

Contrainte de compilation : pas de classes internes, anonymes ni de lambdas en Java (d8 plante avec le JDK 25) : uniquement des classes de premier niveau.

## Tester l'interface sur PC

```bash
python tools/devserver.py 8790   # http://127.0.0.1:8790, relaie l'API GameBanana
```

## Icône

`python tools/make_icon.py` régénère l'icône adaptative (fond, premier plan, monochrome) et `docs/icon.png`.

## Page de téléchargement

`docs/` est publié par GitHub Pages.

## Structure

- `android/src/…/Bridge.java` : ce que la page peut demander au téléphone (`window.Native`)
- `JobManager` / `JobWorker` / `DownloadService` : file de téléchargements avec une notification de progression
- `Extract` / `ModInstaller` : décompression sécurisée et repérage du dossier de mod
- `android/assets/web/` : l'interface (HTML/CSS/JS)

## Crédits

- Mods : leurs auteurs sur [GameBanana](https://gamebanana.com/games/8694). L'appli ne contient aucun mod, elle les télécharge à la source.
- Moteur : [Psych Engine](https://github.com/ShadowMario/FNF-PsychEngine) (ShadowMario), ports Android par [FunkinPortingMobile](https://github.com/FunkinPortingMobile).
- Bibliothèques : Apache Commons Compress (Apache 2.0), XZ for Java (domaine public), junrar (licence UnRAR), SLF4J (MIT), [7-Zip-JBinding-4Android](https://github.com/omicronapps/7-Zip-JBinding-4Android) (LGPL 2.1).
