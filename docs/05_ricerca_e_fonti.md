# Ricerca e fonti

**Data della ricerca:** 2026-12-27

Questo documento raccoglie le prove usate negli altri documenti e indica quanto sono solide.

**Quanto è stato letto**

- **P**: pagina o articolo consultato tramite un riassunto automatico del testo completo.
- **E**: solo abstract o estratti restituiti dalla ricerca.

Nessun articolo è stato letto per intero riga per riga. Prima di basare una scelta costosa su una fonte **E**, conviene aprirla.

---

## 1. Autonomia e cooperazione tra agenti

| ID | Fonte | Che cosa ne ricaviamo | Letto |
|---|---|---|---|
| F1 | [Towards a Science of Scaling Agent Systems](https://arxiv.org/html/2512.08296v3) e [sintesi di Google Research](https://research.google/blog/towards-a-science-of-scaling-agent-systems-when-and-why-agent-systems-work/) | 180 configurazioni. Coordinamento utile nei compiti parallelizzabili (circa +81%), dannoso in quelli sequenziali. Errori amplificati 17,2 volte con agenti indipendenti, 4,4 con coordinamento centrale | E |
| F2 | [Why Do Multi-Agent LLM Systems Fail?](https://arxiv.org/abs/2503.13657v3) | 14 modi di fallire in tre gruppi: progettazione, disallineamento tra agenti, verifica | E |
| F3 | [PatchBoard](https://arxiv.org/pdf/2605.29313v1) | Modifiche JSON validate da un kernel: 84,6% di successi contro 61,6% e 30,8% su 630 episodi. Token per successo: 45.500 contro 64.200 e 368.300. Accetta però il 43% delle affermazioni false ben formate. Un solo modello provato, confronti configurati dagli autori | P |
| F4 | [LLM-Based Multi-Agent Blackboard System](https://arxiv.org/pdf/2510.01285) | La lavagna supera schemi con controllore rigido nella ricerca di dati, con miglioramenti relativi tra 13% e 57% | E |
| F8 | [More Debate, Same Evidence](https://arxiv.org/pdf/2608.00243) e [Humans Correct Their Judgments Through Debate](https://arxiv.org/pdf/2610.28539) | Gruppi con lo stesso modello hanno errori correlati e tendono al conformismo. Il dibattito può spostare la decisione senza aggiungere prove indipendenti | E |
| F14 | [Levels of Autonomy for AI Agents](https://arxiv.org/abs/2506.12469) | Cinque livelli definiti dal ruolo della persona | E |

## 2. Scene 3D, verifica e giudizio visivo

| ID | Fonte | Che cosa ne ricaviamo | Letto |
|---|---|---|---|
| F5 | [SAGE](https://arxiv.org/html/2602.10116v1) (CVPR 2026) | Stabilità: 80,3% senza critic, 84,1% solo visivo, 99,6% solo fisico, 100% con entrambi, che ottengono anche i punteggi visivi migliori. Usa modelli e hardware molto più grandi dei nostri | P |
| F6 | [SceneCritic](https://arxiv.org/html/2604.13035v1) | Valutatore simbolico più vicino alle persone dei VLM, il cui accordo scende al 47,06% nelle scene complesse. Punteggi VLM variabili con vista e ripetizione | E |
| F7 | [Code4Scene](https://arxiv.org/pdf/2609.36777) | **Prova contraria:** un valutatore VLM ben calibrato concorda con le preferenze umane nell'86,9% delle coppie | E |
| F21 | [Panoramica dei motori 3D per agenti](https://voyager.so/blog/best-3d-engines-for-ai-agents), [MCP in Blender, Unreal e Godot](https://3dxdev.com/mcp-is-now-in-blender-unreal-and-godot-what-that-means/), [Zender](https://github.com/ankitc1010/zender), [Sculta](https://www.opensourcealternatives.to/item/sculta) | Il settore è affollato: Blender ha un server MCP ufficiale ed esistono motori headless per agenti | E, fonti secondarie |

## 3. Miglioramento autonomo e rischi

| ID | Fonte | Che cosa ne ricaviamo | Letto |
|---|---|---|---|
| F9 | [RewardHackingAgents](https://arxiv.org/html/2603.11337v1) | Studia agenti che sviluppano modelli: manipolazione del valutatore e fuga di dati di test sono modi di barare misurabili, da impedire con la struttura | E |
| F10 | [Your Agent May Misevolve](https://arxiv.org/pdf/2509.26354) | L'auto-addestramento può ridurre la sicurezza del modello anche con dati innocui | E |
| F11 | [Adversarial Hacker-Fixer Loops](https://arxiv.org/pdf/2606.08960) | Attacco e correzione alternati: successo degli attacchi dal 62% a 0% su KernelBench, su un insieme di attacchi tenuto separato | E |
| F12 | [GEPA](https://arxiv.org/abs/2507.19457v2) (ICLR 2026) | Evoluzione dei prompt: in media +6% sull'apprendimento per rinforzo in sei compiti, fino a 35 volte meno prove | E |
| F13 | [MemDream](https://arxiv.org/html/2609.34545) e [MindMemOS](https://arxiv.org/pdf/2608.12428) | Consolidamento offline della memoria con agenti dedicati, anche in prodotti commerciali | E |

## 4. Modelli e piattaforma

| ID | Fonte | Che cosa ne ricaviamo | Letto |
|---|---|---|---|
| F15 | [Gemma 4, panoramica](https://ai.google.dev/gemma/docs/core) e [scheda del modello](https://ai.google.dev/gemma/docs/core/model_card_4) | Cinque taglie: E2B, E4B, 12B, 26B A4B, 31B, tutte con immagini. A 4 bit i pesi sono circa 6,7 GB per la 12B e 4,5 GB per la E4B, contesto escluso | E |
| F22 | [Modelli per 12 GB, ForgePC](https://forgepc.co.uk/picks/best-local-llms-for-12gb-vram-2026) e [PCSP](https://pcserverandparts.com/news/best-local-ai-models-2026/) | File reali della 12B tra 7,1 e 8 GB, circa 8,3 GB con contesto 32k e visione. Qwen 3.5 9B circa 6,6 GB | E, fonti commerciali |
| F16 | [Rapier: determinismo in JavaScript](https://rapier.rs/docs/user_guides/javascript/determinism) e [in Rust](https://www.rapier.rs/docs/user_guides/rust/determinism) | Determinismo tra piattaforme con pacchetto o opzione dedicati. Seno e coseno di JavaScript non lo garantiscono | E |
| F17 | [llama.cpp server](https://sources.debian.org/src/llama.cpp/6641%2Bdfsg-3/tools/server/README.md), segnalazioni [19466](https://github.com/ggml-org/llama.cpp/issues/19466) e [21690](https://github.com/ggml-org/llama.cpp/issues/21690) | Supporta immagini e JSON vincolato. Segnalati problemi con cache e modelli visivi e con la RAM di Gemma 4. Stato attuale non verificato | E |
| F18 | [Forum NVIDIA su WDDM](https://forums.developer.nvidia.com/t/gpu-memory-usage-shows-n-a/169140) e [nota Microsoft sui contatori](https://learn.microsoft.com/en-us/troubleshoot/windows-client/performance/gpu-process-memory-counters-report-wrong-value) | Memoria per processo non disponibile in `nvidia-smi`. Contatori di Windows imprecisi su alcune versioni | E |
| F25 | [Scheda di Gemma 4](https://ai.google.dev/gemma/docs/core/model_card_4) e [Gemma con llama.cpp](https://ai.google.dev/gemma/docs/integrations/llamacpp) | Audio fino a 30 secondi, solo su E2B, E4B e 12B. Video fino a 60 secondi, a un fotogramma al secondo. Google dichiara funzionanti immagini, audio e video in `llama.cpp`; la [pagina di `llama.cpp`](https://github.com/ggml-org/llama.cpp/blob/master/docs/multimodal.md) consultata non elenca però la 12B: da provare | E |
| F26 | [Synthetic Physics as Supervision, ICML 2026](https://icml.cc/virtual/2026/72626) | Qwen3-VL-30B addestrato su 14.597 scene simulate: da 40,7% a 47,6% su PhysBench, 27 sottoprove migliorate su 39 | E, solo riassunto |
| F27 | Hassabis sui modelli del mondo, [riassunto di un'intervista](https://www.humanoidsdaily.com/news/deepmind-ceo-demis-hassabis-world-models-and-infinite-training-loops-are-the-keys-to-agi); [Genie 4](https://www.marktechpost.com/2026/10/28/google-deepmind-genie-4-world-model/) | Genie genera i mondi, SIMA ci impara dentro. Genie 4, ottobre 2026: solo sui server di Google, sessioni di pochi minuti, scene coerenti fino a circa due | E, fonti secondarie |
| F28 | [Do Vision-Language Models Understand Human Engagement in Games?](https://arxiv.org/abs/2603.18480), EMNLP 2026 | Nove sparatutto, tre modelli. Senza esempi 57% contro il 67% della risposta più comune; con esempi dello stesso gioco 71% e 75%. Gli esempi vengono dagli errori sullo stesso gioco, quindi non dimostra che funzioni su giochi mai visti | E |
| F29 | [Large language models can predict results of social science experiments](https://www.gsb.stanford.edu/faculty-research/publications/large-language-models-can-predict-results-social-science-experiments), Nature 2026 | 70 esperimenti, 469 effetti, 119.330 persone. Accuratezza simile alle previsioni umane messe insieme, effetti sovrastimati | E, solo riassunto |
| F30 | [Intenzione d'acquisto con consumatori simulati](https://arxiv.org/abs/2510.08338) e [analisi critica](https://www.popularai.org/p/synthetic-consumers-ai-market-research) | Circa 90% della correlazione massima ottenibile su 9.300 risposte; una variante della domanda scende a circa 50%. Misura intenzioni, non acquisti | E |
| F31 | [miniPXI](https://dl.acm.org/doi/10.1145/3549507) | Undici domande, una per dimensione dell'esperienza di gioco, sviluppate con 15 esperti e 628 giocatori | E |
| F32 | [Limiti dei rispondenti sintetici](https://blog.pebblous.ai/blog/ai-synthetic-consumers-quality/en/) | Riporta uno studio su gemelli digitali: correlazione media 0,20 con la persona vera, su 19 studi | E, fonte secondaria |
| F33 | [World Models](https://worldmodels.github.io), Ha e Schmidhuber, 2018 | Un agente si allena nel sogno generato dalla sua rete e poi gioca davvero. Con un sogno troppo prevedibile ne sfrutta i difetti: 2.086 punti nel sogno, 193 nel gioco | E |
| F34 | [The overfitted brain](https://pmc.ncbi.nlm.nih.gov/articles/PMC8134940), Hoel, 2021 | Ipotesi: i sogni sono strani perché servono a generalizzare. Propone esperimenti, non la dimostra | E, solo riassunto |
| F35 | [Il ruolo dell'esperienza nel ripasso ippocampale](https://pmc.ncbi.nlm.nih.gov/articles/PMC10710481/), Nature Communications 2023 | Quattro ratti: nel sonno si ripassa di più ciò che è stato ripassato da svegli, che dipende da novità e durata; il familiare si ripassa meno | E |
| F36 | [Game-Creation-Agents](https://arxiv.org/pdf/2610.16776), Tencent, 2026 | Otto agenti, ognuno autore di un solo tipo di documento, dal design al critico. Meglio del concorrente in quattro aspetti su cinque; 61% di preferenze da 10 persone, 141 confronti decisi. Solo giochi 2D | E |
| F37 | [Serendipity by Design](https://arxiv.org/html/2603.19087), 2026 | Ispirarsi a un altro campo aumenta l'originalità delle persone (2,57 contro 2,93). Per i modelli migliori aiuta solo se il campo è lontano. Una sola idea per volta, senza iterare | E |
| F38 | [Design Fixation in Generative AI](https://arxiv.org/html/2502.05870v1), 2025 | Anche i modelli restano fissati su soluzioni familiari, con meno varietà | E, solo riassunto |
| F39 | [Mining Player Experience Trends](https://users.aalto.fi/~hamalap5/publications/CHI2026_player_experience.pdf), CHI 2026 | 152.143 recensioni lette da un modello, con accordo simile a quello tra due persone, comunque moderato. Gioia, padronanza e noia seguono il voto | E |
| F40 | [When Does Fine-Tuning Overtake Prompting?](https://arxiv.org/pdf/2612.05231), NeurIPS 2026 | 17 compiti ristretti, Qwen3 da 0,6 a 4 miliardi: LoRA supera gli esempi nel prompt da circa 50 esempi. Evolvere il prompt sopra un LoRA peggiora | E |
| F41 | [AgentStream](https://arxiv.org/pdf/2608.00155), 2026 | Cinque metodi di auto-miglioramento su tre modelli: utili ai più capaci, quasi mai al più debole | E |
| F42 | [Are Self-Evolving Agents Continual Learners?](https://arxiv.org/html/2610.25858v1), 2026 | Prompt e memoria condivisi fanno interferire i compiti. Nessun metodo impara cose nuove e conserva bene le vecchie | E |
| F43 | [Governance Gaps in Agent Interoperability Protocols](https://arxiv.org/pdf/2606.31498) e [stato di A2A](https://www.getmaxim.ai/articles/what-is-the-a2a-protocol-how-agent-to-agent-communication-works/), 2026 | A2A 1.0.1 di maggio 2026, nella Agentic AI Foundation da agosto. Dice chi può svolgere un compito, non con quali regole | E, solo riassunto |
| F44 | [Doc-to-LoRA](https://arxiv.org/pdf/2602.15902), 2026 | Una rete ausiliaria genera un adattatore da un documento in un solo passaggio, dopo un addestramento iniziale | E, solo riassunto |
| F45 | [READ: Interpretable Agentic Operations for Document Retrieval](https://arxiv.org/pdf/2608.06305), 2026 | Server MCP di sola lettura su Markdown. 51 domande su un solo documento: agente 58,8%, ricerca per parole 51,0%, per somiglianza 15,7%. La differenza tra i primi due non è significativa | E |
| F46 | [Memory Transfer Learning](https://arxiv.org/pdf/2604.14004), 2026 | Agenti di programmazione che riusano esperienze di altri campi: 52,3% senza, 53,4% con le azioni grezze, 56,0% con le lezioni. Quasi tutto il guadagno viene dal modo di lavorare, non dalle soluzioni | E |
| F47 | [When Continual Learning Moves to Memory](https://arxiv.org/html/2604.27003v1), 2026 | Le esperienze grezze peggiorano i compiti nuovi, quelle astratte aiutano. I danni colpiscono i casi difficili | E, solo riassunto |
| F48 | [GUI Agents for Continual Game Generation](https://arxiv.org/html/2605.28258v2), 2026 | 20 giochi nel browser, tre agenti, tre persone. Entro venti tentativi gli agenti superano il 72-82% dei livelli, le persone il 92%. Nella seconda versione, 200 giochi: con un agente che gioca e uno che corregge si soddisfa il 66,8% dei requisiti, contro il 29,7% di chi genera e basta. Senza il giocatore si passa da 72,3 a 58,7. I totali di due tabelle non coincidono | P |
| F49 | [Gym-Anything-RT](https://arxiv.org/pdf/2610.37567), 2026 | Gli agenti che vedono spesso impiegano più di dieci secondi per scegliere un'azione | E, solo riassunto |
| F50 | [Cua Driver](https://github.com/trycua/cua/blob/main/libs/cua-driver/README.md), letto il 2026-12-30 | Comanda programmi su Windows, macOS e Linux in secondo piano, via MCP. Licenza MIT | P, solo README |
| F51 | [Game-Theoretic Statistics and Safe Anytime-Valid Inference](https://arxiv.org/abs/2210.01948), Statistical Science 2023 | Le prove espresse come scommesse restano valide guardando di continuo e fermandosi quando si vuole | E, solo riassunto |
| F52 | [E-detectors](https://arxiv.org/abs/2203.03532), 2023 | Le stesse scommesse, fatte ripartire, si accorgono quando qualcosa cambia nel tempo, con una frequenza nota di falsi allarmi | E, solo riassunto |
| F53 | [E-values for Adaptive Clinical Trials](https://arxiv.org/html/2602.06379v1), 2026 | Con 20 sguardi intermedi le statistiche solite sbagliano il 13-15% delle volte invece del 2,5%. Le scommesse no, ma riconoscono meno effetti veri: 72% contro 86% | E, in parte |
| F54 | [Who Grades the Grader?](https://arxiv.org/html/2607.12790), 2026 | Un sistema che migliora il proprio metro senza casi noti finisce per promuovere tutto. Bastano pochi casi con risposta nota, che non può toccare. Il risultato finale non rivela che il metro è rotto. Tre ripetizioni | E, in parte |
| F55 | [The Evaluator Dilemma](https://people.csail.mit.edu/ychenliu/evaluator-dilemma/), 2 novembre 2026 | Otto sistemi che si migliorano da soli riesaminati: in nessuno il valutatore interno era una buona prova del progresso. Ogni problema è stato trovato da un controllo esterno. Articolo di blog, non sottoposto a revisione | E |
| F56 | [How Many Instructions Can LLMs Follow at Once?](https://arxiv.org/html/2507.11538v1), 2025 | Istruzioni semplici, da 10 a 500 insieme. A 50 i modelli piccoli ne rispettano dal 54 al 78%, i migliori quasi tutte. Conviene mettere per prime le più importanti | E |
| F57 | [LLMs Can Follow Instructions, But Not Many at Once](https://arxiv.org/pdf/2608.12426), 2026 | Rispettarle **tutte** diventa improbabile oltre 5-6 vincoli insieme; per 12 modelli su 15 la soglia è tra 2 e 4. Non aiuta scegliere quali combinare, aiuta averne di più affidabili | E, in parte |
| F58 | [Evaluating AGENTS.md](https://arxiv.org/html/2602.11988), 2026 | I file di istruzioni scritti da un modello non migliorano i risultati e costano circa il 20% in più; quelli scritti da persone vanno un po' meglio. Gli agenti le istruzioni le seguono: il problema sono quelle inutili | E, in parte |
| F59 | [ISO/IEC/IEEE 29148, riassunta in ImReq](https://arxiv.org/pdf/2611.36969), 2026, e [guida INCOSE](https://www.incose.org/docs/default-source/working-groups/requirements-wg/guidetowritingrequirements/incose_rwg_gtwr_v4_summary_sheet.pdf), 2023 | Un requisito ben scritto è necessario, dice una cosa sola, si intende in un modo solo e si può verificare | E, solo sintesi |
| F60 | [Evolutionary Game Design](https://human-competitive.org/sites/default/files/browne-text.txt), Browne, 2010-2012, e [Yavalath](https://content.iospress.com/articles/icga-journal/icg35103) | Ludi incrocia regole di giochi da tavolo, le gioca contro sé stesso e scarta circa il 98% dei candidati. Yavalath è stato pubblicato ed era 99° su più di 4.300 giochi astratti | P la prima, E la seconda |
| F61 | [GAVEL](https://arxiv.org/html/2407.09388v2), NeurIPS 2024 | Un modello linguistico modifica le regole di oltre 1.000 giochi. 185 varianti, 130 accettabili; 62 in zone senza giochi noti, 29 accettabili. Alcune regole non vengono mai usate. I voti sono il minimo: per scegliere servono esperti | P |
| F62 | [MORTAR](https://www.raillab.org/publication/nasir-2026-mortar/nasir-2026-mortar.pdf), GECCO 2026 | Cinque giocatori di forza nota provano ogni gioco: conta quanto la classifica rispetta la forza. 14 persone, tre confronti: due volte d'accordo con il voto, una no | P |
| F63 | [CreativeGame](https://arxiv.org/pdf/2604.19926), 2026 | La meccanica si scrive prima del codice e si confronta con un archivio. Il voto di creatività del modello si ferma quasi sempre a 7 su 10 e non è mai stato confrontato con persone | P |
| F64 | [CEGame-Bench](https://arxiv.org/pdf/2610.26098) e [GameCraft-Bench](https://tongxuluo.github.io/gamecraft-bench-website), 2026 | Giochi interi su cinque motori: 16% arriva al finale, 4% risolto del tutto, e gli agenti giocano poco ciò che fanno. Su 140 giochi in Godot il migliore arriva al 41% | P la prima, in parte; E la seconda |
| F65 | [RSIGame](https://arxiv.org/pdf/2609.39045), 2026 | Ciclo prova, diagnosi, correzione, e versione migliore conservata: da 50,3 a 64,5 su 100. Circa 2.000 miglioramenti verificati addestrano un modello da 27 miliardi. Non misura originalità né coinvolgimento; i voti li dà un modello | P, in parte |
| F66 | [PlayCraft](https://arxiv.org/pdf/2611.26624), 2026 | Misura il coinvolgimento come quanto un agente migliora tra le prime e le ultime di dieci partite. Dieci giochi Three.js, risultati alterni da gioco a gioco, nessuna persona | P |
| F67 | [Code World Models for General Game Playing](https://arxiv.org/abs/2510.04542), ICLR 2026 | Il modello traduce le regole in un simulatore eseguibile e una ricerca ci gioca sopra. Dieci giochi a turni, quattro nuovi: pareggia o batte Gemini 2.5 Pro in nove | E, solo riassunto |
| F68 | [Game Code World Model in modelli piccoli](https://arxiv.org/pdf/2605.24375), 2026 | Un modello da 3 miliardi, addestrato a scrivere simulatori di giochi, passa dal 47,3% al 53,2% delle verifiche; GPT-4o arriva al 66,7%. Male i giochi con informazioni nascoste | P |
| F69 | Visti solo nei risultati, da aprire se servono: [AutoUE](https://arxiv.org/pdf/2603.07106), [RPGAgent](https://doi.org/10.1145/3772318.3790326), [Automatic Game Design via Mechanic Generation](https://arxiv.org/pdf/1908.01420), [Coding Agent Is Good As World Simulator](https://arxiv.org/abs/2605.14398), [Executable World Models for ARC-AGI-3](https://arxiv.org/html/2605.05138), [PoE-World](https://arxiv.org/pdf/2505.10819v4), [GameASG-Bench](https://arxiv.org/pdf/2609.21293), [elenco curato](https://github.com/Scriptwonder/awesome-game-gen) | Nessuna conclusione si appoggia su questi | solo titolo o estratto |
| F70 | [SkillsBench](https://arxiv.org/html/2602.12670v1), 2026, poi a [NeurIPS 2026](https://neurips.cc/virtual/2026/poster/139353) | 84 compiti, 7 configurazioni, tre condizioni. Skill curate: +16,2 punti in media, ma 16 compiti peggiorano. Una skill +17,8, due o tre +18,6, quattro o più +5,9; quelle complete -2,9 (pochi casi). Haiku 4.5 con skill 27,7%, Opus 4.5 senza 22,0%. Scritte dal modello stesso: nessun guadagno. Solo compiti da terminale | P, in parte |
| F71 | [Skill∞](https://arxiv.org/pdf/2610.35434), 2026 | Skill affinate con prove ripetute: 60,7%, contro 56,4% di quelle scritte da persone e 45,5% senza | E |
| F72 | Skill pubbliche e sicurezza: [31.132 esaminate](https://truvocyber.com/blog/mcp-security-agent-skills) (riassume arXiv 2601.10338), [98.380 esaminate](https://arxiv.org/html/2602.06547v1/), [nota della Cloud Security Alliance](https://labs.cloudsecurityalliance.org/research/csa-research-note-ai-skill-supply-chain-attacks-20260624-csa/), 2026 | 26,1% con almeno una vulnerabilità, di più se contengono programmi; 157 dannose confermate nel secondo studio; oltre 1.184 in un solo mercato. I numeri cambiano molto con il metodo | E, la prima è una fonte secondaria |
| F73 | [Troppi strumenti MCP](https://albato.com/blog/publications/embedded-mcp-context-bloat-hallucinations), 2026 | Ogni strumento descritto occupa 200-500 token. Con 20 strumenti un modello piccolo sbaglia una chiamata su 20, con 107 si perde. Riporta misure di altri | E, fonte secondaria |
| F74 | [SkillGuard](https://arxiv.org/abs/2606.03024) e [Skills as Verifiable Artifacts](https://arxiv.org/html/2605.00424v2), 2026 | Una skill è codice non fidato finché non è verificata; i permessi si applicano fuori dalla skill, negando tutto ciò che non è concesso | E, solo riassunto |
| F75 | [Formato Agent Skills](https://agentskills.io/specification) e [dove le cercano i vari strumenti](https://prata0x.com/ai-ops/skill-md-across-agent-clis/), 2026 | `SKILL.md` con nome e descrizione; il testo si legge solo quando serve; `allowed-tools` è sperimentale. Claude Code legge `.claude/skills/`, Codex e altri `.agents/skills/` | P la prima, E la seconda |
| F19 | [Specifica MCP](https://modelcontextprotocol.io/specification/) e [riepilogo delle novità 2026-07-28](https://github.com/microsoft/mcp-for-beginners/blob/main/01-CoreConcepts/mcp-2026-07-28.md) | Protocollo senza sessioni né handshake. Sampling, Roots e Logging deprecati | P la prima, E la seconda |
| F20 | [Annuncio A2A 1.0](https://raw.githubusercontent.com/a2aproject/A2A/main/docs/announcing-1.0.md) | Prima versione stabile, con Agent Card firmate | E |

---

## 5. Progetti dello stesso autore

Misure e metodi già provati, letti il 2026-12-27. Sono prove dirette, ma di una sola persona e di una sola macchina.

| ID | Fonte | Che cosa ne ricaviamo | Letto |
|---|---|---|---|
| F23 | Aura, commit `53c1dda`: [misure su RTX 3060, §12](https://github.com/naturewhisp/aura/blob/53c1ddaea735dc594e01f20d501de44a15421567/docs/phase6/HARDWARE_COMPATIBILITY_MATRIX.md) e [regole di avvio, §4.3 e §6](https://github.com/naturewhisp/aura/blob/53c1ddaea735dc594e01f20d501de44a15421567/AGENTS.md) | Memoria e velocità di Gemma 4 12B ed E4B su 12 GB, scarto di E4B QAT Q4_0, gestione di `llama-server` su Windows. Una sessione per configurazione, senza immagini | P |
| F24 | Cymatica, commit `352c5bf`: [vie d'uscita](https://github.com/naturewhisp/cymatica/blob/352c5bfffb0051636628765acdf18e39208a2b53/tools/escape_routes/README.md), [tempo di reazione](https://github.com/naturewhisp/cymatica/blob/352c5bfffb0051636628765acdf18e39208a2b53/docs/research/M3_5_Reaction_Time.md), [prova di giocabilità](https://github.com/naturewhisp/cymatica/blob/352c5bfffb0051636628765acdf18e39208a2b53/docs/M3_0_Decisions_Proposal.md) | Ricerca all'indietro dalla fine del livello, scala di difficoltà in secondi concessi (proposta, non validata), prova con soglie fissate prima | P |

---

## 6. Dove le prove sono deboli

- **Hardware diverso.** Quasi tutti gli studi usano modelli molto più grandi di quelli che stanno in 12 GB. I miglioramenti riportati potrebbero non ripetersi.
- **Autonomia prolungata in locale.** Non abbiamo trovato studi su squadre di agenti 3D che lavorano per ore su una sola GPU consumer. La ricerca non era sistematica: potrebbero esistere.
- **Tempi del ciclo.** L'idea che l'inferenza domini sul rendering è un ragionamento nostro. Va misurata.
- **Scelta dei modelli.** Le indicazioni vengono da siti commerciali e cambiano di mese in mese.

## 7. Quando aggiornare

Rivedere F15, F17, F19, F22 e F25 all'inizio di M2. Gli altri documenti citano solo le sigle, quindi basta correggere qui il collegamento e controllare i punti che citano la fonte.
