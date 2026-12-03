import { invalidFile } from './invalidFile';

function parseDocument(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    throw invalidFile(`JSON is not valid: ${error.message}`);
  }
}

export function parseJson(text: string): unknown[] {
  const document = parseDocument(text);
  if (!Array.isArray(document)) {
    throw invalidFile('JSON must be an array of tickets');
  }
  return document;
}
