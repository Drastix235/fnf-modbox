# FNF ModBox

<img src="docs/icon.png" width="96" align="right" alt="">

**Site : https://drastix235.github.io/fnf-modbox/**

Appli **Android et iPhone** qui sert de catalogue et d'installateur de mods Friday Night Funkin'.

## 📥 Télécharger

| | Fichier | Systèmes |
|---|---|---|
| 🤖 **Android** | **[FNF-ModBox.apk](https://github.com/Drastix235/fnf-modbox/releases/latest/download/FNF-ModBox.apk)** | Android 8 à 17 (un seul APK pour toutes les versions) |
| 🍎 **iPhone / iPad** | **[FNF-ModBox-iOS.ipa](https://github.com/Drastix235/fnf-modbox/releases/latest/download/FNF-ModBox-iOS.ipa)** | iOS 15 ou plus, via SideStore, AltStore ou Sideloadly |

### Android

1. Ouvre le fichier sur ton téléphone Android (8.0 à 17) et accepte « Installer des applis inconnues ».
2. Dans l'appli, suis la « Mise en route » : installer le moteur Psych Engine, autoriser l'accès aux fichiers, lancer le moteur une fois.
3. Choisis un mod, appuie sur **Installer**, puis sur **▶ Jouer**.

### iPhone

Apple n'accepte pas ce genre d'appli sur l'App Store : on l'installe en « sideload ».

1. Installe [SideStore](https://sidestore.io) ou [AltStore](https://altstore.io) (ou [Sideloadly](https://sideloadly.io) sur PC).
2. Installe avec cet outil l'IPA de [Psych Engine 0.7.3 iOS](https://github.com/FunkinPortingMobile/Psych-Engine-0.7.3-Mobile/releases/latest), puis `FNF-ModBox-iOS.ipa`.
3. Lance Psych Engine une fois. Dans FNF ModBox, appuie sur **Choisir le dossier** et sélectionne *Sur mon iPhone › Psych Engine › mods*.
4. Installe les mods puis ouvre Psych Engine pour jouer (iOS ne permet pas de le lancer depuis une autre appli).

Sur iPhone, les `.zip` et les `.7z` de moins de 150 Mo sont gérés. Les `.rar` et les ports Android ne le sont pas. Avec un identifiant Apple gratuit, l'appli est à re-signer tous les 7 jours (SideStore / AltStore le font tout seuls).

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

### iOS

`ios/` contient l'appli Swift : un `WKWebView` qui affiche la même interface (`android/assets/web`) et un pont (`ios/Resources/Bridge.js`) qui imite `window.Native`. Elle est compilée par GitHub Actions sur macOS (`.github/workflows/ios.yml`, projet généré par XcodeGen depuis `ios/project.yml`) :

- IPA non signée (artefact `FNF-ModBox-iOS`) ;
- test dans le simulateur iOS : installation réelle d'un petit mod (SaraHUD) depuis GameBanana, plus des captures (artefact `captures-simulateur`).

Bibliothèques : ZIPFoundation (MIT), SWCompression 4.8.7 + BitByteData 2.0.4 (MIT, versions figées pour garder iOS 15).

## Tester l'interface sur PC

```bash
python tools/devserver.py 8790   # http://127.0.0.1:8790, relaie l'API GameBanana
```

Ajoute `#ios` à l'adresse pour voir la variante iPhone.

## Icône

`python tools/make_icon.py` régénère l'icône (un micro de scène, dessin original) : icône adaptative Android (fond, premier plan, monochrome), icône iOS 1024 px et `docs/icon.png`.

## Page de téléchargement

`docs/` est publié par GitHub Pages.

## Structure

- `android/src/…/Bridge.java` : ce que la page peut demander au téléphone (`window.Native`)
- `JobManager` / `JobWorker` / `DownloadService` : file de téléchargements avec une notification de progression
- `Extract` / `ModInstaller` : décompression sécurisée et repérage du dossier de mod
- `android/assets/web/` : l'interface commune Android / iPhone (HTML/CSS/JS)
- `ios/Sources/` : `WebViewController` (pont), `JobManager` (téléchargements), `Installer` (décompression + repérage du mod), `ModStore` (dossier choisi dans Fichiers)

## Crédits

- Mods : leurs auteurs sur [GameBanana](https://gamebanana.com/games/8694). L'appli ne contient aucun mod, elle les télécharge à la source.
- Moteur : [Psych Engine](https://github.com/ShadowMario/FNF-PsychEngine) (ShadowMario), ports mobiles par [FunkinPortingMobile](https://github.com/FunkinPortingMobile).
- Bibliothèques : Apache Commons Compress (Apache 2.0), XZ for Java (domaine public), junrar (licence UnRAR), SLF4J (MIT), [7-Zip-JBinding-4Android](https://github.com/omicronapps/7-Zip-JBinding-4Android) (LGPL 2.1), ZIPFoundation (MIT), SWCompression (MIT).
