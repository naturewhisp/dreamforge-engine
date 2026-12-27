import { readFileSync } from 'node:fs';
import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';

export const SCHEMA_NAMES = [
  'class_catalog',
  'critique_report',
  'decision',
  'game_concept',
  'level',
  'level_delta',
  'mandate',
  'play_record',
  'scene',
  'scene_delta',
  'snapshot',
  'verification_report',
] as const;

export type SchemaName = (typeof SCHEMA_NAMES)[number];

export interface ContractError {
  /** Puntatore JSON al valore errato; vuoto se riguarda l'intero documento. */
  path: string;
  message: string;
}

const directory = new URL('../../../contracts/schemas/', import.meta.url);
const load = (name: string) => JSON.parse(readFileSync(new URL(`${name}.schema.json`, directory), 'utf8'));

const ajv = new Ajv2020({ allErrors: true, allowUnionTypes: true, discriminator: true });
const schemas = SCHEMA_NAMES.map((name) => [name, load(name)] as const);
ajv.addSchema([load('common'), ...schemas.map(([, schema]) => schema)]);
const validators = new Map<SchemaName, ValidateFunction>(schemas.map(([name, schema]) => [name, ajv.getSchema(schema.$id)!]));

/** Controlla forma e tipi. I riferimenti tra oggetti li controlla `checkScene`. */
export function validateContract(name: SchemaName, value: unknown): ContractError[] {
  const validate = validators.get(name)!;
  if (validate(value)) return [];
  return validate.errors!.map((error) => ({
    path: error.instancePath,
    message: [error.message, ...Object.values(error.params).map((param) => JSON.stringify(param))].join(' '),
  }));
}
