# Contratti dati v0.1

**Versione documento:** 2.1
**Data:** 2026-12-27
**Stato:** v0.1, implementata in M0 e verificata su Windows e Linux

Questo documento definisce i formati che engine e agenti si scambiano. È la base per scrivere i JSON Schema in `contracts/`. Se un esempio qui e uno schema in `contracts/` divergono, vale lo schema e questo documento va corretto.

---

## 1. Convenzioni

| Tema | Regola |
|---|---|
| Assi | terna destrorsa, Y verso l'alto, avanti = -Z (come glTF e Three.js) |
| Lunghezze | metri |
| Masse, tempi | chilogrammi, secondi |
| Angoli nei delta | gradi |
| Rotazioni nella scena | quaternione `[x, y, z, w]` normalizzato, con segno unico (§1.2) |
| Colori | RGB lineare, componenti tra 0 e 1 |
| ID | stringhe `[a-z][a-z0-9_]{0,63}`, stabili e mai riutilizzati nella stessa scena |
| Nomi dei campi | gli stessi in tutti i contratti: `op`, `entity_id`, `axis`, `value` |

Gli agenti ragionano in assi e gradi; la conversione in quaternioni la fa l'engine.

### 1.1 Primitive

A scala `[1, 1, 1]`, centrate nell'origine:

| Primitiva | Dimensioni | Vincolo di scala in v0.1 |
|---|---|---|
| `cube` | 1 x 1 x 1 | nessuno |
| `sphere` | diametro 1 | uniforme |
| `cylinder` | diametro 1, altezza 1 (asse Y) | x = z |
| `capsule` | diametro 0,5, altezza totale 1 (asse Y) | uniforme |
| `plane` | 1 x 1 sul piano XZ, normale +Y | y = 1 |

Un `plane` è la faccia di un solido spesso 1 m che si estende dalla parte opposta alla normale: ciò che lo attraversa risulta compenetrato. Per pareti e soffitti il piano si ruota in modo che la normale guardi la stanza.

Le scale sono sempre maggiori di zero. Le mesh importate restano fuori dalla v0.1.

### 1.2 Hash dello stato

Due scene uguali devono avere lo stesso hash in qualsiasi linguaggio. Procedura:

1. si prendono `schema_version`, `seed`, `bounds`, `environment`, `materials`, `entities`, `lights`, `cameras` (restano fuori `scene_id` e i metadati);
2. gli array di oggetti si ordinano per `id`;
3. ogni numero si quantizza a 6 decimali con `floor(x * 1e6 + 0.5) / 1e6`, e `-0` diventa `0`;
4. ogni quaternione prende un segno unico: `w` positivo oppure, se `w` vale 0, prima componente non nulla positiva;
5. si serializza in JSON canonico (RFC 8785);
6. si calcola SHA-256 e si antepone `sha256:`.

La quantizzazione si applica anche allo stato, dopo ogni operazione: ciò che si salva è ciò di cui si calcola l'hash.

Seno e coseno delle librerie standard possono dare risultati diversi da una macchina all'altra [F16]. L'engine usa quindi un'implementazione propria, fatta solo di operazioni con arrotondamento definito dallo standard IEEE 754, in un unico modulo coperto da valori noti.

---

## 2. Scene

```json
{
  "schema_version": "0.1",
  "scene_id": "scene_001",
  "seed": 42,
  "bounds": { "min": [-5, -0.5, -5], "max": [5, 5, 5] },
  "environment": { "ambient_color": [1, 1, 1], "ambient_intensity": 0.3 },
  "materials": [
    { "id": "mat_floor", "base_color": [0.8, 0.8, 0.8], "roughness": 0.9, "metallic": 0 },
    { "id": "mat_wood", "base_color": [0.55, 0.35, 0.2], "roughness": 0.6, "metallic": 0 }
  ],
  "entities": [
    {
      "id": "floor_01",
      "semantic_class": "floor",
      "mesh": { "primitive": "plane" },
      "transform": { "position": [0, 0, 0], "rotation": [0, 0, 0, 1], "scale": [6, 1, 6] },
      "material_id": "mat_floor",
      "body": "static",
      "support": { "type": "none" }
    },
    {
      "id": "chair_01",
      "semantic_class": "chair",
      "mesh": { "primitive": "cube" },
      "transform": { "position": [0, 0.8, 0], "rotation": [0, 0, 0, 1], "scale": [0.45, 0.9, 0.45] },
      "material_id": "mat_wood",
      "body": "dynamic",
      "support": { "type": "surface", "target_id": "floor_01" }
    }
  ],
  "lights": [
    { "id": "sun_01", "type": "directional", "direction": [-0.4, -1, -0.3], "color": [1, 1, 1], "intensity": 2 }
  ],
  "cameras": [
    { "id": "cam_main", "position": [3, 2, 3], "target": [0, 0.5, 0], "fov_y_deg": 45, "near": 0.1, "far": 20 }
  ]
}
```

La sedia è sospesa di proposito: la base è a 0,35 m dal pavimento.

**Perché `support` è obbligatorio.** Un lampadario sospeso è corretto, una sedia sospesa no. Senza un'intenzione dichiarata il verificatore non può distinguerli. Valori ammessi:

- `surface`: deve poggiare su `target_id`;
- `attached`: è fissato a `target_id` (parete, soffitto);
- `none`: nessun appoggio richiesto.

**Perché `semantic_class`.** Scala e appoggio si possono giudicare solo sapendo che cos'è l'oggetto. `contracts/class_catalog.json` elenca per ogni classe le dimensioni plausibili e gli appoggi ammessi:

```json
{
  "chair": { "height_m": [0.7, 1.2], "footprint_m": [0.35, 0.8], "allowed_support": ["surface"] },
  "ceiling_lamp": { "height_m": [0.1, 1.5], "footprint_m": [0.1, 1.2], "allowed_support": ["attached"] },
  "floor": { "height_m": null, "footprint_m": null, "allowed_support": ["none"] }
}
```

`height_m` è la dimensione lungo l'asse Y proprio dell'oggetto, quindi non cambia se l'oggetto è ruotato. `footprint_m` è il lato orizzontale più lungo. `null` significa nessun vincolo.

Il catalogo chiude una scappatoia: l'Architect dichiara da solo appoggio e classe, quindi potrebbe far passare una sedia sospesa scrivendo `support: none`. Con il catalogo quella dichiarazione è un errore. Se la classe non è nel catalogo, il controllo vale `not_applicable` e la scena può essere accettata solo con riserva.

Hash di questa scena, utile come valore noto per i test:

```text
sha256:b1867d2ae3d4c2ce06f159e34744ea694428d0a34e21f0aa55b59ad8ac33794a
```

---

## 3. SceneDelta

```json
{
  "schema_version": "0.1",
  "delta_id": "delta_0001",
  "scene_id": "scene_001",
  "base_state_hash": "sha256:b1867d2ae3d4c2ce06f159e34744ea694428d0a34e21f0aa55b59ad8ac33794a",
  "extends_attempt_id": null,
  "author": { "role": "architect", "model_profile_id": "local_main", "prompt_version_id": "architect_001" },
  "intent": "La sedia poggia sul pavimento",
  "operations": [
    { "op": "translate", "entity_id": "chair_01", "axis": "y", "value": -0.35 }
  ]
}
```

Hash dopo l'applicazione, con distanza dal pavimento pari a zero:

```text
sha256:206065beaf3fcd676fc977e91db99fe861d1c1428bc2846b77f399e8ed127f6e
```

### 3.1 Operazioni

| `op` | Campi | Effetto |
|---|---|---|
| `add_entity` | `entity` | aggiunge un'entità completa |
| `remove_entity` | `entity_id` | rimuove l'entità; errore se altre la usano come appoggio |
| `translate` | `entity_id`, `axis`, `value` | spostamento **relativo**, assi mondo, metri |
| `set_position` | `entity_id`, `value` | posizione **assoluta** |
| `rotate` | `entity_id`, `axis`, `value` | rotazione **relativa** attorno a un asse mondo, gradi, con perno nel centro dell'entità |
| `set_scale` | `entity_id`, `value` | scala assoluta |
| `set_support` | `entity_id`, `support` | cambia l'appoggio dichiarato, per esempio spostando un oggetto dal tavolo allo scaffale |
| `set_material` | `entity_id`, `material_id` | assegna un materiale esistente |
| `add_material` | `material` | aggiunge un materiale |
| `add_light`, `set_light` | `light` | aggiunge o sostituisce una luce |
| `add_camera`, `set_camera` | `camera` | aggiunge o sostituisce una camera |
| `call_skill` | `skill_id`, `args` | esegue una funzione geometrica dell'engine; il nome è rimasto quello di prima (ADR-045) |

`call_skill` è la via preferita per posizionare oggetti. `place_on_surface(chair_01, floor_01)` evita al modello di calcolare `-0.35`. L'engine espande la funzione in operazioni semplici e registra il risultato, così la transizione resta riproducibile anche se la funzione cambia. La funzione fa scendere l'oggetto dall'alto fino al contatto e ne aggiorna l'appoggio dichiarato. Con `x` e `z` si sceglie il punto, altrimenti si usa la posizione attuale.

`resolve_penetration(chair_01, table_01)` separa due oggetti che si compenetrano, con lo spostamento più breve che non crea altri difetti. Si muove il primo, insieme a ciò che ci poggia sopra. Se è affondato nel proprio appoggio risale; altrimenti si sposta di lato, senza perdere l'appoggio, urtare altro o uscire dai limiti. Se non c'è posto la skill fallisce e lo dice.

Nessuna operazione può cambiare `semantic_class`, `bounds` o `seed`: servirebbe solo ad aggirare i controlli.

### 3.2 Regole di applicazione

1. **Atomico:** se un'operazione fallisce, non se ne applica nessuna.
2. **Su copia:** lo stato approvato non viene mai modificato direttamente.
3. **Base verificata:** se `base_state_hash` non è lo stato approvato corrente, il delta è respinto con `stale_base`.
4. **I tentativi ripartono sempre dallo stato approvato.** Gli errori non si accumulano e ogni tentativo si può rigiocare da solo.
5. **Completo o correttivo, senza ambiguità.** Se `extends_attempt_id` è `null`, il delta è completo. Se indica un tentativo, contiene solo le correzioni e il kernel applica alla base prima le operazioni di quel tentativo, poi queste. Le operazioni suggerite dal verificatore si riferiscono allo stato che ha esaminato, quindi vanno usate solo in un delta correttivo.

---

### 3.3 LevelDelta

Un livello è una scena più le regole di gioco (§10), e spesso cambiano insieme: togliere un pericolo significa togliere l'oggetto **e** la regola. Gli agenti consegnano quindi un `LevelDelta`:

```json
{
  "schema_version": "0.1",
  "delta_id": "delta_0002",
  "level_id": "level_three_platforms",
  "base_state_hash": "sha256:0000000000000000000000000000000000000000000000000000000000000000",
  "extends_attempt_id": null,
  "author": {
    "role": "architect",
    "model_profile_id": "mock",
    "prompt_version_id": "architect_001"
  },
  "intent": "Allarga il secondo salto e trasforma la piattaforma in un ascensore",
  "scene_operations": [
    {
      "op": "translate",
      "entity_id": "platform_01",
      "axis": "x",
      "value": 0.5
    }
  ],
  "rule_operations": [
    {
      "op": "set_mover",
      "mover": {
        "entity_id": "platform_01",
        "offset": [
          0,
          1.5,
          0
        ],
        "period_s": 5,
        "phase": 0
      }
    }
  ]
}
```

- `scene_operations`: le stesse del §3.1, eseguite per prime.
- `rule_operations`: `set_spawn`, `set_goal`, `set_hazard`, `set_collectible`, `set_mover`, `remove_mover`. È un insieme chiuso: niente codice.
- Valgono le regole del §3.2. Se alla fine una regola indica un oggetto che non esiste, il delta è respinto per intero.
- `base_state_hash` è l'impronta di scena e regole insieme.
- `bounds` non cambia mai: chi avvia l'esecuzione fissa uno spazio abbastanza grande.

---

## 4. Snapshot

Lo snapshot è una cartella con immagini separate più un file di metadati.

| Passata | Formato | Uso |
|---|---|---|
| `rgb` | PNG 8 bit per canale, 512 x 512 | critic visivo |
| `depth` | PNG 16 bit in scala di grigi, lineare tra `near` e `far`; 65535 dove non c'è nulla | verifiche e dataset |
| `entity_id` | PNG 8 bit indicizzato, un numero per entità in ordine di ID; 0 è lo sfondo | collega ciò che si vede all'ID |
| `wireframe` | PNG 8 bit, opzionale | debug |

- **Viste:** almeno tre. La principale è la prima camera della scena; `std_top` e `std_corner` le genera l'engine, sempre allo stesso modo. Inquadrano ciò che la scena contiene e non `bounds`, che in un livello può essere molto più grande. Il giudizio dei modelli visivi cambia con il punto di vista [F6].
- **Viste di gioco:** in un livello si aggiungono fino a quattro viste, da `std_play_1` in poi, con la telecamera del gioco dietro a chi sta per saltare. La prima è alla partenza, l'ultima davanti al traguardo.
- **Camera:** ogni vista riporta la camera completa, così l'immagine si può rifare. I nomi `std_` sono riservati all'engine.
- **Oggetti:** al massimo 255, perché gli ID stanno in 8 bit. Oltre, lo snapshot fallisce con un errore invece di confondere due oggetti.
- **Aspetto:** le immagini mostrano le primitive con i loro materiali, luci e ombre. Non le decorazioni aggiunte a mano nella pagina del gioco.
- **Depth a 16 bit:** con `near` 0,1 m e `far` 20 m un livello vale circa 0,3 mm. A 8 bit varrebbe circa 7,8 cm, troppo per vedere un piccolo distacco.
- **Composito:** il pannello unico 768 x 256 si può generare per una persona che guarda il report. Non è il formato di lavoro.

```json
{
  "schema_version": "0.1",
  "snapshot_id": "snap_0001",
  "state_hash": "sha256:206065beaf3fcd676fc977e91db99fe861d1c1428bc2846b77f399e8ed127f6e",
  "renderer": { "name": "web", "version": "0.1.0", "backend": "webgl2", "adapter": "da rilevare" },
  "views": [
    {
      "camera_id": "cam_main",
      "camera": { "id": "cam_main", "position": [3, 2, 3], "target": [0, 0.8, 0], "fov_y_deg": 50, "near": 0.1, "far": 20 },
      "files": { "rgb": "cam_main_rgb.png", "depth": "cam_main_depth.png", "entity_id": "cam_main_id.png" },
      "entity_colors": { "chair_01": 1, "floor_01": 2 }
    }
  ]
}
```

**Riproducibilità.** L'hash dello stato è esatto ovunque. Le immagini devono essere identiche solo a parità di GPU, driver e versione del renderer. Altrove `entity_id` e `depth` si confrontano con i raggi calcolati sulla CPU, gli stessi del controllo `visibility`: al massimo 0,5% di pixel diversi e 3 cm di errore sulla profondità. Il colore non si confronta tra macchine diverse.

**Che cosa riceve il Critic.** Lo snapshot, il compito e il concept. Non la geometria né l'intento dell'Architect. Il suo rapporto vale solo se cita lo `snapshot_id` che gli è stato dato.

---

### 4.1 Filmato di una partita

*Formato provvisorio: diventa un contratto quando lo userà il Critic, in M2.* `npm run film` scrive una cartella con:

| File | Contenuto |
|---|---|
| `film.json` | livello e suo hash, versione delle regole, durata, esito, elenco dei fotogrammi |
| un `.jpg` per ogni istante che conta | 960 x 528, con secondo ed evento anche nel nome |
| `sound.wav` | audio del gioco, 16 kHz, un canale, lungo quanto il filmato |
| `play.mp4` | filmato intero, solo con `--video` e se c'è `ffmpeg` |

Eventi possibili: `start`, `jump`, `collect`, `death`, `complete`, `after` (due istanti dopo l'arrivo), `end` (partita non finita). La partita filmata è una registrazione di comandi, quindi vale anche per le partite di persone e per quelle andate male.

## 5. VerificationReport

Lo produce il verificatore dell'engine. È deterministico e non usa modelli AI. Lavora in due modi:

- **esame completo** di una scena, con `base_state_hash` a `null`;
- **esame di un tentativo**, che confronta lo stato nuovo con la base.

L'esempio è l'esame completo della scena del §2, limitato a due controlli:

```json
{
  "schema_version": "0.1",
  "report_id": "ver_0001",
  "state_hash": "sha256:b1867d2ae3d4c2ce06f159e34744ea694428d0a34e21f0aa55b59ad8ac33794a",
  "base_state_hash": null,
  "verifier_version": "0.1.0",
  "result": "fail",
  "checks": [
    {
      "check": "support",
      "quantity": "gap",
      "status": "fail",
      "origin": "new",
      "entity_ids": ["chair_01", "floor_01"],
      "measured": 0.35,
      "tolerance": 0.005,
      "unit": "m",
      "suggested_operation": { "op": "translate", "entity_id": "chair_01", "axis": "y", "value": -0.35 }
    },
    {
      "check": "penetration",
      "quantity": "depth",
      "status": "pass",
      "origin": "new",
      "entity_ids": ["chair_01", "floor_01"],
      "measured": 0,
      "tolerance": 0.005,
      "unit": "m"
    }
  ]
}
```

| Controllo | `quantity` | Che cosa misura | Da quando |
|---|---|---|---|
| `schema` | `validity` | forma della scena e riferimenti tra oggetti | M0 |
| `bounds` | `overshoot`, `entity_count` | sporgenza da `bounds`, numero di entità rispetto al mandato | M0 |
| `class` | `support_type` | classe nel catalogo e appoggio ammesso per quella classe | M0 |
| `support` | `gap` | distanza dall'appoggio dichiarato | M0 |
| `penetration` | `depth` | profondità di compenetrazione tra due oggetti | M0 |
| `scale` | `height`, `footprint` | dimensioni rispetto al catalogo | M0 |
| `visibility` | `fraction` | quota della sagoma di un oggetto che si vede da una camera, con raggi calcolati sulla CPU | M1 |
| `stability` | da definire | spostamento e rotazione dopo una breve simulazione | M3 |

- `status` vale `pass`, `fail` o `not_applicable`.
- `measured` è arrotondato a 0,01 mm. Vale `null` se la grandezza non esiste, per esempio la distanza da un tavolo che non sta sotto l'oggetto.
- `tolerance` accompagna le distanze, `allowed` gli intervalli ammessi. `detail` spiega in una frase ciò che i numeri non dicono.
- Per `surface` la distanza si misura in verticale e il contatto deve avvenire dall'alto: toccare il tavolo di lato non è un appoggio. Per `attached` conta la distanza minima in qualsiasi direzione.
- Le coppie di oggetti lontani non compaiono tra le compenetrazioni, per non gonfiare il rapporto.
- Se la scena non è valida il rapporto contiene solo `schema` e `state_hash` è `null`.
- `visibility` si controlla solo sugli oggetti indicati dal compito: di solito è normale che qualcosa sia nascosto. La camera è la prima della scena, salvo indicazione diversa; la quota minima è 0,25 (*valore iniziale*). Ciò che è coperto, fuori dall'inquadratura o oltre `far` conta come non visto.
- `visibility` non usa i pixel renderizzati, perché possono cambiare da una GPU all'altra. Un `plane` si vede solo dal lato della normale: così una stanza si può guardare da fuori.

**Che cosa non vede ancora.** Un oggetto appoggiato sul bordo del tavolo, che cadrebbe, risulta appoggiato: lo intercetterà `stability` in M3.

### 5.1 Difetti nuovi e difetti ereditati

Se ogni difetto della scena bloccasse ogni modifica, una scena con due errori non si potrebbe correggere un errore alla volta. Nell'esame di un tentativo ogni controllo ha quindi un'origine:

| `origin` | Significato | Se è `fail` |
|---|---|---|
| `new` | assente nella base, oppure esame completo | blocca |
| `worsened` | già presente, ma peggiorato | blocca |
| `targeted` | il compito doveva risolverlo | blocca |
| `inherited` | già presente e invariato | non blocca, genera un compito |

Un difetto `targeted` non si risolve cancellando l'oggetto: se l'entità sparisce il controllo resta `fail`, a meno che il compito ammetta la rimozione.

`result` riassume l'esito:

- `fail`: almeno un difetto bloccante;
- `pass_with_unknowns`: nessun difetto bloccante, ma almeno un controllo `class` o `scale` non applicabile su un'entità toccata dal compito;
- `pass`: tutto il resto.

---

## 6. CritiqueReport

Lo produce il critic visivo. Riguarda solo ciò che il verificatore non sa misurare.

```json
{
  "schema_version": "0.1",
  "critique_id": "crit_0001",
  "snapshot_id": "snap_0001",
  "author": { "role": "critic", "model_profile_id": "local_main", "prompt_version_id": "critic_001" },
  "verdict": "reject",
  "findings": [
    {
      "aspect": "lighting",
      "severity": "medium",
      "entity_ids": ["chair_01"],
      "view": "cam_main",
      "observation": "Il lato della sedia verso la camera è quasi nero",
      "suggestion": "Aggiungere una luce di riempimento dal lato della camera"
    }
  ]
}
```

- `aspect`: `lighting`, `occlusion`, `composition`, `intent_match`.
- `severity`: `low` (migliorabile), `medium` (difetto evidente), `high` (il compito non è soddisfatto).
- Un rilievo geometrico (oggetto sospeso, compenetrato, fuori scala) non è ammesso dallo schema: spetta al verificatore.
- Ogni rilievo indica una vista. Indica anche le entità, tranne in `intent_match`, dove l'elenco può essere vuoto: un oggetto mancante non ha un ID.
- Un `reject` senza rilievi validi è un'uscita non valida e segue le regole sui guasti (specifica, §4.6).
- Niente ragionamento libero: `observation` e `suggestion` hanno al massimo 200 caratteri.

---

## 7. Decision

Ogni scelta autonoma lascia un record. È ciò che permette di capire a posteriori perché il sistema si è comportato in un certo modo.

```json
{
  "schema_version": "0.1",
  "decision_id": "dec_0001",
  "run_id": "run_0001",
  "task_id": "task_0001",
  "class": "operational",
  "subject": "scene_001",
  "outcome": "task_created",
  "decided_by": "kernel",
  "rule_id": "K1_inherited_defect",
  "evidence": ["ver_0001"],
  "alternatives": [],
  "rationale": "Appoggio di chair_01: distanza 0,35 m, tolleranza 0,005 m"
}
```

- `class`: `operational`, `strategic`, `evolutionary` (specifica, §4).
- `decided_by`: `kernel` oppure un ruolo.
- `rule_id`: obbligatorio se decide il kernel, `null` se decide un ruolo. I codici sono nella specifica: `R` per i tentativi (§4.5), `K` per kernel ed esecuzione (§4.7), `Q` per il miglioramento (§4.8), `P` per le promozioni (§7.4).
- `alternatives`: opzioni scartate. Obbligatorio e non vuoto per le decisioni strategiche.
- `rationale`: massimo 280 caratteri, solo motivazione verificabile.

---

## 8. Registro SQLite

Il database è anche la lavagna condivisa degli agenti. Scrive solo il kernel.

**Il registro degli eventi è l'unica fonte** (ADR-021). Compiti, tentativi, decisioni e transizioni approvate sono viste: non si possono scrivere, quindi non possono divergere. Lo schema in uso è `agent-runtime/src/kernel/schema.sql`:

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS runs (
  run_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('mission','evaluation','dream')),
  started_at TEXT NOT NULL,
  ended_at TEXT,
  end_reason TEXT CHECK (end_reason IN ('completed','budget','unreachable','stopped','error'))
);

-- Livelli approvati, ognuno una volta sola. Gli altri si ricostruiscono applicando i delta.
CREATE TABLE IF NOT EXISTS levels (
  state_hash TEXT PRIMARY KEY,
  level_json TEXT NOT NULL
);

-- Registro in sola aggiunta: è l'unica fonte. active_ms è il tempo di lavoro, pause escluse.
CREATE TABLE IF NOT EXISTS events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL REFERENCES runs(run_id),
  type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  active_ms INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TRIGGER IF NOT EXISTS events_no_update BEFORE UPDATE ON events
BEGIN SELECT RAISE(ABORT, 'events è in sola aggiunta'); END;

CREATE TRIGGER IF NOT EXISTS events_no_delete BEFORE DELETE ON events
BEGIN SELECT RAISE(ABORT, 'events è in sola aggiunta'); END;

-- Tutto il resto è una vista sul registro, quindi non può divergere.
CREATE VIEW IF NOT EXISTS decisions AS
SELECT seq, run_id,
       payload_json ->> '$.decision.decision_id' AS decision_id,
       payload_json ->> '$.decision.task_id' AS task_id,
       payload_json ->> '$.decision.class' AS class,
       payload_json ->> '$.decision.subject' AS subject,
       payload_json ->> '$.decision.outcome' AS outcome,
       payload_json ->> '$.decision.decided_by' AS decided_by,
       payload_json ->> '$.decision.rule_id' AS rule_id,
       payload_json ->> '$.decision.rationale' AS rationale
FROM events WHERE type = 'decision';

CREATE VIEW IF NOT EXISTS tasks AS
SELECT q.run_id,
       q.payload_json ->> '$.task.task_id' AS task_id,
       q.payload_json ->> '$.task.goal' AS goal,
       COALESCE(c.payload_json ->> '$.status', CASE WHEN o.seq IS NULL THEN 'queued' ELSE 'open' END) AS status,
       c.payload_json ->> '$.attempt_id' AS accepted_attempt_id
FROM events q
LEFT JOIN events o ON o.run_id = q.run_id AND o.type = 'task_opened'
  AND o.payload_json ->> '$.task_id' = q.payload_json ->> '$.task.task_id'
LEFT JOIN events c ON c.run_id = q.run_id AND c.type = 'task_closed'
  AND c.payload_json ->> '$.task_id' = q.payload_json ->> '$.task.task_id'
WHERE q.type = 'task_queued';

CREATE VIEW IF NOT EXISTS attempts AS
SELECT p.run_id,
       p.payload_json ->> '$.attempt_id' AS attempt_id,
       p.payload_json ->> '$.task_id' AS task_id,
       p.payload_json ->> '$.delta.author.model_profile_id' AS model_profile_id,
       p.payload_json ->> '$.delta.author.prompt_version_id' AS prompt_version_id,
       p.payload_json -> '$.delta' AS delta_json,
       k.payload_json ->> '$.checked.state_hash' AS result_state_hash,
       k.payload_json ->> '$.checked.evaluation.total' AS total,
       COALESCE(c.payload_json ->> '$.outcome', 'pending') AS outcome,
       c.payload_json ->> '$.rule' AS rule_id
FROM events p
LEFT JOIN events k ON k.run_id = p.run_id AND k.type = 'attempt_checked'
  AND k.payload_json ->> '$.attempt_id' = p.payload_json ->> '$.attempt_id'
LEFT JOIN events c ON c.run_id = p.run_id AND c.type = 'attempt_closed'
  AND c.payload_json ->> '$.attempt_id' = p.payload_json ->> '$.attempt_id'
WHERE p.type = 'attempt_proposed';

-- Solo le transizioni accettate senza riserva entrano nel materiale di studio.
CREATE VIEW IF NOT EXISTS approved_transitions AS
SELECT a.run_id, a.attempt_id, a.task_id, a.delta_json, a.result_state_hash
FROM attempts a
JOIN tasks t ON t.run_id = a.run_id AND t.accepted_attempt_id = a.attempt_id
JOIN runs r ON r.run_id = a.run_id
WHERE r.kind = 'mission' AND t.status = 'accepted';
```

Ogni passo del kernel aggiunge un gruppo di eventi, tutto intero o per niente:

| Evento | Quando |
|---|---|
| `run_started`, `run_paused`, `run_resumed`, `run_ended` | inizio, pausa, ripresa, fine. Il primo e il terzo portano `setup`: regole, verificatore e numero di prove con cui si misura. Se alla ripresa sono cambiati, `run_resumed` porta anche la nuova misura del livello corrente (ADR-034) |
| `decision` | ogni scelta, con il record del §7 |
| `task_queued`, `task_opened`, `task_closed` | vita di un compito |
| `attempt_proposed` | l'Architect ha risposto: si salva subito, prima di misurare |
| `attempt_checked` | delta applicato e misurato |
| `snapshot_taken` | immagini per il Critic, `null` se il renderer non le ha consegnate. I file stanno in `snapshots/<run_id>/<attempt_id>/` |
| `attempt_reviewed` | parere del Critic, `null` se non ha risposto |
| `attempt_closed` | esito del tentativo e motivo |
| `level_updated` | nuova versione approvata |
| `strategy_changed`, `director_answered`, `profile_changed` | cambi di approccio e di modello |

**Ripetizione.** Rileggendo gli eventi si riapplica ogni delta, si rifà ogni scelta e si confronta con ciò che è scritto. Con `--measure` si rifanno anche le misure.

Restano fuori dal materiale di studio le transizioni accettate con riserva e quelle prodotte durante valutazioni e cicli dream, altrimenti `holdout` finirebbe nel training.

### 8.1 Tabelle previste

Si aggiungono quando servono: profili, prompt e misure in M2, conoscenza e valutazioni in M4. Bozza:

```sql
CREATE TABLE model_profiles (
  model_profile_id TEXT PRIMARY KEY,
  model_name TEXT NOT NULL,
  model_file_sha256 TEXT,
  quantization TEXT,
  context_tokens INTEGER,
  runtime TEXT NOT NULL,
  adapter_id TEXT,
  CHECK (runtime = 'mock' OR model_file_sha256 IS NOT NULL)
);

CREATE TABLE prompt_versions (
  prompt_version_id TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  parent_id TEXT REFERENCES prompt_versions(prompt_version_id),
  created_at TEXT NOT NULL
);

CREATE TABLE measurements (
  measurement_id INTEGER PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES runs(run_id),
  attempt_id TEXT,
  phase TEXT NOT NULL,
  duration_ms REAL,
  tokens_in INTEGER,
  tokens_out INTEGER,
  vram_dedicated_mb REAL,
  vram_shared_mb REAL,
  ram_mb REAL,
  measured_at TEXT NOT NULL
);

CREATE TABLE knowledge_items (
  item_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('lesson','skill','check','prompt','adapter')),
  content_json TEXT NOT NULL,
  source_attempts_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('candidate','active','rejected','retired')),
  created_at TEXT NOT NULL
);

CREATE TABLE attempt_knowledge (
  attempt_id TEXT NOT NULL,
  item_id TEXT NOT NULL REFERENCES knowledge_items(item_id),
  PRIMARY KEY (attempt_id, item_id)
);

CREATE TABLE human_reviews (
  review_id TEXT PRIMARY KEY,
  attempt_id TEXT NOT NULL,
  correct INTEGER NOT NULL CHECK (correct IN (0, 1)),
  note TEXT,
  reviewed_at TEXT NOT NULL
);

CREATE TABLE evaluations (
  evaluation_id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL REFERENCES knowledge_items(item_id),
  suite TEXT NOT NULL CHECK (suite IN ('validation','holdout')),
  metric TEXT NOT NULL,
  baseline_config_id TEXT NOT NULL,
  repetitions INTEGER NOT NULL,
  baseline_mean REAL NOT NULL,
  baseline_stddev REAL NOT NULL,
  candidate_mean REAL NOT NULL,
  regressions INTEGER NOT NULL,
  passed INTEGER NOT NULL CHECK (passed IN (0, 1)),
  created_at TEXT NOT NULL
);
```

---

## 9. Mandato

Solo una persona può cambiarlo (ADR-040). I limiti verificabili sono campi, non testo, così li controlla il kernel.

```json
{
  "schema_version": "0.1",
  "mandate_id": "mandate_0001",
  "mission": "Costruisci dieci stanze arredate in modo plausibile, tutte diverse tra loro",
  "targets": { "accepted_scenes": 10 },
  "limits": { "max_entities_per_scene": 40, "primitives_only": true },
  "budget": {
    "wall_clock_minutes": 480,
    "max_tasks": 300,
    "max_attempts_per_task": 4,
    "disk_mb": 20000
  },
  "dream_budget": { "wall_clock_minutes": 120, "max_holdout_runs": 2 },
  "seed": 42
}
```

`targets` è facoltativo e ammette `accepted_scenes` oppure `level_score`, il voto da raggiungere per un livello. Se manca, la missione è aperta e finisce con il budget o quando il Director la dichiara conclusa.

---

## 10. Concept e livello di gioco

Il concept traduce un'idea in pilastri e obiettivi misurabili. `difficulty` indica la quota di tentativi falliti attesa all'inizio e alla fine del livello.

```json
{
  "schema_version": "0.1",
  "concept_id": "concept_rooftops",
  "title": "Tetti al tramonto",
  "pitch": "Attraversa una città sospesa saltando da un tetto all'altro prima che faccia buio.",
  "pillars": [
    "Salti leggibili",
    "Ritmo crescente",
    "Deviazioni che premiano"
  ],
  "mood": "Caldo, luminoso, sereno",
  "difficulty": {
    "start": 0.05,
    "end": 0.45
  },
  "target_time_s": 40,
  "optional_collectibles": 3
}
```

Un livello è una scena più le regole di gioco, che si riferiscono agli oggetti tramite ID:

```json
{
  "player_spawn": [
    0,
    0,
    0
  ],
  "goal_id": "goal_01",
  "hazard_ids": [
    "spikes_01"
  ],
  "collectible_ids": [
    "coin_01"
  ],
  "movers": []
}
```

Il documento completo contiene anche `schema_version`, `level_id`, `concept_id` e `scene`; un esempio è in `contracts/examples/level/`.

- `player_spawn` è il punto in cui poggiano i piedi, su una superficie fissa e fuori dalla corsa delle piattaforme mobili.
- Un oggetto ha un solo ruolo. Quelli senza ruolo sono solidi su cui camminare.
- Una piattaforma mobile (`movers`) va e torna lungo `offset` in `period_s` secondi. Nulla può poggiarci sopra, tranne il giocatore.
- Una piattaforma mobile spinge chi incontra. Chi resta schiacciato perde una vita, come dopo una caduta.
- Dopo una caduta si riparte dall'ultima piattaforma fissa raggiunta, in un punto fuori dalla corsa di quelle mobili.
- Dall'ultimo passaggio, con la telecamera di gioco, il traguardo deve vedersi per almeno un quarto.
- Da ogni superficie fissa raggiungibile si deve poter arrivare al traguardo: altrimenti è un vicolo cieco e il livello è bloccato (specifica, §5.4).
- In v0.1 il giocatore simulato cammina solo su blocchi non ruotati.

---

### 10.1 Partita registrata

Una partita di una persona è l'elenco dei comandi, non dei risultati. Rigiocandola si ritrova tutto il resto, e un file modificato si riconosce.

```json
{"schema_version": "0.1", "record_id": "play_0001", "level_id": "level_three_platforms", "level_hash": "sha256:0000000000000000000000000000000000000000000000000000000000000000", "rules_version": "0.2.0", "inputs": [[0, 0, 0, 30], [1, 0, 0, 45], [1, 0, 1, 12]], "outcome": {"status": "abandoned", "ticks": 87, "deaths": 0, "collected": []}}
```

- `inputs`: direzione `x` e `z`, salto, numero di passi. I comandi sono arrotondati al centesimo **prima** di essere eseguiti.
- `rules_version`: cambia quando una modifica alle regole può far finire diversamente una partita. Le partite con altre regole sono rifiutate.
- Nessun dato di chi gioca. Il file resta sul suo dispositivo finché non lo consegna.

---

## 11. Controllo dichiarativo

Formato con cui gli agenti propongono nuovi controlli in M4. È una bozza: l'elenco dei predicati si fissa all'inizio di quella milestone.

```json
{
  "schema_version": "0.1",
  "check_id": "chair_near_table",
  "applies_to": { "semantic_class": "chair", "requires_class": "table" },
  "predicate": { "type": "max_distance", "to_class": "table", "value": 1.5, "unit": "m" },
  "catches": ["case_0141", "case_0158"]
}
```

I predicati sono un insieme chiuso, implementato nell'engine. Un controllo dichiarativo non può contenere codice, né disattivare o allentare un controllo esistente.

---

## 12. Versionamento

- Finché la versione è `0.x`, una modifica incompatibile aumenta il numero minore e richiede uno script di migrazione delle scene di esempio.
- Ogni schema ha esempi validi e non validi in `contracts/examples/`.
- `contracts/conformance/` contiene la suite che ogni implementazione dell'engine deve superare, web o nativa: 20 scene, ognuna con le modifiche che inseriscono un errore e l'esito atteso. Si rigenera con `npm run conformance:generate`.
- Gli esempi di questo documento sono controllati dai test: se non rispettano gli schemi, i test falliscono.
