import { Router } from 'express';
import { HttpError } from '../errors/httpError';
import {
  createTicketSchema,
  ticketFiltersSchema,
  updateTicketSchema,
} from '../models/ticketSchemas';
import type { ImportService } from '../services/importService';
import type { TicketService } from '../services/ticketService';
import { requireContentType } from './requireContentType';
import { FILE_FIELD, uploadFile } from './uploadFile';
import { validate } from './validate';

const requireJson = requireContentType('application/json');
const requireMultipart = requireContentType('multipart/form-data');

export function createTicketRouter(
  service: TicketService,
  importService: ImportService,
) {
  const router = Router();

  router.post('/', requireJson, (req, res) => {
    const input = validate(createTicketSchema, req.body, 'body');
    res.status(201).json(service.create(input));
  });

  router.post('/import', requireMultipart, uploadFile, (req, res) => {
    if (!req.file) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid request body', [
        { field: FILE_FIELD, message: 'A file is required' },
      ]);
    }
    res.json(importService.import(req.file));
  });

  router.get('/', (req, res) => {
    const filters = validate(ticketFiltersSchema, req.query, 'query');
    res.json(service.list(filters));
  });

  router.get('/:id', (req, res) => {
    res.json(service.get(req.params.id));
  });

  router.put<{ id: string }>('/:id', requireJson, (req, res) => {
    const input = validate(updateTicketSchema, req.body, 'body');
    res.json(service.update(req.params.id, input));
  });

  router.delete('/:id', (req, res) => {
    service.delete(req.params.id);
    res.status(204).end();
  });

  return router;
}
