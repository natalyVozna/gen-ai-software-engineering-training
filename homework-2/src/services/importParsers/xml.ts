import { XMLParser } from 'fast-xml-parser';
import { SyntaxValidator, type ValidationError } from 'fast-xml-validator';
import { invalidFile } from './invalidFile';

const ARRAY_PATHS = ['tickets.ticket', 'tickets.ticket.tags.tag'];

const parser = new XMLParser({
  // Values stay strings, so that an id such as 001 is not turned into a number.
  parseTagValue: false,
  // The parser would trim every text part around CDATA; omitEmpty trims instead.
  trimValues: false,
  ignoreDeclaration: true,
  ignorePiTags: true,
  // Without this option numeric references such as &#233; are not decoded.
  htmlEntities: true,
  isArray: (_name, path) => ARRAY_PATHS.includes(String(path)),
});

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// An empty element means that the field is not sent.
function omitEmpty(value: unknown): unknown {
  if (typeof value === 'string') return value.trim() || undefined;
  if (Array.isArray(value)) {
    const items = value.map(omitEmpty).filter((item) => item !== undefined);
    return items.length > 0 ? items : undefined;
  }
  if (isObject(value)) {
    const entries = Object.entries(value)
      .map(([key, child]) => [key, omitEmpty(child)] as const)
      .filter(([, child]) => child !== undefined);
    return entries.length > 0 ? Object.fromEntries(entries) : undefined;
  }
  return value;
}

// <tags><tag>a</tag></tags> becomes ['a']. Any other shape is left to validation.
function toRecord(element: unknown): unknown {
  const record = omitEmpty(element) ?? {};
  if (!isObject(record) || !isObject(record.tags)) return record;
  const { tag, ...rest } = record.tags;
  return Object.keys(rest).length > 0 ? record : { ...record, tags: tag };
}

// The package declares the ValidationError class but does not export it.
function isValidationError(error: unknown): error is ValidationError {
  return error instanceof Error && 'line' in error && 'col' in error;
}

function checkSyntax(text: string): void {
  try {
    SyntaxValidator.validate(text, { multipleRoots: false });
  } catch (error) {
    if (!isValidationError(error)) throw error;
    throw invalidFile(
      `XML is not well-formed: ${error.message} (line ${error.line}, column ${error.col})`,
    );
  }
}

function parseDocument(text: string): unknown {
  try {
    return parser.parse(text);
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    throw invalidFile(`XML cannot be parsed: ${error.message}`);
  }
}

function ticketElements(document: unknown): unknown[] {
  const root = isObject(document) ? document.tickets : undefined;
  if (typeof root === 'string' && !root.trim()) return [];
  if (isObject(root)) {
    const { '#text': text = '', ticket, ...others } = root;
    const hasOnlyTickets =
      !String(text).trim() && Object.keys(others).length === 0;
    if (hasOnlyTickets && Array.isArray(ticket)) return ticket;
  }
  throw invalidFile('XML must be a <tickets> element with <ticket> children');
}

export function parseXml(text: string): unknown[] {
  // Without a DOCTYPE a document cannot declare external or expanding entities.
  if (/<!DOCTYPE/i.test(text)) {
    throw invalidFile('XML with a DOCTYPE declaration is not allowed');
  }
  checkSyntax(text);
  return ticketElements(parseDocument(text)).map(toRecord);
}
