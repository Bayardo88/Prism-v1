/**
 * Company · Documents & Requests — the company's information requests, as the
 * signed-in sender sees them. The list itself is the Unified Request Portal's
 * (same model, store and rows); this module adds what only the sender has:
 * who each request was sent to, and the introduction they wrote.
 *
 * Each company's list starts consistent with Firm Valuations' Process
 * Management column: a valuation in progress has the open document requests
 * and questions that column was drawn with (`seedTasksOf`); every other
 * company's request is fully resolved. From then on the column reads the live
 * list (`openTasksOf`), so sending, answering or reopening a request shows there.
 *
 * Prototype-only: everything lives in this browser's localStorage, like the portal.
 */
import { companyById } from '../../data/fixtures.js';
import { seedTasksOf } from '../p03-valuations/data.js';
import { CATEGORIES, FIXTURES, INTRODUCTION, REQUEST_META, seedDueDate } from '../prototypes/request-portal/fixtures.js';
import {
  DOC_EXTENSIONS, isResolved, type Category, type InformationRequest, type ResponseType,
} from '../prototypes/request-portal/model.js';
import { appendRequests, peekCategories, peekDueDate, peekRequests, updateRequests } from '../prototypes/request-portal/store.js';

export { CATEGORIES };

/** The standard categories, then any the sender added for this company (Add category in the builder), by number. */
export const withAdded = (added: readonly Category[]): Category[] =>
  [...CATEGORIES, ...added.filter((a) => !CATEGORIES.some((c) => c.id === a.id))].sort((a, b) => a.order - b.order);
export const companyCategories = (companyId: string): Category[] =>
  withAdded(peekCategories(requestsKey(companyId), requestsSeed(companyId)));

/** `empty` starts with nothing sent; every other state starts from the company's seeded request. */
const listOf = (state: string) => (state === 'empty' ? 'empty' : 'default');
// v2: lists are seeded per company from its valuation status.
// v3: ABC Co starts with requests pending.
export const requestsKey = (companyId: string, state = 'default') => `company.v3.${companyId}.${listOf(state)}`;

const QUESTION_TYPES: ResponseType[] = ['text', 'choice', 'multiple_choice', 'date'];
const FILE_TYPES: ResponseType[] = ['file', 'template_file'];
const isQuestion = (r: Pick<InformationRequest, 'responseType'>) => QUESTION_TYPES.includes(r.responseType);

/**
 * A company's request as first sent: every request resolved, then — for a
 * valuation in progress — the open documents and questions reopened, so the
 * list and the Valuations column agree from the start.
 */
/** Days before Oct 27 a company's request went out, so dates differ across the firm (stable per company). */
const sentDaysAgo = (companyId: string) => [...companyId].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % 21;
const shiftDay = (iso: string, days: number) => {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return `${d.toISOString().slice(0, 10)}${iso.slice(10)}`;
};
const seedSentAt = (companyId: string) => shiftDay('2026-10-27', -sentDaysAgo(companyId));

function seedRequests(companyId: string): InformationRequest[] {
  // Seeded uploads land a day or so after the company's own send date.
  const lag = 1 - sentDaysAgo(companyId) + (sentDaysAgo(companyId) % 4);
  const every = FIXTURES.standard['all-complete']!().map((r) => (r.files?.length
    ? { ...r, files: r.files.map((f) => ({ ...f, uploadedAt: shiftDay(f.uploadedAt, lag - 1) })) }
    : r));
  const open = seedTasksOf(companyById(companyId));
  if (!open) return every;
  const simple = (r: InformationRequest) => !r.parentId && !every.some((f) => f.parentId === r.id) && r.responseType !== 'multiple_choice';
  const reopen = new Set([
    ...every.filter((r) => simple(r) && FILE_TYPES.includes(r.responseType)).slice(0, open.documents).map((r) => r.id),
    ...every.filter((r) => simple(r) && isQuestion(r)).slice(0, open.questions).map((r) => r.id),
  ]);
  return every.map((r) => (reopen.has(r.id) ? { ...r, status: 'pending', answer: undefined, selection: undefined, files: undefined } : r));
}

export const requestsSeed = (companyId: string, state = 'default') => () => (listOf(state) === 'empty' ? [] : seedRequests(companyId));

/* ---- who each request went to ---- */

export interface SentBatch {
  id: string;
  /** ISO date the batch was sent. */
  sentAt: string;
  recipients: string[];
  requestIds: string[];
}

interface Meta { batches: SentBatch[]; introduction: string[] }

const META_KEY = (companyId: string, state: string) => `scalar.company-requests.v3.${companyId}.${listOf(state)}`;

/** Who the seeded request went to: ABC Co's contact on file, otherwise the company's finance inbox. */
const contactFor = (companyId: string) =>
  companyId === 'abc-co' ? REQUEST_META.respondent : `finance@${companyId.replace(/[^a-z0-9]/g, '')}.com`;

function seedMeta(companyId: string, state: string): Meta {
  const ids = requestsSeed(companyId, state)().map((r) => r.id);
  return {
    batches: ids.length ? [{ id: 'seed', sentAt: seedSentAt(companyId), recipients: [contactFor(companyId)], requestIds: ids }] : [],
    introduction: ids.length ? INTRODUCTION : [],
  };
}

export function loadMeta(companyId: string, state = 'default'): Meta {
  try {
    const raw = window.localStorage.getItem(META_KEY(companyId, state));
    if (raw) return JSON.parse(raw) as Meta;
  } catch { /* storage blocked: start from the seed */ }
  return seedMeta(companyId, state);
}

function saveMeta(companyId: string, state: string, meta: Meta) {
  try { window.localStorage.setItem(META_KEY(companyId, state), JSON.stringify(meta)); } catch { /* ignore */ }
}

export function resetCompanyRequests(companyId: string, state = 'default') {
  try { window.localStorage.removeItem(META_KEY(companyId, state)); } catch { /* ignore */ }
}

/** Recipients of a request (a follow-up goes to whoever got its parent). */
export function recipientsOf(meta: Meta, r: Pick<InformationRequest, 'id' | 'parentId'>): string[] {
  const id = r.parentId ?? r.id;
  return [...new Set(meta.batches.filter((b) => b.requestIds.includes(id)).flatMap((b) => b.recipients))];
}

/* ---- the request builder ---- */

/**
 * What the builder offers: the portal's response types that need no asset from
 * Scalar. Question types first — Questions folded into Requests, so "Add
 * request" is also how a question is asked.
 */
/** The request types every builder offers (new request, Edit Requests, Request Templates), in this order. */
export const BUILDER_TYPES: ResponseType[] = ['choice', 'text', 'date', 'file', 'multiple_choice'];
/** A Multiple Options request needs this many written options. */
export const MIN_OPTIONS = 2;
export const writtenOptions = (d: { options?: string[] }) => (d.options ?? []).map((o) => o.trim()).filter(Boolean);
/** Multiple Options with too few written options: it can't be saved yet. */
export const fewOptions = (d: { responseType: ResponseType; options?: string[] }) =>
  d.responseType === 'multiple_choice' && writtenOptions(d).length < MIN_OPTIONS;
/** Change a request's type. Multiple Options keeps any options already written, topped up to two blanks. */
export const withType = <T extends { options?: string[] }>(d: T, responseType: ResponseType): T & { responseType: ResponseType } => ({
  ...d,
  responseType,
  ...(responseType === 'multiple_choice' && (d.options?.length ?? 0) < MIN_OPTIONS
    ? { options: [...(d.options ?? []), '', ''].slice(0, MIN_OPTIONS) } : {}),
});

export interface DraftRequest {
  key: string;
  categoryId: string;
  title: string;
  responseType: ResponseType;
  /** Multiple Options only: what the responder picks from. */
  options?: string[];
}

/**
 * Turn the drafts into pending requests, numbered after whatever the company
 * already has in each category (numbers never move), and record who they went to.
 */
function toRequests(drafts: DraftRequest[], existing: InformationRequest[], stamp: number, categories: readonly Category[]): InformationRequest[] {
  const next = new Map<string, number>();
  return drafts.map((d, i) => {
    const cat = categories.find((c) => c.id === d.categoryId)!;
    const order = next.get(cat.id) ?? Math.max(0, ...existing.filter((r) => r.categoryId === cat.id).map((r) => r.requestOrder));
    next.set(cat.id, order + 1);
    return {
      id: `n-${stamp}-${i}`,
      categoryId: cat.id,
      categoryOrder: cat.order,
      requestOrder: order + 1,
      title: d.title.trim(),
      responseType: d.responseType,
      status: 'pending',
      ...(d.responseType === 'file' ? { allowedExtensions: DOC_EXTENSIONS, maxFiles: 5 } : {}),
      ...(d.responseType === 'multiple_choice' ? {
        shortNote: 'Select all that apply.',
        choice: { mode: 'multiple' as const, options: writtenOptions(d).map((label, j) => ({ id: `o${j + 1}`, label })) },
      } : {}),
    };
  });
}

const today = () => new Date().toISOString().slice(0, 10);

/** `newCategories`: the ones added in the builder. Only those a request was filed under are kept. */
export function sendInformationRequest(companyId: string, drafts: DraftRequest[], recipients: string[], dueDate: string, introduction: string[], newCategories: Category[] = []) {
  const key = requestsKey(companyId);
  const seed = requestsSeed(companyId);
  const stamp = Date.now();
  const added = toRequests(drafts, peekRequests(key, seed), stamp, [...companyCategories(companyId), ...newCategories]);
  appendRequests(key, seed, added, dueDate, newCategories.filter((c) => added.some((r) => r.categoryId === c.id)));
  const meta = loadMeta(companyId);
  saveMeta(companyId, 'default', {
    batches: [...meta.batches, { id: `b-${stamp}`, sentAt: today(), recipients, requestIds: added.map((r) => r.id) }],
    introduction,
  });
  return added.length;
}

/** What Edit Requests changed on the list already sent, plus the requests it adds. */
export interface RequestEdits {
  /** New wording of pending requests, by id. */
  titles: Record<string, string>;
  /** Pending requests the analyst removed. Their follow-ups go with them. */
  removed: string[];
  /** Answered requests hidden from (true) or shown again to (false) the client. */
  hidden: Record<string, boolean>;
  added: DraftRequest[];
}

/**
 * Save Edit Requests. Numbers never move: a removed request leaves a gap, and
 * new requests are numbered after the last one of their category. New requests
 * are recorded against `recipients` whether or not the email goes out.
 */
export function saveRequestEdits(companyId: string, edits: RequestEdits, recipients: string[], dueDate: string, introduction: string[], newCategories: Category[] = []) {
  const key = requestsKey(companyId);
  const seed = requestsSeed(companyId);
  const stamp = Date.now();
  const gone = new Set(edits.removed);
  const added = toRequests(edits.added, peekRequests(key, seed), stamp, [...companyCategories(companyId), ...newCategories]);
  updateRequests(key, seed, (rs) => [
    ...rs.filter((r) => !gone.has(r.id) && !(r.parentId && gone.has(r.parentId))).map((r) => {
      const title = edits.titles[r.id]?.trim();
      const hidden = edits.hidden[r.id];
      const next = { ...r, ...(title ? { title } : {}), ...(hidden === undefined ? {} : { hidden: hidden || undefined }) };
      return title && title !== r.title ? { ...next, updatedAt: new Date().toISOString() } : next;
    }),
    ...added,
  ], dueDate, newCategories.filter((c) => added.some((r) => r.categoryId === c.id)));
  const meta = loadMeta(companyId);
  saveMeta(companyId, 'default', {
    batches: [
      ...meta.batches.map((b) => ({ ...b, requestIds: b.requestIds.filter((id) => !gone.has(id)) })),
      ...(added.length ? [{ id: `b-${stamp}`, sentAt: today(), recipients, requestIds: added.map((r) => r.id) }] : []),
    ],
    introduction,
  });
  return added.length;
}

/**
 * The builder's "Last request sent to this company": every top-level request
 * already sent, as drafts (template files and multiple choice fall back to the
 * nearest builder type), with the introduction that went with them.
 */
export function lastSentTemplate(companyId: string): { requests: Omit<DraftRequest, 'key'>[]; introduction: string[]; sentAt?: string } {
  const sent = peekRequests(requestsKey(companyId), requestsSeed(companyId)).filter((r) => !r.parentId);
  const meta = loadMeta(companyId);
  return {
    requests: sent.map((r) => ({
      categoryId: r.categoryId,
      title: r.title,
      // A template file falls back to Upload Document: the builder has no template library.
      responseType: BUILDER_TYPES.includes(r.responseType) ? r.responseType : 'file',
      ...(r.responseType === 'multiple_choice' ? { options: (r.choice?.options ?? []).filter((o) => !o.other).map((o) => o.label) } : {}),
    })),
    introduction: meta.introduction,
    sentAt: meta.batches.map((b) => b.sentAt).sort().pop(),
  };
}

/* ---- counts: the Requests meter, firm Requests and Valuations ---- */

export interface RequestCounts {
  total: number; resolved: number; pending: number;
  questions: number; questionsAnswered: number;
  /** Open document requests (files and templates). */
  documentsPending: number;
  /** Due date, ISO; undefined when nothing was sent. */
  dueDate?: string;
  /** Last thing that happened, ISO: a request sent, answered or uploaded to. Undefined when nothing was sent. */
  lastActivity?: string;
}

const latest = (isos: (string | undefined)[]) => isos.filter((d): d is string => !!d).sort().pop();

export function requestCounts(companyId: string, state = 'default'): RequestCounts {
  const key = requestsKey(companyId, state);
  const seed = requestsSeed(companyId, state);
  const every = peekRequests(key, seed);
  // A request hidden from the client is in no count.
  const all = every.filter((r) => !r.parentId && !r.hidden);
  const qs = all.filter(isQuestion);
  const resolved = all.filter((r) => isResolved(r, every)).length;
  return {
    total: all.length,
    resolved,
    pending: all.length - resolved,
    questions: qs.length,
    questionsAnswered: qs.filter((r) => isResolved(r, every)).length,
    documentsPending: all.filter((r) => !isQuestion(r) && !isResolved(r, every)).length,
    dueDate: all.length ? peekDueDate(key, seed) : undefined,
    lastActivity: all.length ? latest([
      ...loadMeta(companyId, state).batches.map((b) => b.sentAt),
      ...every.flatMap((r) => [r.updatedAt, ...(r.files ?? []).map((f) => f.uploadedAt)]),
    ]) : undefined,
  };
}

/** Firm Valuations › Process Management: what the company still owes, from its live request list. */
export function openTasksOf(companyId: string): { documents: number; questions: number } | undefined {
  const c = requestCounts(companyId);
  const questions = c.questions - c.questionsAnswered;
  return c.documentsPending || questions ? { documents: c.documentsPending, questions } : undefined;
}

/** Everyone a company's requests went to. */
export const recipientsFor = (companyId: string, state = 'default') =>
  [...new Set(loadMeta(companyId, state).batches.flatMap((b) => b.recipients))];

export { seedDueDate };
