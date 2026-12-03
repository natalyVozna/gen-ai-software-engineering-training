import type { Category, Classification, Priority } from '../models/ticket';

export type ClassificationResult = Pick<
  Classification,
  'category' | 'priority' | 'confidence' | 'reasoning' | 'keywords'
>;

type MatchedCategory = Exclude<Category, 'other'>;
type MatchedPriority = Exclude<Priority, 'medium'>;

// One keyword is a group of spellings: any number of them counts once.
interface Rule<Label> {
  label: Label;
  keyword: string;
  variants: string[];
}

function rules<Label>(
  label: Label,
  groups: Record<string, string[]>,
): Rule<Label>[] {
  return Object.entries(groups).map(([keyword, variants]) => ({
    label,
    keyword,
    variants,
  }));
}

// The order of the categories breaks ties: the more specific one comes first.
const CATEGORY_ORDER: MatchedCategory[] = [
  'account_access',
  'billing_question',
  'bug_report',
  'technical_issue',
  'feature_request',
];

const CATEGORY_RULES = [
  ...rules<MatchedCategory>('account_access', {
    login: ['login', 'logins', 'log in', 'logging in', 'logged in'],
    'sign in': ['sign in', 'sign-in', 'signin', 'signing in', 'signed in'],
    password: ['password', 'passwords'],
    '2fa': ['2fa', 'two-factor'],
    'locked out': ['locked out', 'lock out', 'lockout'],
    'verification code': ['verification code', 'verification codes'],
    "can't access": ["can't access", 'cannot access'],
  }),
  ...rules<MatchedCategory>('billing_question', {
    payment: ['payment', 'payments'],
    invoice: ['invoice', 'invoices', 'invoiced'],
    refund: ['refund', 'refunds', 'refunded'],
    charged: ['charged', 'charge', 'charges'],
    billing: ['billing'],
    subscription: ['subscription', 'subscriptions'],
    receipt: ['receipt', 'receipts'],
    'credit card': ['credit card', 'credit cards'],
  }),
  ...rules<MatchedCategory>('bug_report', {
    bug: ['bug', 'bugs'],
    defect: ['defect', 'defects'],
    'steps to reproduce': ['steps to reproduce'],
    'to reproduce': ['to reproduce'],
    reproducible: ['reproducible'],
    'expected result': ['expected result', 'expected results'],
    'actual result': ['actual result', 'actual results'],
    regression: ['regression', 'regressions'],
  }),
  ...rules<MatchedCategory>('technical_issue', {
    error: ['error', 'errors'],
    crash: ['crash', 'crashes', 'crashed', 'crashing'],
    'not working': ['not working', "doesn't work", 'does not work'],
    timeout: ['timeout', 'timeouts', 'timed out', 'times out'],
    fail: ['fail', 'fails', 'failed', 'failing'],
    broken: ['broken'],
    freeze: ['freeze', 'freezes', 'freezing', 'frozen'],
  }),
  ...rules<MatchedCategory>('feature_request', {
    feature: ['feature', 'features'],
    enhancement: ['enhancement', 'enhancements'],
    suggestion: [
      'suggestion',
      'suggestions',
      'suggest',
      'suggests',
      'suggested',
    ],
    'would be nice': ['would be nice'],
    'please add': ['please add'],
    'add support': ['add support'],
  }),
];

// Listed from the highest priority to the lowest.
const PRIORITY_ORDER: MatchedPriority[] = ['urgent', 'high', 'low'];

const PRIORITY_RULES = [
  ...rules<MatchedPriority>('urgent', {
    "can't access": ["can't access", 'cannot access'],
    critical: ['critical'],
    'production down': ['production down', 'production is down'],
    security: ['security'],
  }),
  ...rules<MatchedPriority>('high', {
    important: ['important'],
    blocking: ['blocking', 'blocker', 'blockers'],
    asap: ['asap'],
  }),
  ...rules<MatchedPriority>('low', {
    minor: ['minor'],
    cosmetic: ['cosmetic'],
    suggestion: ['suggestion', 'suggestions'],
  }),
];

const SUBJECT_WEIGHT = 2;
const DESCRIPTION_WEIGHT = 1;
const NO_MATCH_CONFIDENCE = 0.2;
const MAX_CONFIDENCE = 0.95;

interface Match<Label> {
  label: Label;
  keyword: string;
  weight: number;
  position: number;
}

// Longer phrases go first and claim their text, so one fragment is one match.
function findInText<Label>(text: string, ruleList: Rule<Label>[]) {
  const phrases = ruleList
    .flatMap((rule) => rule.variants.map((variant) => ({ rule, variant })))
    .sort((a, b) => b.variant.length - a.variant.length);
  const claimed: { start: number; end: number }[] = [];
  const found: { rule: Rule<Label>; start: number }[] = [];

  for (const { rule, variant } of phrases) {
    const pattern = new RegExp(`(?<![a-z0-9])${variant}(?![a-z0-9])`, 'g');
    for (const { index: start } of text.matchAll(pattern)) {
      const end = start + variant.length;
      if (claimed.some((span) => start < span.end && end > span.start)) {
        continue;
      }
      claimed.push({ start, end });
      found.push({ rule, start });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

// Each keyword is returned once, in order of appearance, with its best weight.
function findKeywords<Label>(
  subject: string,
  description: string,
  ruleList: Rule<Label>[],
): Match<Label>[] {
  const parts = [
    { text: subject, weight: SUBJECT_WEIGHT, offset: 0 },
    {
      text: description,
      weight: DESCRIPTION_WEIGHT,
      offset: subject.length + 1,
    },
  ];
  const matches = new Map<Rule<Label>, Match<Label>>();
  // The subject comes first, so the first match of a keyword has the best weight.
  for (const { text, weight, offset } of parts) {
    for (const { rule, start } of findInText(text, ruleList)) {
      if (matches.has(rule)) continue;
      const { label, keyword } = rule;
      matches.set(rule, { label, keyword, weight, position: offset + start });
    }
  }
  return [...matches.values()].sort((a, b) => a.position - b.position);
}

function quoted(matches: { keyword: string }[]) {
  return matches.map(({ keyword }) => `"${keyword}"`).join(', ');
}

function classifyCategory(matches: Match<MatchedCategory>[]) {
  const ranked = CATEGORY_ORDER.map((category) => {
    const own = matches.filter(({ label }) => label === category);
    const score = own.reduce((sum, { weight }) => sum + weight, 0);
    return { category, own, score };
  })
    .filter(({ score }) => score > 0)
    // The sort is stable, so equal scores keep CATEGORY_ORDER.
    .sort((a, b) => b.score - a.score);

  const [winner, runnerUp] = ranked;
  if (!winner) {
    return {
      category: 'other' as const,
      confidence: NO_MATCH_CONFIDENCE,
      reason: 'No category keywords; defaulted to other.',
    };
  }

  const total = ranked.reduce((sum, { score }) => sum + score, 0);
  const share = winner.score / total;
  const strength = Math.min(1, 0.4 + 0.2 * winner.score);
  const confidence = Math.min(MAX_CONFIDENCE, share * strength);
  const second = runnerUp
    ? `; runner-up ${runnerUp.category} ${runnerUp.score}`
    : '';
  return {
    category: winner.category,
    confidence: Math.round(confidence * 100) / 100,
    reason: `Category ${winner.category}: matched ${quoted(winner.own)} (score ${winner.score}${second}).`,
  };
}

function classifyPriority(matches: Match<MatchedPriority>[]) {
  const priority = PRIORITY_ORDER.find((level) =>
    matches.some(({ label }) => label === level),
  );
  if (!priority) {
    return {
      priority: 'medium' as const,
      reason: 'No priority keywords; defaulted to medium.',
    };
  }
  const own = matches.filter(({ label }) => label === priority);
  return {
    priority,
    reason: `Priority ${priority}: matched ${quoted(own)}.`,
  };
}

// Runs of whitespace become one space, so that a phrase matches across lines.
function normalize(text: string) {
  return text.toLowerCase().replaceAll('’', "'").replace(/\s+/g, ' ');
}

export function classify(ticket: {
  subject: string;
  description: string;
}): ClassificationResult {
  const subject = normalize(ticket.subject);
  const description = normalize(ticket.description);
  const categoryMatches = findKeywords(subject, description, CATEGORY_RULES);
  const priorityMatches = findKeywords(subject, description, PRIORITY_RULES);
  const category = classifyCategory(categoryMatches);
  const priority = classifyPriority(priorityMatches);
  const keywords = [...categoryMatches, ...priorityMatches]
    .sort((a, b) => a.position - b.position)
    .map(({ keyword }) => keyword);

  return {
    category: category.category,
    priority: priority.priority,
    confidence: category.confidence,
    reasoning: `${category.reason} ${priority.reason}`,
    keywords: [...new Set(keywords)],
  };
}
