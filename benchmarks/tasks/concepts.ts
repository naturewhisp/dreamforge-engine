/** Due concept per gruppo, mai gli stessi: chi studia su un gruppo non deve aver già visto l'altro. */
import type { GameConcept } from '@dreamforge/engine-web';

export type Suite = 'train' | 'validation' | 'holdout';
const concept = (id: string, title: string, pitch: string, pillars: string[], mood: string, [start, end]: [number, number], target_time_s: number, optional_collectibles: number): GameConcept =>
  ({ schema_version: '0.1', concept_id: `concept_${id}`, title, pitch, pillars, mood, difficulty: { start, end }, target_time_s, optional_collectibles });

export const CONCEPTS: Record<Suite, [GameConcept, GameConcept]> = {
  train: [
    concept('faro', 'Il guardiano del faro', 'Raggiungi il faro saltando tra gli scogli prima della tempesta.', ['Salti leggibili', 'Il mare si avvicina'], 'Ventoso, teso', [0, 0.35], 30, 2),
    concept('serra', 'La serra sospesa', 'Attraversa una serra abbandonata passando da un’aiuola all’altra.', ['Calma', 'Deviazioni che premiano'], 'Verde, silenzioso', [0, 0.25], 35, 3),
  ],
  validation: [
    concept('miniera', 'L’ultimo turno', 'Esci dalla miniera saltando tra i carrelli e le impalcature.', ['Ritmo crescente', 'Ostacoli leali'], 'Buio, ambra', [0.05, 0.45], 30, 2),
    concept('biblioteca', 'La biblioteca verticale', 'Riporta un libro al suo posto camminando sopra gli scaffali.', ['Curiosità', 'Poche cadute'], 'Caldo, polveroso', [0, 0.3], 25, 3),
  ],
  holdout: [
    concept('ghiaccio', 'Lastre alla deriva', 'Attraversa la baia saltando tra le lastre di ghiaccio.', ['Salti leggibili', 'Ritmo crescente'], 'Freddo, limpido', [0, 0.4], 30, 2),
    concept('mercato', 'Mercato di notte', 'Consegna un pacco correndo sopra i tendoni del mercato.', ['Velocità', 'Deviazioni che premiano'], 'Colorato, affollato', [0.05, 0.35], 35, 3),
  ],
};
