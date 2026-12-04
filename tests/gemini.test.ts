import { describe, expect, it } from 'vitest';
import { isModelUnavailable, modelChain } from '../server/src/intel/gemini.ts';

describe('gemini model chain', () => {
  it('defaults to a currently-served model, not a retired one', () => {
    const chain = modelChain({} as NodeJS.ProcessEnv);
    expect(chain[0]).toBe('gemini-3.8-flash');
    expect(chain).not.toContain('gemini-2.5-flash');
    expect(chain.length).toBeGreaterThan(1);
  });

  it('honours GEMINI_MODEL first and de-duplicates the fallbacks', () => {
    const chain = modelChain({
      GEMINI_MODEL: 'gemini-3.5-flash',
      GEMINI_MODEL_FALLBACKS: 'gemini-3.5-flash, gemini-3.5-flash-lite ,',
    } as unknown as NodeJS.ProcessEnv);
    expect(chain).toEqual(['gemini-3.5-flash', 'gemini-3.5-flash-lite']);
  });

  it('treats a retired or region-missing model as "try the next one"', () => {
    expect(isModelUnavailable(new Error('404 Publisher model `projects/p/locations/europe-west1/publishers/google/models/gemini-2.5-flash` was not found or your project does not have access to it'))).toBe(true);
    expect(isModelUnavailable(new Error('NOT_FOUND: model gone'))).toBe(true);
  });

  it('does not swallow quota, auth or network failures', () => {
    expect(isModelUnavailable(new Error('429 Resource has been exhausted'))).toBe(false);
    expect(isModelUnavailable(new Error('403 PERMISSION_DENIED'))).toBe(false);
    expect(isModelUnavailable(new Error('fetch failed'))).toBe(false);
  });
});
