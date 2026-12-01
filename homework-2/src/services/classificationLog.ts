import type { Category, Priority } from '../models/ticket';

export type ClassificationTrigger =
  'create' | 'import' | 'endpoint' | 'override';

export interface ClassificationLogEntry {
  event: 'classification';
  ticket_id: string;
  trigger: ClassificationTrigger;
  category: Category;
  priority: Priority;
  confidence: number;
  keywords: string[];
  previous?: { category: Category; priority: Priority };
  at: string;
}

export class ClassificationLog {
  private readonly journal: ClassificationLogEntry[] = [];

  record(entry: Omit<ClassificationLogEntry, 'event'>): void {
    const logged: ClassificationLogEntry = {
      event: 'classification',
      ...entry,
    };
    this.journal.push(logged);
    console.info(JSON.stringify(logged));
  }

  entries(): readonly ClassificationLogEntry[] {
    return this.journal;
  }
}
