import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  deleteDoc,
  updateDoc,
  onSnapshot,
  query,
  orderBy,
} from 'firebase/firestore';
import { db, auth } from './firebase';
import { Expense, Invoice, SalaryPayment, ProjectDocument } from './types';
import { isAuthorizedEmail } from './auth-whitelist';
import { SAMPLE_PROJECT_DOCUMENTS } from './companyProfile';

const LOCAL_EXPENSES_KEY = 'cashflow_local_expenses_v1';
const LOCAL_INVOICES_KEY = 'cashflow_local_invoices_v1';
const LOCAL_SALARIES_KEY = 'cashflow_local_salaries_v1';
const LOCAL_PROJECT_DOCS_KEY = 'cashflow_local_project_documents_v1';

// Starter demo expenses
export const INITIAL_SAMPLE_EXPENSES: Array<Omit<Expense, 'id' | 'userId' | 'createdAt' | 'updatedAt'>> = [
  {
    title: 'Figma Professional & FigJam',
    category: 'Software & Subscriptions',
    amount: 15,
    currency: 'USD',
    units: 3,
    date: '2026-09-02',
    paymentMethod: 'Credit Card',
    notes: 'Monthly design suite subscription (3 editor licenses @ $15/ea)',
  },
  {
    title: 'AWS & Vercel Cloud Hosting',
    category: 'Cloud & Hosting',
    amount: 42,
    currency: 'USD',
    units: 1,
    date: '2026-09-05',
    paymentMethod: 'Credit Card',
    notes: 'Client staging server and database',
  },
  {
    title: 'WeWork Coworking Desk Pass',
    category: 'Office & Coworking',
    amount: 8500,
    currency: 'INR',
    units: 1,
    date: '2026-09-08',
    paymentMethod: 'UPI',
    notes: 'Dedicated flex pass for September',
  },
  {
    title: 'High-speed Fiber Broadband',
    category: 'Utilities & Internet',
    amount: 1499,
    currency: 'INR',
    units: 1,
    date: '2026-09-10',
    paymentMethod: 'UPI',
    notes: '300 Mbps primary connection',
  },
  {
    title: 'AI Coding Tools & API Credits',
    category: 'Software & Subscriptions',
    amount: 20,
    currency: 'USD',
    units: 2,
    date: '2026-09-12',
    paymentMethod: 'Credit Card',
    notes: 'Development and research assistant (2 developer licenses @ $20/ea)',
  },
  {
    title: 'Ergonomic Vertical Mouse & Stand',
    category: 'Hardware & Equipment',
    amount: 2100,
    currency: 'INR',
    units: 2,
    date: '2026-08-22',
    paymentMethod: 'Debit Card',
    notes: 'Workspace upgrade (2 accessories @ ₹2,100/ea)',
  },
];

// Starter client bills (All client incoming payments are strictly in USD $)
export const INITIAL_SAMPLE_INVOICES: Array<Omit<Invoice, 'id' | 'userId' | 'createdAt' | 'updatedAt'>> = [
  {
    clientName: 'Apex Cloud Solutions',
    projectTitle: 'Next.js Web Portal Redesign',
    invoiceNumber: 'INV-2026-081',
    amount: 2400,
    currency: 'USD',
    status: 'paid',
    issueDate: '2026-08-15',
    dueDate: '2026-08-30',
    paidDate: '2026-08-28', // Cash received into bank account
    notes: 'Milestone 1 completed and approved',
  },
  {
    clientName: 'Nexus Global Media',
    projectTitle: 'Interactive 3D Landing Page & Brand Refresh',
    invoiceNumber: 'INV-2026-085',
    amount: 3200,
    currency: 'USD',
    status: 'paid',
    issueDate: '2026-09-01',
    dueDate: '2026-09-15',
    paidDate: '2026-09-12', // Cash received into bank account
    notes: 'Payment settled via international wire transfer',
  },
  {
    clientName: 'Nordic SaaS AB',
    projectTitle: 'Full-stack Integration & Real-time Dashboard',
    invoiceNumber: 'INV-2026-091',
    amount: 3500,
    currency: 'USD',
    status: 'unpaid',
    issueDate: '2026-09-05',
    dueDate: '2026-09-25',
    paidDate: null,
    expectedPaymentDate: '2026-09-24', // Expected payment date
    notes: 'Net-20 terms. Work delivered, awaiting client finance approval.',
  },
  {
    clientName: 'Horizon Health Tech',
    projectTitle: 'Q2 Performance Optimization & API Architecture',
    invoiceNumber: 'INV-2026-075',
    amount: 1800,
    currency: 'USD',
    status: 'overdue',
    issueDate: '2026-08-01',
    dueDate: '2026-08-25',
    paidDate: null,
    expectedPaymentDate: '2026-09-22',
    notes: 'Follow-up sent on Sept 1st. Finance team processing payment.',
  },
];

// Starter salaries paid to the 4 employees / freelancers (always in INR ₹)
export const INITIAL_SAMPLE_SALARIES: Array<Omit<SalaryPayment, 'id' | 'userId' | 'createdAt' | 'updatedAt'>> = [
  // September 2026
  {
    freelancerName: 'Neha Sayana',
    month: '2026-09',
    amount: 65000,
    currency: 'INR',
    paymentDate: '2026-09-01',
    paymentMethod: 'Bank Transfer',
    status: 'paid',
    notes: 'September UI design & sprint deliverables',
  },
  {
    freelancerName: 'Sandeep Sidhu',
    month: '2026-09',
    amount: 70000,
    currency: 'INR',
    paymentDate: '2026-09-01',
    paymentMethod: 'Bank Transfer',
    status: 'paid',
    notes: '3D hero models and web interactive animations',
  },
  {
    freelancerName: 'Raj Kumar',
    month: '2026-09',
    amount: 60000,
    currency: 'INR',
    paymentDate: '2026-09-02',
    paymentMethod: 'UPI',
    status: 'paid',
    notes: 'React frontend architecture & component library',
  },
  {
    freelancerName: 'Prateek Kaushik',
    month: '2026-09',
    amount: 55000,
    currency: 'INR',
    paymentDate: '2026-09-03',
    paymentMethod: 'Bank Transfer',
    status: 'paid',
    notes: 'Brand visual identity & iconography package',
  },
  // August 2026
  {
    freelancerName: 'Neha Sayana',
    month: '2026-08',
    amount: 65000,
    currency: 'INR',
    paymentDate: '2026-08-01',
    paymentMethod: 'Bank Transfer',
    status: 'paid',
    notes: 'Design systems and interactive prototype screens',
  },
  {
    freelancerName: 'Sandeep Sidhu',
    month: '2026-08',
    amount: 70000,
    currency: 'INR',
    paymentDate: '2026-08-01',
    paymentMethod: 'Bank Transfer',
    status: 'paid',
    notes: '3D animation sequence renders',
  },
  {
    freelancerName: 'Raj Kumar',
    month: '2026-08',
    amount: 60000,
    currency: 'INR',
    paymentDate: '2026-08-02',
    paymentMethod: 'UPI',
    status: 'paid',
    notes: 'Next.js App Router migration and API routes',
  },
  {
    freelancerName: 'Prateek Kaushik',
    month: '2026-08',
    amount: 55000,
    currency: 'INR',
    paymentDate: '2026-08-03',
    paymentMethod: 'Bank Transfer',
    status: 'paid',
    notes: 'Marketing graphics and social release kit',
  },
  // July 2026
  {
    freelancerName: 'Neha Sayana',
    month: '2026-07',
    amount: 65000,
    currency: 'INR',
    paymentDate: '2026-07-01',
    paymentMethod: 'Bank Transfer',
    status: 'paid',
    notes: 'User testing feedback and typography polish',
  },
  {
    freelancerName: 'Sandeep Sidhu',
    month: '2026-07',
    amount: 70000,
    currency: 'INR',
    paymentDate: '2026-07-01',
    paymentMethod: 'Bank Transfer',
    status: 'paid',
    notes: 'Initial 3D lighting scenes and modeling',
  },
  {
    freelancerName: 'Raj Kumar',
    month: '2026-07',
    amount: 60000,
    currency: 'INR',
    paymentDate: '2026-07-02',
    paymentMethod: 'UPI',
    status: 'paid',
    notes: 'Tailwind CSS styling and responsive layouts',
  },
  {
    freelancerName: 'Prateek Kaushik',
    month: '2026-07',
    amount: 55000,
    currency: 'INR',
    paymentDate: '2026-07-03',
    paymentMethod: 'Bank Transfer',
    status: 'paid',
    notes: 'Brand concepting and vector illustrations',
  },
];

/* Helper to get guest local data */
function getLocalExpenses(): Expense[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_EXPENSES_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((e: Expense) => ({
          ...e,
          units: typeof e.units === 'number' && e.units > 0 ? e.units : 1,
        }));
      }
    }
  } catch {
    // ignore corrupted json and proceed to seed
  }
  const sample: Expense[] = INITIAL_SAMPLE_EXPENSES.map((item, idx) => ({
    ...item,
    id: `local-exp-${idx + 1}`,
    userId: 'guest',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }));
  saveLocalExpenses(sample);
  return sample;
}

/* In-memory listeners for reactive same-window updates */
const localExpenseListeners = new Set<(items: Expense[]) => void>();
const localInvoiceListeners = new Set<(items: Invoice[]) => void>();
const localSalaryListeners = new Set<(items: SalaryPayment[]) => void>();
const localDocumentListeners = new Set<(items: ProjectDocument[]) => void>();

function notifyExpenseListeners(items: Expense[]) {
  localExpenseListeners.forEach((cb) => {
    try {
      cb(items);
    } catch (e) {
      console.error('Error in expense listener:', e);
    }
  });
}

function notifyInvoiceListeners(items: Invoice[]) {
  localInvoiceListeners.forEach((cb) => {
    try {
      cb(items);
    } catch (e) {
      console.error('Error in invoice listener:', e);
    }
  });
}

function notifySalaryListeners(items: SalaryPayment[]) {
  localSalaryListeners.forEach((cb) => {
    try {
      cb(items);
    } catch (e) {
      console.error('Error in salary listener:', e);
    }
  });
}

function notifyDocumentListeners(items: ProjectDocument[]) {
  localDocumentListeners.forEach((cb) => {
    try {
      cb(items);
    } catch (e) {
      console.error('Error in document listener:', e);
    }
  });
}

function saveLocalExpenses(items: Expense[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_EXPENSES_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
  notifyExpenseListeners(items);
}

function getLocalInvoices(): Invoice[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_INVOICES_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  const sample: Invoice[] = INITIAL_SAMPLE_INVOICES.map((item, idx) => ({
    ...item,
    id: `local-inv-${idx + 1}`,
    userId: 'guest',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }));
  saveLocalInvoices(sample);
  return sample;
}

function saveLocalInvoices(items: Invoice[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_INVOICES_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
  notifyInvoiceListeners(items);
}

function getLocalSalaries(): SalaryPayment[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_SALARIES_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        // Strip any rogue phantom items that might have been injected with 'local-sal-extra-'
        const cleaned: SalaryPayment[] = parsed
          .filter((sal: SalaryPayment) => !sal.id?.startsWith('local-sal-extra-'))
          .map((sal: SalaryPayment) => ({ ...sal, currency: 'INR' as const }));

        if (cleaned.length !== parsed.length) {
          try {
            localStorage.setItem(LOCAL_SALARIES_KEY, JSON.stringify(cleaned));
          } catch {
            // ignore
          }
        }
        return cleaned;
      }
    }
  } catch {
    // ignore
  }
  const sample: SalaryPayment[] = INITIAL_SAMPLE_SALARIES.map((item, idx) => ({
    ...item,
    id: `local-sal-${idx + 1}`,
    userId: 'guest',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }));
  saveLocalSalaries(sample);
  return sample;
}

function saveLocalSalaries(items: SalaryPayment[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_SALARIES_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
  notifySalaryListeners(items);
}

export function getLocalProjectDocuments(): ProjectDocument[] {
  if (typeof window === 'undefined') return SAMPLE_PROJECT_DOCUMENTS;
  try {
    const raw = localStorage.getItem(LOCAL_PROJECT_DOCS_KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // If localStorage has the old 2-sample AN-EST-001 list, upgrade to 02651-02653
        const hasLegacyOnly = parsed.some((d: any) => d.docNumber === 'AN-EST-001');
        if (hasLegacyOnly) {
          saveLocalProjectDocuments(SAMPLE_PROJECT_DOCUMENTS);
          return SAMPLE_PROJECT_DOCUMENTS;
        }
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  saveLocalProjectDocuments(SAMPLE_PROJECT_DOCUMENTS);
  return SAMPLE_PROJECT_DOCUMENTS;
}

export function saveLocalProjectDocuments(items: ProjectDocument[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_PROJECT_DOCS_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
  notifyDocumentListeners(items);
}

// ----------------- Partner Email Extraction & Initialization -----------------

export function extractEmail(userOrEmail: any): string | null {
  if (!userOrEmail) return null;
  if (typeof userOrEmail === 'string') {
    if (userOrEmail.includes('@')) return userOrEmail.trim().toLowerCase();
    // Check if auth.currentUser has email
    if (auth.currentUser?.email) return auth.currentUser.email.trim().toLowerCase();
    return userOrEmail;
  }
  if (typeof userOrEmail === 'object' && userOrEmail?.email) {
    return String(userOrEmail.email).trim().toLowerCase();
  }
  return auth.currentUser?.email?.trim().toLowerCase() || null;
}

let hasCheckedInitialization = false;

export async function ensureSharedCompanyDataInitialized(userEmail: string | null | undefined): Promise<void> {
  if (!userEmail || !isAuthorizedEmail(userEmail) || hasCheckedInitialization) return;
  hasCheckedInitialization = true;

  try {
    const metaRef = doc(db, 'company', 'data');
    const metaSnap = await getDoc(metaRef);

    if (!metaSnap.exists()) {
      // Create root company document
      await setDoc(metaRef, {
        companyName: 'Artfulnest',
        initialized: true,
        initializedAt: new Date().toISOString(),
        initializedBy: userEmail,
      });

      // Populate starter company operating expenses
      const expCol = collection(db, 'company', 'data', 'expenses');
      const expSnap = await getDocs(expCol);
      if (expSnap.empty) {
        for (let i = 0; i < INITIAL_SAMPLE_EXPENSES.length; i++) {
          const item = INITIAL_SAMPLE_EXPENSES[i];
          const id = `exp_init_${i + 1}`;
          await setDoc(doc(expCol, id), {
            ...item,
            id,
            userId: userEmail,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
      }

      // Populate starter company invoices
      const invCol = collection(db, 'company', 'data', 'invoices');
      const invSnap = await getDocs(invCol);
      if (invSnap.empty) {
        for (let i = 0; i < INITIAL_SAMPLE_INVOICES.length; i++) {
          const item = INITIAL_SAMPLE_INVOICES[i];
          const id = `inv_init_${i + 1}`;
          await setDoc(doc(invCol, id), {
            ...item,
            currency: 'USD',
            id,
            userId: userEmail,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
      }

      // Populate starter company freelancer salaries
      const salCol = collection(db, 'company', 'data', 'salaries');
      const salSnap = await getDocs(salCol);
      if (salSnap.empty) {
        for (let i = 0; i < INITIAL_SAMPLE_SALARIES.length; i++) {
          const item = INITIAL_SAMPLE_SALARIES[i];
          const id = `sal_init_${i + 1}`;
          await setDoc(doc(salCol, id), {
            ...item,
            currency: 'INR',
            id,
            userId: userEmail,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }
      }
    }
  } catch (err) {
    console.warn('ensureSharedCompanyDataInitialized notice:', err);
  }
}

// ----------------- Real-time Subscriptions (Shared /company/data/...) -----------------

export function subscribeExpenses(
  userOrEmail: any,
  callback: (expenses: Expense[]) => void
): () => void {
  localExpenseListeners.add(callback);
  const email = extractEmail(userOrEmail);

  // Strict email whitelist gate: If unauthorized, never fetch or listen
  if (!isAuthorizedEmail(email)) {
    callback([]);
    return () => {
      localExpenseListeners.delete(callback);
    };
  }

  // Ensure shared records are initialized on first access
  ensureSharedCompanyDataInitialized(email);

  const collRef = collection(db, 'company', 'data', 'expenses');
  const q = query(collRef, orderBy('date', 'desc'));

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      const items: Expense[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Omit<Expense, 'id'>;
        items.push({
          id: docSnap.id,
          ...data,
          units: typeof data.units === 'number' && data.units > 0 ? data.units : 1,
        });
      });
      // Save to local cache for offline resiliency
      saveLocalExpenses(items);
      callback(items);
    },
    (err) => {
      console.error('Firestore shared expenses subscription error:', err);
      callback(getLocalExpenses());
    }
  );

  return () => {
    localExpenseListeners.delete(callback);
    unsubscribe();
  };
}

export function subscribeInvoices(
  userOrEmail: any,
  callback: (invoices: Invoice[]) => void
): () => void {
  localInvoiceListeners.add(callback);
  const email = extractEmail(userOrEmail);

  // Strict email whitelist gate
  if (!isAuthorizedEmail(email)) {
    callback([]);
    return () => {
      localInvoiceListeners.delete(callback);
    };
  }

  const collRef = collection(db, 'company', 'data', 'invoices');
  const q = query(collRef, orderBy('issueDate', 'desc'));

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      const items: Invoice[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...(docSnap.data() as Omit<Invoice, 'id'>) });
      });
      saveLocalInvoices(items);
      callback(items);
    },
    (err) => {
      console.error('Firestore shared invoices subscription error:', err);
      callback(getLocalInvoices());
    }
  );

  return () => {
    localInvoiceListeners.delete(callback);
    unsubscribe();
  };
}

export function subscribeSalaries(
  userOrEmail: any,
  callback: (salaries: SalaryPayment[]) => void
): () => void {
  localSalaryListeners.add(callback);
  const email = extractEmail(userOrEmail);

  // Strict email whitelist gate
  if (!isAuthorizedEmail(email)) {
    callback([]);
    return () => {
      localSalaryListeners.delete(callback);
    };
  }

  const collRef = collection(db, 'company', 'data', 'salaries');
  const q = query(collRef, orderBy('paymentDate', 'desc'));

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      const items: SalaryPayment[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...(docSnap.data() as Omit<SalaryPayment, 'id'>) });
      });
      saveLocalSalaries(items);
      callback(items);
    },
    (err) => {
      console.error('Firestore shared salaries subscription error:', err);
      callback(getLocalSalaries());
    }
  );

  return () => {
    localSalaryListeners.delete(callback);
    unsubscribe();
  };
}

// ----------------- CRUD: Shared Expenses (/company/data/expenses) -----------------

export async function addExpense(
  userOrEmail: any,
  item: Omit<Expense, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const email = extractEmail(userOrEmail);
  if (!isAuthorizedEmail(email)) {
    throw new Error('Access Denied: Only approved partners can record company expenses.');
  }

  const now = new Date().toISOString();
  const current = getLocalExpenses();
  const id = 'exp_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
  const newExpense: Expense = {
    ...item,
    id,
    userId: email!,
    createdAt: now,
    updatedAt: now,
  };
  saveLocalExpenses([newExpense, ...current]);

  try {
    const docRef = doc(db, 'company', 'data', 'expenses', id);
    await setDoc(docRef, newExpense);
    return id;
  } catch (err) {
    console.error('Firestore shared addExpense failed:', err);
    throw new Error(`Could not save to the shared database: ${(err as any)?.message || err}`);
  }
}

export async function updateExpense(
  userOrEmail: any,
  id: string,
  updates: Partial<Omit<Expense, 'id' | 'userId' | 'createdAt'>>
): Promise<void> {
  const email = extractEmail(userOrEmail);
  if (!isAuthorizedEmail(email)) {
    throw new Error('Access Denied: Only approved partners can modify company expenses.');
  }

  const now = new Date().toISOString();
  const current = getLocalExpenses();
  const updated = current.map((exp) =>
    exp.id === id ? { ...exp, ...updates, updatedAt: now } : exp
  );
  saveLocalExpenses(updated);

  try {
    const docRef = doc(db, 'company', 'data', 'expenses', id);
    await setDoc(docRef, { ...updates, updatedAt: now }, { merge: true });
  } catch (err) {
    console.error('Firestore shared updateExpense failed:', err);
    throw new Error(`Could not save to the shared database: ${(err as any)?.message || err}`);
  }
}

export async function deleteExpense(userOrEmail: any, id: string): Promise<void> {
  const email = extractEmail(userOrEmail);
  if (!isAuthorizedEmail(email)) {
    throw new Error('Access Denied: Only approved partners can delete company expenses.');
  }

  const current = getLocalExpenses();
  saveLocalExpenses(current.filter((exp) => exp.id !== id));

  try {
    const docRef = doc(db, 'company', 'data', 'expenses', id);
    await deleteDoc(docRef);
  } catch (err) {
    console.error('Firestore shared deleteExpense failed:', err);
    throw new Error(`Could not save to the shared database: ${(err as any)?.message || err}`);
  }
}

// ----------------- CRUD: Shared Invoices (/company/data/invoices) -----------------

export async function addInvoice(
  userOrEmail: any,
  item: Omit<Invoice, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const email = extractEmail(userOrEmail);
  if (!isAuthorizedEmail(email)) {
    throw new Error('Access Denied: Only approved partners can create company client bills.');
  }

  const now = new Date().toISOString();
  const current = getLocalInvoices();
  const id = 'inv_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
  const newInvoice: Invoice = {
    ...item,
    currency: 'USD',
    id,
    userId: email!,
    createdAt: now,
    updatedAt: now,
  };
  saveLocalInvoices([newInvoice, ...current]);

  try {
    const docRef = doc(db, 'company', 'data', 'invoices', id);
    await setDoc(docRef, newInvoice);
    return id;
  } catch (err) {
    console.error('Firestore shared addInvoice failed:', err);
    throw new Error(`Could not save to the shared database: ${(err as any)?.message || err}`);
  }
}

export async function updateInvoice(
  userOrEmail: any,
  id: string,
  updates: Partial<Omit<Invoice, 'id' | 'userId' | 'createdAt'>>
): Promise<void> {
  const email = extractEmail(userOrEmail);
  if (!isAuthorizedEmail(email)) {
    throw new Error('Access Denied: Only approved partners can update company bills.');
  }

  const now = new Date().toISOString();
  const current = getLocalInvoices();
  const updated = current.map((inv) =>
    inv.id === id ? { ...inv, ...updates, updatedAt: now } : inv
  );
  saveLocalInvoices(updated);

  try {
    const docRef = doc(db, 'company', 'data', 'invoices', id);
    await setDoc(docRef, { ...updates, updatedAt: now }, { merge: true });
  } catch (err) {
    console.error('Firestore shared updateInvoice failed:', err);
    throw new Error(`Could not save to the shared database: ${(err as any)?.message || err}`);
  }
}

export async function markInvoiceAsPaid(
  userOrEmail: any,
  id: string,
  paidDate: string,
  depositedAmountINR?: number | null
): Promise<void> {
  return updateInvoice(userOrEmail, id, {
    status: 'paid',
    paidDate,
    ...(typeof depositedAmountINR === 'number' && depositedAmountINR >= 0
      ? { depositedAmountINR }
      : {}),
  });
}

export async function markInvoiceAsUnpaid(
  userOrEmail: any,
  id: string
): Promise<void> {
  return updateInvoice(userOrEmail, id, {
    status: 'unpaid',
    paidDate: null,
    depositedAmountINR: null,
  });
}

export async function deleteInvoice(userOrEmail: any, id: string): Promise<void> {
  const email = extractEmail(userOrEmail);
  if (!isAuthorizedEmail(email)) {
    throw new Error('Access Denied: Only approved partners can delete company bills.');
  }

  const current = getLocalInvoices();
  saveLocalInvoices(current.filter((inv) => inv.id !== id));

  try {
    const docRef = doc(db, 'company', 'data', 'invoices', id);
    await deleteDoc(docRef);
  } catch (err) {
    console.error('Firestore shared deleteInvoice failed:', err);
    throw new Error(`Could not save to the shared database: ${(err as any)?.message || err}`);
  }
}

// ----------------- CRUD: Shared Salaries (/company/data/salaries) -----------------

export async function addSalary(
  userOrEmail: any,
  item: Omit<SalaryPayment, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const email = extractEmail(userOrEmail);
  if (!isAuthorizedEmail(email)) {
    throw new Error('Access Denied: Only approved partners can record freelancer salaries.');
  }

  const now = new Date().toISOString();
  const current = getLocalSalaries();
  const id = 'sal_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
  const newSalary: SalaryPayment = {
    ...item,
    currency: 'INR',
    id,
    userId: email!,
    createdAt: now,
    updatedAt: now,
  };
  saveLocalSalaries([newSalary, ...current]);

  try {
    const docRef = doc(db, 'company', 'data', 'salaries', id);
    await setDoc(docRef, newSalary);
    return id;
  } catch (err) {
    console.error('Firestore shared addSalary failed:', err);
    throw new Error(`Could not save to the shared database: ${(err as any)?.message || err}`);
  }
}

export async function updateSalary(
  userOrEmail: any,
  id: string,
  updates: Partial<Omit<SalaryPayment, 'id' | 'userId' | 'createdAt'>>
): Promise<void> {
  const email = extractEmail(userOrEmail);
  if (!isAuthorizedEmail(email)) {
    throw new Error('Access Denied: Only approved partners can update freelancer salaries.');
  }

  const now = new Date().toISOString();
  const current = getLocalSalaries();
  const safeUpdates = { ...updates, currency: 'INR' as const };
  const updated = current.map((sal) =>
    sal.id === id ? { ...sal, ...safeUpdates, updatedAt: now } : sal
  );
  saveLocalSalaries(updated);

  try {
    const docRef = doc(db, 'company', 'data', 'salaries', id);
    await setDoc(docRef, { ...safeUpdates, updatedAt: now }, { merge: true });
  } catch (err) {
    console.error('Firestore shared updateSalary failed:', err);
    throw new Error(`Could not save to the shared database: ${(err as any)?.message || err}`);
  }
}

export async function deleteSalary(userOrEmail: any, id: string): Promise<void> {
  const email = extractEmail(userOrEmail);
  if (!isAuthorizedEmail(email)) {
    throw new Error('Access Denied: Only approved partners can delete freelancer salaries.');
  }

  const current = getLocalSalaries();
  saveLocalSalaries(current.filter((sal) => sal.id !== id));

  try {
    const docRef = doc(db, 'company', 'data', 'salaries', id);
    await deleteDoc(docRef);
  } catch (err) {
    console.error('Firestore shared deleteSalary failed:', err);
    throw new Error(`Could not save to the shared database: ${(err as any)?.message || err}`);
  }
}

// ----------------- Shared Company Seed & Reset -----------------

export async function resetSharedCompanyDemoData(userOrEmail: any): Promise<void> {
  const email = extractEmail(userOrEmail);
  if (!isAuthorizedEmail(email)) {
    throw new Error('Access Denied: Only approved partners can reset company demo data.');
  }

  try {
    // Delete existing shared expenses
    const expCol = collection(db, 'company', 'data', 'expenses');
    const expSnap = await getDocs(expCol);
    for (const d of expSnap.docs) {
      await deleteDoc(d.ref);
    }

    // Delete existing shared invoices
    const invCol = collection(db, 'company', 'data', 'invoices');
    const invSnap = await getDocs(invCol);
    for (const d of invSnap.docs) {
      await deleteDoc(d.ref);
    }

    // Delete existing shared salaries
    const salCol = collection(db, 'company', 'data', 'salaries');
    const salSnap = await getDocs(salCol);
    for (const d of salSnap.docs) {
      await deleteDoc(d.ref);
    }

    // Seed shared expenses
    for (let i = 0; i < INITIAL_SAMPLE_EXPENSES.length; i++) {
      const item = INITIAL_SAMPLE_EXPENSES[i];
      const id = `exp_init_${i + 1}`;
      await setDoc(doc(expCol, id), {
        ...item,
        id,
        userId: email,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    // Seed shared invoices
    for (let i = 0; i < INITIAL_SAMPLE_INVOICES.length; i++) {
      const item = INITIAL_SAMPLE_INVOICES[i];
      const id = `inv_init_${i + 1}`;
      await setDoc(doc(invCol, id), {
        ...item,
        currency: 'USD',
        id,
        userId: email,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    // Seed shared salaries
    for (let i = 0; i < INITIAL_SAMPLE_SALARIES.length; i++) {
      const item = INITIAL_SAMPLE_SALARIES[i];
      const id = `sal_init_${i + 1}`;
      await setDoc(doc(salCol, id), {
        ...item,
        currency: 'INR',
        id,
        userId: email,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }

    await setDoc(doc(db, 'company', 'data'), {
      companyName: 'Artfulnest',
      initialized: true,
      lastResetAt: new Date().toISOString(),
      lastResetBy: email,
    });
  } catch (err) {
    console.error('Error resetting shared company demo data:', err);
  }
}

export async function seedSampleDataForUser(userOrEmail: any): Promise<void> {
  return resetSharedCompanyDemoData(userOrEmail);
}

// ----------------- Real-time Subscriptions: Project Documents (/company/data/project_documents) -----------------

export function subscribeProjectDocuments(
  userOrEmail: any,
  callback: (docs: ProjectDocument[]) => void
): () => void {
  localDocumentListeners.add(callback);
  const email = extractEmail(userOrEmail);

  if (!isAuthorizedEmail(email)) {
    callback([]);
    return () => {
      localDocumentListeners.delete(callback);
    };
  }

  const collRef = collection(db, 'company', 'data', 'project_documents');
  const q = query(collRef, orderBy('createdAt', 'desc'));

  // Deleted-document markers: an outdated copy of the app left open somewhere can
  // re-upload a document right after it is deleted. Anything marked deleted stays hidden.
  let deletedIds = new Set<string>();
  let latestItems: ProjectDocument[] | null = null;
  const emit = () => {
    if (!latestItems) return;
    const visible = latestItems.filter((d) => !deletedIds.has(d.id));
    saveLocalProjectDocuments(visible);
    callback(visible);
  };
  const unsubscribeDeleted = onSnapshot(
    collection(db, 'company', 'data', 'deleted_project_documents'),
    (snapshot) => {
      deletedIds = new Set(snapshot.docs.map((d) => d.id));
      emit();
    },
    (err) => console.warn('Firestore deleted_project_documents subscription notice:', err)
  );

  const unsubscribe = onSnapshot(
    q,
    async (snapshot) => {
      const items: ProjectDocument[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...(docSnap.data() as Omit<ProjectDocument, 'id'>) });
      });

      if (items.length === 0) {
        const initial = getLocalProjectDocuments();
        if (initial.length > 0) {
          for (const docItem of initial) {
            try {
              await setDoc(doc(collRef, docItem.id), docItem);
            } catch {
              // ignore
            }
          }
        }
        callback(initial);
      } else {
        // The shared database is the source of truth: replace this browser's copy.
        latestItems = items;
        emit();
      }
    },
    (err) => {
      console.warn('Firestore shared project_documents subscription notice:', err);
      callback(getLocalProjectDocuments());
    }
  );

  return () => {
    localDocumentListeners.delete(callback);
    unsubscribe();
    unsubscribeDeleted();
  };
}

export async function addProjectDocument(
  userOrEmail: any,
  docData: Omit<ProjectDocument, 'id' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const email = extractEmail(userOrEmail);
  if (!isAuthorizedEmail(email)) {
    throw new Error('Access Denied: Only approved partners can create estimates and invoices.');
  }

  const now = new Date().toISOString();
  const current = getLocalProjectDocuments();
  const id =
    (docData.type === 'estimate' ? 'est_' : 'inv_') +
    Date.now() +
    '_' +
    Math.random().toString(36).substring(2, 6);
  const newDoc: ProjectDocument = {
    ...docData,
    id,
    createdByEmail: email!,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const docRef = doc(db, 'company', 'data', 'project_documents', id);
    await setDoc(docRef, newDoc);
    saveLocalProjectDocuments([newDoc, ...current]);
    return id;
  } catch (err) {
    console.error('Firestore shared addProjectDocument failed:', err);
    throw new Error(`Could not save to the shared database: ${(err as any)?.message || err}`);
  }
}

export async function updateProjectDocument(
  userOrEmail: any,
  id: string,
  updates: Partial<Omit<ProjectDocument, 'id' | 'createdAt'>>
): Promise<void> {
  const email = extractEmail(userOrEmail);
  if (!isAuthorizedEmail(email)) {
    throw new Error('Access Denied: Only approved partners can update estimates and invoices.');
  }

  const now = new Date().toISOString();
  const current = getLocalProjectDocuments();
  const updated = current.map((d) => (d.id === id ? { ...d, ...updates, updatedAt: now } : d));
  saveLocalProjectDocuments(updated);

  try {
    const docRef = doc(db, 'company', 'data', 'project_documents', id);
    await setDoc(docRef, { ...updates, updatedAt: now }, { merge: true });
  } catch (err) {
    console.error('Firestore shared updateProjectDocument failed:', err);
    throw new Error(`Could not save to the shared database: ${(err as any)?.message || err}`);
  }
}

export async function deleteProjectDocument(userOrEmail: any, id: string): Promise<void> {
  const email = extractEmail(userOrEmail);
  if (!isAuthorizedEmail(email)) {
    throw new Error('Access Denied: Only approved partners can delete estimates and invoices.');
  }

  const current = getLocalProjectDocuments();
  saveLocalProjectDocuments(current.filter((d) => d.id !== id));

  try {
    // Record the deletion first so the document stays hidden even if an outdated
    // copy of the app re-uploads it.
    await setDoc(doc(db, 'company', 'data', 'deleted_project_documents', id), {
      deletedAt: new Date().toISOString(),
      deletedByEmail: email,
    });
    const docRef = doc(db, 'company', 'data', 'project_documents', id);
    await deleteDoc(docRef);
  } catch (err) {
    console.error('Firestore shared deleteProjectDocument failed:', err);
    throw new Error(`Could not save to the shared database: ${(err as any)?.message || err}`);
  }
}


