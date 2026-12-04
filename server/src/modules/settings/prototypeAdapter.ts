import { formatDate, parseDate, type Backup, BACKUP_VERSION } from '@moneywise/shared';
import { randomUUID } from 'node:crypto';
import { AppError } from '../../utils/errors';
import { DEFAULT_CATEGORIES } from '../categories/defaultCategories';
import { nextDueDate } from '../bills/service';

/**
 * Prototype (v2) → backup v3 adapter (docs/04). Built from a real prototype "Export Backup" file:
 *
 *   { schemaVersion: 2, appName, exportedAt,
 *     stores: { state|budgets|bills|goals: { raw: "<JSON string>", v }, initialized } }
 *
 * `raw` parses to `{ v, data }`: state.data = { categories, transactions },
 * budgets.data.budgets, bills.data.bills, goals.data.goals. Amounts are whole/decimal rupees,
 * types are lower-case, bills reference their category by NAME. Prototype users/sessions are not
 * part of the export and are never read.
 *
 * Output is unvalidated v3-shaped data; the caller runs it through `backupSchema`.
 */
export function isPrototypeBackup(input: unknown): boolean {
  return isObj(input) && input.schemaVersion === 2 && isObj(input.stores);
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const fail = (message: string): never => {
  throw new AppError(422, 'INVALID_BACKUP', message);
};

function storeData(stores: Obj, key: string): Obj {
  const store = stores[key];
  if (!isObj(store) || typeof store.raw !== 'string')
    return fail(`Prototype backup: store "${key}" is missing`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(store.raw);
  } catch {
    return fail(`Prototype backup: store "${key}" is not valid JSON`);
  }
  if (!isObj(parsed) || !isObj(parsed.data))
    return fail(`Prototype backup: store "${key}" has no data`);
  return parsed.data;
}

function list(data: Obj, key: string): Obj[] {
  const v = data[key];
  if (v === undefined) return [];
  if (!Array.isArray(v) || !v.every(isObj))
    return fail(`Prototype backup: "${key}" must be a list`);
  return v as Obj[];
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const type = (v: unknown): 'INCOME' | 'EXPENSE' => {
  const t = str(v).toLowerCase();
  if (t === 'income') return 'INCOME';
  if (t === 'expense') return 'EXPENSE';
  return fail(`Prototype backup: unknown transaction type "${str(v)}"`);
};

const FREQ: Record<string, Backup['bills'][number]['frequency']> = {
  weekly: 'WEEKLY',
  monthly: 'MONTHLY',
  quarterly: 'QUARTERLY',
  yearly: 'YEARLY',
  annual: 'YEARLY',
  annually: 'YEARLY',
  once: 'ONE_TIME',
  'one-time': 'ONE_TIME',
  onetime: 'ONE_TIME',
  none: 'ONE_TIME',
};

export function adaptPrototypeBackup(input: unknown): Record<string, unknown> {
  if (!isObj(input) || !isObj(input.stores)) return fail('Not a prototype backup');
  const { stores } = input;
  const state = storeData(stores, 'state');

  const categories: Backup['categories'] = list(state, 'categories').map((c) => ({
    id: str(c.id),
    type: type(c.type),
    name: str(c.name).trim(),
    color: str(c.color),
    icon: str(c.icon) || 'tag',
    isDefault: c.isDefault === true,
  }));
  const catById = new Map(categories.map((c) => [c.id, c]));
  const ensureCategory = (name: string): string => {
    const found = categories.find((c) => c.type === 'EXPENSE' && c.name === name);
    if (found) return found.id;
    const def = DEFAULT_CATEGORIES.find((c) => c.type === 'EXPENSE' && c.name === name);
    const created = {
      id: randomUUID(),
      type: 'EXPENSE' as const,
      name,
      color: def?.color ?? '#64748B',
      icon: def?.icon ?? 'tag',
      isDefault: Boolean(def),
    };
    categories.push(created);
    return created.id;
  };

  const transactions: Backup['transactions'] = list(state, 'transactions').map((t) => {
    const cat = catById.get(str(t.categoryId));
    const title = (str(t.note).trim() || cat?.name || 'Transaction').slice(0, 120);
    return {
      id: str(t.id),
      categoryId: str(t.categoryId),
      type: type(t.type),
      title,
      amount: t.amount as number,
      txnDate: str(t.date),
      note: null,
      source: 'MANUAL',
    };
  });

  const budgets: Backup['budgets'] = list(storeData(stores, 'budgets'), 'budgets').map((b) => ({
    id: str(b.id),
    categoryId: str(b.categoryId),
    month: str(b.month),
    limit: b.amount as number,
  }));

  // A paid prototype bill has no matching transaction in the export, so no payment/expense is
  // invented; its due date simply advances one cycle (R9).
  const bills: Backup['bills'] = list(storeData(stores, 'bills'), 'bills').map((b) => {
    const frequency = FREQ[str(b.recurrence).toLowerCase()];
    if (!frequency) return fail(`Prototype backup: unknown bill recurrence "${str(b.recurrence)}"`);
    let due = str(b.dueDate);
    let isActive = true;
    if (b.isPaid === true) {
      try {
        const next = nextDueDate(parseDate(due), frequency);
        if (next) due = formatDate(next);
        else isActive = false;
      } catch {
        return fail(`Prototype backup: bad due date "${due}"`);
      }
    }
    return {
      id: str(b.id),
      categoryId: ensureCategory(str(b.category).trim() || 'Subscriptions'),
      name: str(b.name).trim(),
      amount: b.amount as number,
      frequency,
      nextDueDate: due,
      reminderDays: 3,
      isActive,
    };
  });

  const goals: Backup['goals'] = [];
  const goalContributions: Backup['goalContributions'] = [];
  for (const g of list(storeData(stores, 'goals'), 'goals')) {
    const id = str(g.id);
    goals.push({
      id,
      name: str(g.name).trim(),
      goalType: str(g.category) || null,
      target: g.targetAmount as number,
      targetDate: str(g.deadline),
      icon: str(g.icon) || null,
      completedAt: null,
    });
    const history = Array.isArray(g.contributionHistory) ? g.contributionHistory.filter(isObj) : [];
    if (history.length > 0) {
      history.forEach((h, i) =>
        goalContributions.push({
          id: `${id}-h${i}`,
          goalId: id,
          amount: h.amount as number,
          contributedOn: str(h.date ?? h.contributedOn).slice(0, 10),
          note: str(h.note) || null,
        }),
      );
    } else if (typeof g.currentAmount === 'number' && g.currentAmount !== 0) {
      goalContributions.push({
        id: `${id}-opening`,
        goalId: id,
        amount: g.currentAmount,
        contributedOn: str(g.updatedAt || g.createdAt).slice(0, 10),
        note: 'Imported from prototype',
      });
    }
  }

  return {
    app: 'moneywise',
    backupVersion: BACKUP_VERSION,
    exportedAt: str(input.exportedAt) || undefined,
    categories,
    transactions,
    budgets,
    bills,
    billPayments: [],
    goals,
    goalContributions,
  };
}
