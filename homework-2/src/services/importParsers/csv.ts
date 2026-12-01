import { CsvError, parse } from 'csv-parse/sync';
import { invalidFile } from './invalidFile';

const METADATA_PREFIX = 'metadata_';
const TAG_SEPARATOR = ';';
const MAX_COLUMNS = 50;

function parseRows(text: string): string[][] {
  try {
    return parse(text, { skip_empty_lines: true });
  } catch (error) {
    if (!(error instanceof CsvError)) throw error;
    throw invalidFile(`CSV is not valid: ${error.message}`);
  }
}

function splitTags(value: string): string[] | undefined {
  const tags = value
    .split(TAG_SEPARATOR)
    .map((tag) => tag.trim())
    .filter(Boolean);
  return tags.length > 0 ? tags : undefined;
}

// An empty cell means that the field is not sent.
function toRecord(header: string[], row: string[]) {
  const fields: [string, unknown][] = [];
  const metadata: [string, string][] = [];

  header.forEach((column, index) => {
    const value = row[index]?.trim();
    if (!value) return;
    if (column.startsWith(METADATA_PREFIX)) {
      metadata.push([column.slice(METADATA_PREFIX.length), value]);
    } else {
      fields.push([column, column === 'tags' ? splitTags(value) : value]);
    }
  });

  if (metadata.length > 0) {
    fields.unshift(['metadata', Object.fromEntries(metadata)]);
  }
  return Object.fromEntries(fields);
}

export function parseCsv(text: string): unknown[] {
  const [rawHeader = [], ...rows] = parseRows(text);
  if (rawHeader.length > MAX_COLUMNS) {
    throw invalidFile(`CSV must not have more than ${MAX_COLUMNS} columns`);
  }
  const header = rawHeader.map((column) => column.trim());
  const seen = new Set<string>();
  for (const column of header) {
    if (seen.has(column)) {
      throw invalidFile(`CSV has a duplicate column "${column}"`);
    }
    seen.add(column);
  }
  return rows.map((row) => toRecord(header, row));
}
