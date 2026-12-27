/** Chiama un ruolo con un tempo massimo e poche ripetizioni (specifica, §4.6). */
export interface CallLimits { timeout_ms: number; retries: number }
export const DEFAULT_LIMITS: CallLimits = { timeout_ms: 120_000, retries: 2 };

export type Answer<T> = { ok: true; value: T } | { ok: false; error: string };

/** `problem` descrive che cosa non va nella risposta, o `null` se è utilizzabile. */
export async function callRole<T>(call: (signal: AbortSignal) => T | Promise<T>, problem: (value: T) => string | null, { timeout_ms, retries }: CallLimits): Promise<Answer<T>> {
  let error = '';
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => { controller.abort(); reject(new Error(`nessuna risposta in ${timeout_ms / 1000} s`)); }, timeout_ms);
    });
    try {
      const value = await Promise.race([Promise.resolve().then(() => call(controller.signal)), timeout]);
      const wrong = problem(value);
      if (wrong === null) return { ok: true, value };
      error = `uscita non valida: ${wrong}`;
    } catch (reason) {
      error = reason instanceof Error ? reason.message : String(reason);
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, error };
}
