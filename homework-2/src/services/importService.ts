import { isUtf8 } from 'node:buffer';
import { extname } from 'node:path';
import { HttpError } from '../errors/httpError';
import { toErrorDetails } from '../models/errorDetails';
import { createTicketSchema } from '../models/ticketSchemas';
import { parseCsv } from './importParsers/csv';
import { invalidFile } from './importParsers/invalidFile';
import { parseJson } from './importParsers/json';
import { parseXml } from './importParsers/xml';
import type { TicketService } from './ticketService';

// Bounds the size of the error report, which grows with every invalid record.
const MAX_RECORDS = 1000;

const FORMATS = [
  {
    extension: '.csv',
    mimeTypes: ['text/csv', 'application/csv'],
    parse: parseCsv,
  },
  { extension: '.json', mimeTypes: ['application/json'], parse: parseJson },
  {
    extension: '.xml',
    mimeTypes: ['application/xml', 'text/xml'],
    parse: parseXml,
  },
];

export interface ImportFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}

export interface ImportError {
  row: number;
  field: string;
  message: string;
}

export interface ImportSummary {
  total: number;
  successful: number;
  failed: number;
  errors: ImportError[];
}

// The extension decides; the Content-Type is used only for an unknown extension.
function findFormat({ originalname, mimetype }: ImportFile) {
  const extension = extname(originalname).toLowerCase();
  const format =
    FORMATS.find((candidate) => candidate.extension === extension) ??
    FORMATS.find((candidate) =>
      candidate.mimeTypes.includes(mimetype.toLowerCase()),
    );
  if (!format) {
    throw new HttpError(
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      'File must be CSV, JSON or XML',
    );
  }
  return format;
}

// TextDecoder also removes a UTF-8 byte order mark.
function decodeUtf8(content: Buffer): string {
  if (!isUtf8(content)) throw invalidFile('File is not valid UTF-8 text');
  return new TextDecoder().decode(content);
}

export class ImportService {
  constructor(private readonly tickets: TicketService) {}

  // A rejected file creates no tickets: all checks come before the first one.
  import(
    file: ImportFile,
    { autoClassify = false }: { autoClassify?: boolean } = {},
  ): ImportSummary {
    const { parse } = findFormat(file);
    const text = decodeUtf8(file.buffer);
    if (!text.trim()) throw invalidFile('File is empty');
    const records = parse(text);
    if (records.length === 0) throw invalidFile('File contains no tickets');
    if (records.length > MAX_RECORDS) {
      throw invalidFile(
        `File must not contain more than ${MAX_RECORDS} tickets`,
      );
    }

    const errors: ImportError[] = [];
    let successful = 0;
    records.forEach((record, index) => {
      const result = createTicketSchema.safeParse(record);
      if (result.success) {
        this.tickets.create(result.data, { autoClassify, trigger: 'import' });
        successful += 1;
        return;
      }
      for (const detail of toErrorDetails(result.error.issues, 'record')) {
        errors.push({ row: index + 1, ...detail });
      }
    });

    return {
      total: records.length,
      successful,
      failed: records.length - successful,
      errors,
    };
  }
}
