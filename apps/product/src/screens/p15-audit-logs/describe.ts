/**
 * Turns an audit entry's raw payload (`{ ebit: "3500000.000", net_income: "0.0" }`) into the changes a person reads
 * ("EBIT set to $3,500,000"). The raw string stays available in the entry's detail dialog (audit AL1).
 */
export interface Change { label: string; value: string }

const LABELS: Record<string, string> = {
  assets_ppe: 'Assets, PP&E', assets_total: 'Total assets', equity_total: 'Total equity', ebit: 'EBIT', ebitda: 'EBITDA',
  net_income: 'Net income', file_id: 'File ID', folder_id: 'Folder', is_deleted: 'Deleted', md_documents_id: 'Document type', id: 'ID',
};
const MONEY = new Set(['assets_ppe', 'assets_total', 'equity_total', 'ebit', 'ebitda', 'net_income']);

const titleCase = (key: string) => key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const usd = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

export function describeChanges(details: string): Change[] {
  const out: Change[] = [];
  for (const m of details.matchAll(/(\w+):\s*("[^"]*"|[^,}\s]+)/g)) {
    const key = m[1]!;
    const raw = m[2]!.replace(/^"|"$/g, '');
    const n = Number(raw);
    const value = raw === 'null' ? 'empty' : MONEY.has(key) && raw !== '' && Number.isFinite(n) ? usd(n) : raw === 'false' ? 'No' : raw === 'true' ? 'Yes' : raw;
    out.push({ label: LABELS[key] ?? titleCase(key), value });
  }
  return out;
}

/** One line for the table: "EBIT $3,500,000 · EBITDA $3,500,000 · Net income $3,500,000". */
export const summarize = (changes: Change[]) => changes.map((c) => `${c.label} ${c.value}`).join(' · ');
