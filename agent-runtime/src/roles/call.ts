/** Chiama un ruolo con un tempo massimo e poche ripetizioni (specifica, §4.6). */
export interface CallLimits { timeout_ms: number; retries: number }
export const DEFAULT_LIMITS: CallLimits = { timeout_ms: 120_000, retries: 2 };

export type Answer<T> = { ok: true; value: T } | { ok: false; error: string };

/** La persona ha chiesto una pausa: la chiamata si abbandona, e non conta come una mancata risposta. */
export class Interrupted extends Error {
  constructor() { super('in pausa'); }
}

/** `problem` descrive che cosa non va nella risposta, o `null` se è utilizzabile. */
export async function callRole<T>(call: (signal: AbortSignal) => T | Promise<T>, problem: (value: T) => string | null, { timeout_ms, retries }: CallLimits, pause?: AbortSignal): Promise<Answer<T>> {
  let error = '';
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (pause?.aborted) throw new Interrupted();
    const controller = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    let interrupt = () => {};
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => { controller.abort(); reject(new Error(`nessuna risposta in ${timeout_ms / 1000} s`)); }, timeout_ms);
      // Il ruolo viene avvisato: un modello locale smette di scrivere e libera la scheda grafica.
      interrupt = () => { controller.abort(); reject(new Interrupted()); };
      pause?.addEventListener('abort', interrupt, { once: true });
    });
    try {
      const value = await Promise.race([Promise.resolve().then(() => call(controller.signal)), timeout]);
      const wrong = problem(value);
      if (wrong === null) return { ok: true, value };
      error = `uscita non valida: ${wrong}`;
    } catch (reason) {
      if (pause?.aborted) throw new Interrupted();
      error = reason instanceof Error ? reason.message : String(reason);
    } finally {
      clearTimeout(timer);
      pause?.removeEventListener('abort', interrupt);
    }
  }
  return { ok: false, error };
}
