import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'sdk') {
    return { url: pathToFileURL(path.join(here, 'sdk.js')).href, shortCircuit: true };
  }
  if (specifier === 'sdk/db') {
    return { url: pathToFileURL(path.join(here, 'db.js')).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
