# SPIKE — Du lien BBB vers une donnée lisible par l'IA (2026-11-12)

Objectif : valider que le lien de playback BBB peut produire une donnée réellement lisible par l'assistant (digest) avant de l'intégrer au projet.

Enregistrement testé : `4a008654c2b16f093ecfc8697e85ebc78ab8c806-1792527692812` (Développement Mobile 2A — 20 Oct. Partie 2)

## Chaîne retenue (prouvée en direct)

1. **Fichiers publics BBB** (déjà téléchargés en cache) : deskshare.xml (fenêtres), deskshare/deskshare.webm (écran), video/webcams.webm (audio).
2. **Keyframes** aux milieux des fenêtres (ffmpeg, t=180/650/1250) — lecture directe confirmée par vision locale.
3. **VLM** — modèle NVIDIA testé sur la clé de l'utilisateur :

| Modèle | Résultat |
|---|---|
| `nvidia/nemotron-3.5-super-vl-120b-a12b` | ✅ HTTP 200, content correct |
| `meta/llama-3.2-90b-vision-instruct` | ❌ timeout 4 min (×3) |
| `microsoft/phi-3-vision-128k-instruct` | ❌ 404 (non activé pour le compte) |
| `adept/fuyu-8b` | ❌ 404 (non activé) |

**Point clé** : `nemotron-3.5-super-vl-120b-a12b` est un modèle de **raisonnement** — `content` reste `null` si max_tokens trop faible. En pratique : **max_tokens = 1800** (environ 1200 reasoning + 600 contenu). Coût : ~1800-2000 tokens par frame ≈ 14k tokens par séance (7 fenêtres) — négligeable.

## 3 exemples réels (texte rendu par le VLM)

**t=650s** (activité Android Studio) :
> Le logiciel visible est Android Studio, affichant le fichier source `MainActivity.java` dans un éditeur de code sombre. Le code principal montre `public class MainActivity extends AppCompatActivity` et la méthode `onCreate` avec l'appel `setContentView(R.layout.activity_main);`. Un panneau latéral droit intitulé « Agent » liste des conseils… L'onglet `activity_main.xml` est également ouvert…

**t=180s** (interface BBB, frontal de séance) :
> Logiciel : Navigateur web ouvert sur visio.supmti.ac.ma … session intitulée « 20 Octobre 2026-Partie 2 ». Partage d'écran actif, texte « Vous partagez désormais votre écran ». Chat… Participants : Abdessamad KHOUYA…

**t=1250s** (layout XML) :
> Android Studio affichant l'éditeur de mise en page pour `activity_main.xml`. Écran de smartphone avec « Hello World! » centré visible dans l'éditeur central et l'aperçu droit. Onglets `activity_main.xml` et `MainActivity.java` ouverts ; panneau « Palette » listant des composants UI… Alertes : « Install successfully finished », « Gradle build finished ».

Ces notes, injectées comme `LessonNote(t_s=…)`, deviennent retrouvables en FTS et incluses dans le DIGEST.

## Plan d'intégration projet (~4-6 h)

1. **Ingest pipeline** — après `extract_keyframes` (déjà présent), pour CHAQUE keyframe conservée : appel VLM (nemotron-vl, max_tokens=1800, timeout 180) → `LessonNote(session_id, t_s=keyframe_t, body=description)`.
2. **lesson.md** — générer `data/<rid>/lesson/lesson.md` avec : métadonnées, tableau des fenêtres, notes VLM horodatées, transcript Whisper, slides filtrées, devoirs. Couches déjà présentes (lesson_dir).
3. **Digest séance** — inclure les notes VLM (déjà dans LessonNote/FTS) dans `seance_digest_md()` pour les séances ciblées.
4. **FTS** — `index_session` ré-indexe déjà les LessonNotes ; le RAG les remonte avec les séances.
5. **Settings UI** — un choix du modèle VLM par défaut` (prédéfini nemotron-vl) au lieu de saisir un id libre ; clé déjà chiffrée.
6. Re-ingestion optionnelle des séances existantes (bouton « Ré-ingérer » en place) pour bénéficier des notes VLM réelles (aujourd'hui : notes quasi vides car VLM non configuré).

## Limites / honnêteté

- La **transcription audio** reste faible sur cette boîte (Whisper `tiny`, 3.8 GB) : ~10 min de parole au lieu de 2h40. Le contenu d'écran sera bien lu (VLM) ; le dialogue horodaté restera approximatif tant qu'on n'ingère pas sur ≥8 GB.
- Le VLM règle la **lisibilité** ; la complétude audio demande un autre environnement.
- Coût VLM par ingestion complète : ~15-40k tokens → reste très loin du budget de 500k/user.
- Le compte NVIDIA ne expose pas phi-3-vision/fuyu (404) : le VLM utilisable = `nemotron-3.5-super-vl-120b-a12b` (OK, 200).

## Décision proposée

Implémenter les 5 points ci-dessus. Valider sur 1 séance (RF10 — identique à RT301) via « Ré-ingérer », affichage dans la séance et dans Teacher.
