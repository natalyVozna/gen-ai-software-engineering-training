import { Router } from 'express';
import {
  createTicketSchema,
  ticketFiltersSchema,
  updateTicketSchema,
} from '../models/ticketSchemas';
import type { TicketService } from '../services/ticketService';
import { requireJson } from './requireJson';
import { validate } from './validate';

export function createTicketRouter(service: TicketService) {
  const router = Router();

  router.post('/', requireJson, (req, res) => {
    const input = validate(createTicketSchema, req.body, 'body');
    res.status(201).json(service.create(input));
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
