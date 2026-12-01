/**
 * Each firm's saved request templates. Request Templates edits them; the
 * request builder (Company › Requests › Info Request / Edit Requests) reads the
 * signed-in firm's. Kept in this browser, like the rest of the prototype.
 */
import { firm } from '../../../data/fixtures.js';
import { requestTemplates, type RequestTemplate } from '../../p10-company-documents/data.js';
import { clearPersisted, readPersisted, usePersisted } from '../../p10-company-documents/persisted.js';

const key = (firmId: string) => `scalar.request-templates.v1.${firmId}`;

// The signed-in firm starts with every seeded template; any other firm with the standard one.
const seeds = new Map<string, () => RequestTemplate[]>();
function seedFor(firmId: string) {
  let seed = seeds.get(firmId);
  if (!seed) {
    seed = () => (firmId === firm.id ? requestTemplates : requestTemplates.filter((t) => t.id === 'standard'));
    seeds.set(firmId, seed);
  }
  return seed;
}

/** A firm's templates, without mounting the page (the request builder). */
export const loadTemplates = (firmId: string = firm.id) => readPersisted(key(firmId), seedFor(firmId));

export const useTemplates = (firmId: string) => usePersisted<RequestTemplate[]>(key(firmId), seedFor(firmId));

export const resetTemplates = (firmId: string) => clearPersisted(key(firmId));
