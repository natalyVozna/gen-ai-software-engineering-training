import type {
  Category,
  DeviceType,
  Priority,
  Source,
  Status,
} from '../../src/models/ticket';

export const CATEGORY_LABELS: Record<Category, string> = {
  account_access: 'Account access',
  technical_issue: 'Technical issue',
  billing_question: 'Billing question',
  feature_request: 'Feature request',
  bug_report: 'Bug report',
  other: 'Other',
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  urgent: 'Urgent',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const STATUS_LABELS: Record<Status, string> = {
  new: 'New',
  in_progress: 'In progress',
  waiting_customer: 'Waiting on customer',
  resolved: 'Resolved',
  closed: 'Closed',
};

export const SOURCE_LABELS: Record<Source, string> = {
  web_form: 'Web form',
  email: 'Email',
  api: 'API',
  chat: 'Chat',
  phone: 'Phone',
};

export const DEVICE_LABELS: Record<DeviceType, string> = {
  desktop: 'Desktop',
  mobile: 'Mobile',
  tablet: 'Tablet',
};

const dateTime = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export function formatDateTime(value: string) {
  return dateTime.format(new Date(value));
}

const percent = new Intl.NumberFormat(undefined, {
  style: 'percent',
  maximumFractionDigits: 0,
});

export function formatPercent(share: number) {
  return percent.format(share);
}
