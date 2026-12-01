// The client imports this module too, so the limits are defined once.
export const SUBJECT_MAX_LENGTH = 200;
export const DESCRIPTION_MIN_LENGTH = 10;
export const DESCRIPTION_MAX_LENGTH = 2000;
export const IMPORT_MAX_BYTES = 1024 * 1024;

export const CATEGORIES = [
  'account_access',
  'technical_issue',
  'billing_question',
  'feature_request',
  'bug_report',
  'other',
] as const;
export const PRIORITIES = ['urgent', 'high', 'medium', 'low'] as const;
export const STATUSES = [
  'new',
  'in_progress',
  'waiting_customer',
  'resolved',
  'closed',
] as const;
export const SOURCES = ['web_form', 'email', 'api', 'chat', 'phone'] as const;
export const DEVICE_TYPES = ['desktop', 'mobile', 'tablet'] as const;

export type Category = (typeof CATEGORIES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Status = (typeof STATUSES)[number];
export type Source = (typeof SOURCES)[number];
export type DeviceType = (typeof DEVICE_TYPES)[number];

export interface TicketMetadata {
  source?: Source;
  browser?: string;
  device_type?: DeviceType;
}

export interface Classification {
  category: Category;
  priority: Priority;
  confidence: number;
  reasoning: string;
  keywords: string[];
  classified_at: string;
  overridden: boolean;
}

export interface Ticket {
  id: string;
  customer_id: string;
  customer_email: string;
  customer_name: string;
  subject: string;
  description: string;
  category: Category;
  priority: Priority;
  status: Status;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  assigned_to: string | null;
  tags: string[];
  metadata: TicketMetadata;
  classification: Classification | null;
}
