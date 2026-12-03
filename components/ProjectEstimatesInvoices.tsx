'use client';

import React, { useState, useRef, useMemo } from 'react';
import {
  FileText,
  Plus,
  Download,
  Printer,
  Trash2,
  Edit3,
  Copy,
  ExternalLink,
  Eye,
  CheckCircle2,
  ArrowRight,
  Search,
  Filter,
  DollarSign,
  Briefcase,
  Layers,
  Sparkles,
  Calendar,
  Building2,
  X,
  AlertTriangle,
} from 'lucide-react';
import { ProjectDocument, ProjectDocType, ProjectDocItem, Currency } from '@/lib/types';
import { DEFAULT_COMPANY_PROFILE } from '@/lib/companyProfile';
import { ProjectDocumentTemplate } from '@/components/ProjectDocumentTemplate';
import { exportElementToPdf } from '@/lib/pdfGenerator';
import { formatCurrency } from '@/lib/currency';

interface ProjectEstimatesInvoicesProps {
  documents: ProjectDocument[];
  usdToInrRate: number;
  onAddDocument: (doc: Omit<ProjectDocument, 'id' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  onUpdateDocument: (id: string, updates: Partial<ProjectDocument>) => Promise<void>;
  onDeleteDocument: (id: string) => Promise<void>;
}

export const ProjectEstimatesInvoices: React.FC<ProjectEstimatesInvoicesProps> = ({
  documents,
  usdToInrRate,
  onAddDocument,
  onUpdateDocument,
  onDeleteDocument,
}) => {
  const [filterType, setFilterType] = useState<'all' | 'estimate' | 'invoice'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal / Creator State
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [editorDocType, setEditorDocType] = useState<ProjectDocType>('estimate');
  const [editorTab, setEditorTab] = useState<'form' | 'preview'>('form');

  // Preview Modal
  const [previewDoc, setPreviewDoc] = useState<ProjectDocument | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  // Delete Confirmation Modal State
  const [docToDelete, setDocToDelete] = useState<ProjectDocument | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Hidden/Offscreen printable element ref
  const modalTemplateRef = useRef<HTMLDivElement>(null);
  const directDownloadRef = useRef<HTMLDivElement>(null);
  const [activeDownloadDoc, setActiveDownloadDoc] = useState<ProjectDocument | null>(null);

  // Form State
  const [docNumber, setDocNumber] = useState('');
  const [estimateNumber, setEstimateNumber] = useState('');
  const [sourceEstimateId, setSourceEstimateId] = useState<string | null>(null);
  const [poNumber, setPoNumber] = useState('');
  const [date, setDate] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientAddressLine1, setClientAddressLine1] = useState('');
  const [clientAddressLine2, setClientAddressLine2] = useState('');
  const [clientCityZip, setClientCityZip] = useState('');
  const [clientCountry, setClientCountry] = useState('United States');
  const [projectTitle, setProjectTitle] = useState('');
  const [contactPerson, setContactPerson] = useState(DEFAULT_COMPANY_PROFILE.defaultContactPerson);
  const [currency, setCurrency] = useState<Currency>('USD');
  const [gstPercent, setGstPercent] = useState<number>(0);

  const [deliverables, setDeliverables] = useState(DEFAULT_COMPANY_PROFILE.defaultDeliverables);
  const [timeline, setTimeline] = useState(DEFAULT_COMPANY_PROFILE.defaultTimeline);
  const [commercialTerms, setCommercialTerms] = useState(DEFAULT_COMPANY_PROFILE.defaultCommercialTerms);

  const [items, setItems] = useState<ProjectDocItem[]>([
    {
      id: 'item_1',
      description: 'High-Res CGI 3D Product Visualisation & Lighting',
      qty: 1,
      rate: 1500,
      amount: 1500,
    },
  ]);

  // Format today's date in "DD MMM YYYY"
  const formatDateDDMMMYYYY = (d: Date) => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  // Helper: Extract numeric sequence (e.g., 2651 from AN-EST-02651 or AN-INV-02651)
  const extractDocSequenceNumber = (docNum: string): number => {
    if (!docNum) return 0;
    const matches = docNum.match(/\d+/g);
    if (!matches) return 0;
    for (const m of matches) {
      const val = parseInt(m, 10);
      if (!isNaN(val) && val >= 1000) return val;
    }
    const lastMatch = parseInt(matches[matches.length - 1], 10);
    return isNaN(lastMatch) ? 0 : lastMatch;
  };

  // Helper: Get next auto-increment estimate number (base 2653, so next is AN-EST-02654, etc.)
  const getNextEstimateNumber = (docs: ProjectDocument[]): string => {
    let highestNum = 2653; // Base minimum: up until AN-EST-02653 now, so new one should have AN-EST-02654
    for (const doc of docs) {
      if (doc.type === 'estimate') {
        const val = extractDocSequenceNumber(doc.docNumber);
        if (val > highestNum) {
          highestNum = val;
        }
      }
    }
    const nextVal = highestNum + 1;
    return `AN-EST-${String(nextVal).padStart(5, '0')}`;
  };

  // Helper: Derive invoice number taking the number directly from the estimate itself (e.g. AN-EST-02651 -> AN-INV-02651)
  const deriveInvoiceNumberFromEstimate = (estDocNumber: string): string => {
    if (!estDocNumber) return 'AN-INV-02651';
    if (estDocNumber.includes('EST')) {
      return estDocNumber.replace(/EST/g, 'INV');
    }
    const match = estDocNumber.match(/\d+/);
    if (match) {
      return `AN-INV-${match[0].padStart(5, '0')}`;
    }
    return `AN-INV-02651`;
  };

  // Helper: invoice number implied by an estimate number, for pairing only.
  // Unlike deriveInvoiceNumberFromEstimate it never falls back to a default
  // (e.g. "tetetet" must not pair with the existing AN-INV-02651).
  const impliedInvoiceNumber = (estDocNumber: string): string | null => {
    if (!estDocNumber) return null;
    if (estDocNumber.includes('EST')) return estDocNumber.replace(/EST/g, 'INV');
    const match = estDocNumber.match(/\d+/);
    return match ? `AN-INV-${match[0].padStart(5, '0')}` : null;
  };

  // Helper: Get next standalone invoice number if created directly without an estimate
  const getNextStandaloneInvoiceNumber = (docs: ProjectDocument[]): string => {
    let highestNum = 2650;
    for (const doc of docs) {
      if (doc.type === 'invoice') {
        const val = extractDocSequenceNumber(doc.docNumber);
        if (val > highestNum) {
          highestNum = val;
        }
      }
    }
    const nextVal = highestNum + 1;
    return `AN-INV-${String(nextVal).padStart(5, '0')}`;
  };

  // Open Form to Create New
  const handleOpenCreate = (type: ProjectDocType) => {
    setEditingDocId(null);
    setEditorDocType(type);
    setEditorTab('form');
    setSourceEstimateId(null);

    const today = new Date();
    const thirtyDaysLater = new Date();
    thirtyDaysLater.setDate(today.getDate() + 30);

    const num =
      type === 'estimate'
        ? getNextEstimateNumber(documents)
        : getNextStandaloneInvoiceNumber(documents);

    setDocNumber(num);
    setEstimateNumber('');
    setPoNumber(type === 'invoice' ? 'PO-' + Math.floor(10000 + Math.random() * 90000) : '');
    setDate(formatDateDDMMMYYYY(today));
    setValidUntil(formatDateDDMMMYYYY(thirtyDaysLater));

    setClientName('OMLC INC');
    setClientAddressLine1('155 Avenue of the Americas');
    setClientAddressLine2('Floor 11');
    setClientCityZip('New York 10013');
    setClientCountry('United States');
    setProjectTitle('Creative 3D Campaign Visuals');
    setContactPerson(DEFAULT_COMPANY_PROFILE.defaultContactPerson);
    setCurrency('USD');
    setGstPercent(0);

    setDeliverables(
      type === 'invoice'
        ? 'All final files delivered'
        : DEFAULT_COMPANY_PROFILE.defaultDeliverables
    );
    setTimeline(type === 'invoice' ? '' : DEFAULT_COMPANY_PROFILE.defaultTimeline);
    setCommercialTerms(
      type === 'invoice'
        ? DEFAULT_COMPANY_PROFILE.defaultInvoiceCommercialTerms
        : DEFAULT_COMPANY_PROFILE.defaultCommercialTerms
    );

    setItems([
      {
        id: 'item_1',
        description: 'High-Res CGI 3D Product Visualisation & Lighting Look-Dev',
        qty: 1,
        rate: 2500,
        amount: 2500,
      },
    ]);

    setIsEditorOpen(true);
  };

  // Open Form to Edit Existing
  const handleOpenEdit = (doc: ProjectDocument) => {
    setEditingDocId(doc.id);
    setEditorDocType(doc.type);
    setEditorTab('form');
    setSourceEstimateId(doc.sourceEstimateId || null);

    setDocNumber(doc.docNumber);
    setEstimateNumber(doc.estimateNumber || '');
    setPoNumber(doc.poNumber || '');
    setDate(doc.date);
    setValidUntil(doc.validUntil);

    setClientName(doc.clientName);
    setClientAddressLine1(doc.clientAddressLine1);
    setClientAddressLine2(doc.clientAddressLine2 || '');
    setClientCityZip(doc.clientCityZip);
    setClientCountry(doc.clientCountry);
    setProjectTitle(doc.projectTitle);
    setContactPerson(doc.contactPerson);
    setCurrency(doc.currency || 'USD');
    setGstPercent(doc.gstPercent || 0);

    setDeliverables(doc.deliverables);
    setTimeline(doc.type === 'invoice' ? '' : doc.timeline);
    setCommercialTerms(doc.commercialTerms);
    setItems(doc.items && doc.items.length > 0 ? doc.items : []);

    setIsEditorOpen(true);
  };

  // Convert Estimate to Invoice (takes the number from the estimate itself: AN-EST-02651 -> AN-INV-02651)
  const handleConvertToInvoice = (est: ProjectDocument) => {
    setEditingDocId(null);
    setEditorDocType('invoice');
    setEditorTab('form');
    setSourceEstimateId(est.id);

    const today = new Date();
    const thirtyDaysLater = new Date();
    thirtyDaysLater.setDate(today.getDate() + 30);

    // Matches user requirement: "when we hit 'To Invoice' button it should take the number from the estimate itself so it would look like AN-INV-02651"
    const derivedInvNum =
      impliedInvoiceNumber(est.docNumber) ?? getNextStandaloneInvoiceNumber(documents);

    setDocNumber(derivedInvNum);
    setEstimateNumber(est.docNumber);
    setPoNumber('PO-' + Math.floor(10000 + Math.random() * 90000));
    setDate(formatDateDDMMMYYYY(today));
    setValidUntil(formatDateDDMMMYYYY(thirtyDaysLater));

    setClientName(est.clientName);
    setClientAddressLine1(est.clientAddressLine1);
    setClientAddressLine2(est.clientAddressLine2 || '');
    setClientCityZip(est.clientCityZip);
    setClientCountry(est.clientCountry);
    setProjectTitle(est.projectTitle);
    setContactPerson(est.contactPerson);
    setCurrency(est.currency || 'USD');
    setGstPercent(est.gstPercent || 0);

    // Default deliverables to 'All final files delivered', remove timeline, and set 3-item commercial terms
    setDeliverables('All final files delivered');
    setTimeline('');
    setCommercialTerms(DEFAULT_COMPANY_PROFILE.defaultInvoiceCommercialTerms);
    setItems(est.items && est.items.length > 0 ? est.items : []);

    setIsEditorOpen(true);
  };

  // Line Items Handlers
  const handleAddItem = () => {
    const newItem: ProjectDocItem = {
      id: 'item_' + Date.now(),
      description: '',
      qty: 1,
      rate: 500,
      amount: 500,
    };
    setItems([...items, newItem]);
  };

  const handleUpdateItem = (id: string, field: keyof ProjectDocItem, val: any) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, [field]: val };
        if (field === 'qty' || field === 'rate') {
          const q = parseFloat(String(field === 'qty' ? val : updated.qty)) || 0;
          const r = parseFloat(String(field === 'rate' ? val : updated.rate)) || 0;
          updated.amount = Math.round(q * r * 100) / 100;
        }
        return updated;
      })
    );
  };

  const handleRemoveItem = (id: string) => {
    if (items.length <= 1) return;
    setItems(items.filter((item) => item.id !== id));
  };

  // Calculations
  const subtotal = items.reduce((acc, curr) => acc + (curr.amount || 0), 0);
  const gstAmount = Math.round(subtotal * (gstPercent / 100) * 100) / 100;
  const totalAmount = subtotal + gstAmount;

  // Construct draft document for preview & save
  const currentDraftDoc: ProjectDocument = {
    id: editingDocId || 'draft',
    type: editorDocType,
    docNumber:
      docNumber ||
      (editorDocType === 'estimate'
        ? getNextEstimateNumber(documents)
        : getNextStandaloneInvoiceNumber(documents)),
    estimateNumber,
    sourceEstimateId: sourceEstimateId || undefined,
    poNumber,
    date,
    validUntil,
    clientName: clientName.trim() || 'OMLC INC',
    clientAddressLine1,
    clientAddressLine2,
    clientCityZip,
    clientCountry,
    fromCompanyName: DEFAULT_COMPANY_PROFILE.fromCompanyName,
    fromLegalName: DEFAULT_COMPANY_PROFILE.fromLegalName,
    fromAddressLine1: DEFAULT_COMPANY_PROFILE.fromAddressLine1,
    fromAddressLine2: DEFAULT_COMPANY_PROFILE.fromAddressLine2,
    fromPhone: DEFAULT_COMPANY_PROFILE.fromPhone,
    fromGst: DEFAULT_COMPANY_PROFILE.fromGst,
    fromPan: DEFAULT_COMPANY_PROFILE.fromPan,
    fromAccountNo: DEFAULT_COMPANY_PROFILE.fromAccountNo,
    fromIfsc: DEFAULT_COMPANY_PROFILE.fromIfsc,
    fromBranch: DEFAULT_COMPANY_PROFILE.fromBranch,
    fromAuthorisedSignatory: DEFAULT_COMPANY_PROFILE.fromAuthorisedSignatory,
    projectTitle: projectTitle.trim() || 'Project Name / Campaign Title',
    contactPerson,
    items,
    currency,
    subtotal,
    gstPercent,
    gstAmount,
    totalAmount,
    deliverables:
      editorDocType === 'invoice'
        ? (deliverables.trim() || 'All final files delivered')
        : deliverables,
    timeline: editorDocType === 'invoice' ? '' : timeline,
    commercialTerms,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  // Save / Generate Handler
  const handleSaveDocument = async () => {
    try {
      if (editingDocId) {
        await onUpdateDocument(editingDocId, currentDraftDoc);
      } else {
        await onAddDocument(currentDraftDoc);
        if (sourceEstimateId) {
          // Keep reciprocal link so original estimate tracks its converted invoice
          try {
            await onUpdateDocument(sourceEstimateId, {
              convertedToInvoiceNumber: currentDraftDoc.docNumber,
            });
          } catch {
            // ignore
          }
        }
      }
      setIsEditorOpen(false);
      // Immediately open in preview
      setPreviewDoc(currentDraftDoc);
    } catch (err) {
      console.error('Error saving document:', err);
    }
  };

  // Direct Download PDF from List or Modal
  const handleDownloadPdf = async (docToDownload: ProjectDocument) => {
    setActiveDownloadDoc(docToDownload);
    setIsDownloading(true);

    // Wait for DOM to render the printable document template
    setTimeout(async () => {
      try {
        const element =
          previewDoc?.id === docToDownload.id && modalTemplateRef.current
            ? modalTemplateRef.current
            : directDownloadRef.current;
        if (!element) {
          throw new Error('Printable element not found');
        }
        const fileName = `${docToDownload.docNumber}_${docToDownload.clientName.replace(/\s+/g, '_')}`;
        await exportElementToPdf(element, fileName);
      } catch (e) {
        console.error('Download failed:', e);
        alert('Could not generate PDF. Please try the Print / Save as PDF option.');
      } finally {
        setIsDownloading(false);
        setActiveDownloadDoc(null);
      }
    }, 200);
  };

  // Browser Print
  const handlePrint = () => {
    window.print();
  };

  // Delete Document with Confirmation
  const handleConfirmDelete = async () => {
    if (!docToDelete) return;
    try {
      setIsDeleting(true);
      await onDeleteDocument(docToDelete.id);
      if (previewDoc?.id === docToDelete.id) {
        setPreviewDoc(null);
      }
      setDocToDelete(null);
    } catch (err) {
      console.error('Failed to delete document:', err);
    } finally {
      setIsDeleting(false);
    }
  };

  // Structure for grouped & paired document display
  interface DisplayDocItem {
    doc: ProjectDocument;
    caseKey: string;
    isPaired: boolean;
    pairRole: 'estimate-lead' | 'invoice-follower' | 'standalone-estimate' | 'standalone-invoice';
    pairedDoc?: ProjectDocument;
  }

  // Filter, Group, and Pair Documents
  const displayItems = useMemo<DisplayDocItem[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch = (d: ProjectDocument) => {
      if (!q) return true;
      return (
        d.docNumber.toLowerCase().includes(q) ||
        d.clientName.toLowerCase().includes(q) ||
        d.projectTitle.toLowerCase().includes(q) ||
        (d.estimateNumber && d.estimateNumber.toLowerCase().includes(q)) ||
        (d.poNumber && d.poNumber.toLowerCase().includes(q)) ||
        d.date.toLowerCase().includes(q)
      );
    };

    // If user filtered for 'estimate' tab specifically
    if (filterType === 'estimate') {
      return documents
        .filter((d) => d.type === 'estimate' && matchesSearch(d))
        .sort((a, b) => extractDocSequenceNumber(b.docNumber) - extractDocSequenceNumber(a.docNumber))
        .map((doc) => {
          const linkedInv = documents.find(
            (inv) =>
              inv.type === 'invoice' &&
              (inv.sourceEstimateId === doc.id ||
                inv.estimateNumber === doc.docNumber ||
                inv.docNumber === doc.convertedToInvoiceNumber ||
                inv.docNumber === impliedInvoiceNumber(doc.docNumber))
          );
          return {
            doc,
            caseKey: `case_${extractDocSequenceNumber(doc.docNumber)}`,
            isPaired: !!linkedInv,
            pairRole: linkedInv ? ('estimate-lead' as const) : ('standalone-estimate' as const),
            pairedDoc: linkedInv,
          };
        });
    }

    // If user filtered for 'invoice' tab specifically
    if (filterType === 'invoice') {
      return documents
        .filter((d) => d.type === 'invoice' && matchesSearch(d))
        .sort((a, b) => extractDocSequenceNumber(b.docNumber) - extractDocSequenceNumber(a.docNumber))
        .map((doc) => {
          const linkedEst = documents.find(
            (est) =>
              est.type === 'estimate' &&
              (est.id === doc.sourceEstimateId ||
                est.docNumber === doc.estimateNumber ||
                est.convertedToInvoiceNumber === doc.docNumber ||
                impliedInvoiceNumber(est.docNumber) === doc.docNumber)
          );
          return {
            doc,
            caseKey: `case_${extractDocSequenceNumber(doc.docNumber)}`,
            isPaired: !!linkedEst,
            pairRole: linkedEst ? ('invoice-follower' as const) : ('standalone-invoice' as const),
            pairedDoc: linkedEst,
          };
        });
    }

    // filterType === 'all': STRICT PAIRING & GROUPING
    // Always keep related estimate and invoice together even if invoice is generated 1 month later!
    const allEstimates = documents.filter((d) => d.type === 'estimate');
    const allInvoices = documents.filter((d) => d.type === 'invoice');
    const claimedInvoiceIds = new Set<string>();

    interface CaseGroup {
      key: string;
      sequenceNum: number;
      sortDate: string;
      items: {
        doc: ProjectDocument;
        pairRole: 'estimate-lead' | 'invoice-follower' | 'standalone-estimate' | 'standalone-invoice';
        pairedDoc?: ProjectDocument;
      }[];
    }

    const caseGroups: CaseGroup[] = [];

    // 1. Process each estimate and pair it with its related invoice(s)
    for (const est of allEstimates) {
      const estSeq = extractDocSequenceNumber(est.docNumber);

      const matchingInvoices = allInvoices.filter((inv) => {
        if (claimedInvoiceIds.has(inv.id)) return false;
        const matchByRef = inv.estimateNumber && inv.estimateNumber === est.docNumber;
        const matchById = inv.sourceEstimateId && inv.sourceEstimateId === est.id;
        const matchByConverted = est.convertedToInvoiceNumber && est.convertedToInvoiceNumber === inv.docNumber;
        const matchByDerived = impliedInvoiceNumber(est.docNumber) === inv.docNumber;
        const invSeq = extractDocSequenceNumber(inv.docNumber);
        const matchBySeq = estSeq > 0 && invSeq === estSeq;

        return matchByRef || matchById || matchByConverted || matchByDerived || matchBySeq;
      });

      matchingInvoices.forEach((inv) => claimedInvoiceIds.add(inv.id));

      const hasInvoices = matchingInvoices.length > 0;
      const primaryInvoice = matchingInvoices[0];

      const groupItems: CaseGroup['items'] = [
        {
          doc: est,
          pairRole: hasInvoices ? 'estimate-lead' : 'standalone-estimate',
          pairedDoc: primaryInvoice,
        },
        ...matchingInvoices.map((inv) => ({
          doc: inv,
          pairRole: 'invoice-follower' as const,
          pairedDoc: est,
        })),
      ];

      caseGroups.push({
        key: `case_est_${est.id}`,
        sequenceNum: estSeq,
        sortDate: est.createdAt || est.date,
        items: groupItems,
      });
    }

    // 2. Process any remaining unclaimed invoices (standalone invoices)
    for (const inv of allInvoices) {
      if (!claimedInvoiceIds.has(inv.id)) {
        const invSeq = extractDocSequenceNumber(inv.docNumber);
        caseGroups.push({
          key: `case_inv_${inv.id}`,
          sequenceNum: invSeq,
          sortDate: inv.createdAt || inv.date,
          items: [
            {
              doc: inv,
              pairRole: 'standalone-invoice',
            },
          ],
        });
      }
    }

    // 3. Sort case groups by sequence number descending (e.g. 02654, 02653, 02652, 02651)
    caseGroups.sort((a, b) => {
      if (b.sequenceNum !== a.sequenceNum && (b.sequenceNum > 0 || a.sequenceNum > 0)) {
        return b.sequenceNum - a.sequenceNum;
      }
      return new Date(b.sortDate).getTime() - new Date(a.sortDate).getTime();
    });

    // 4. Flatten cases, filtering by search query if applicable
    const flattened: DisplayDocItem[] = [];
    for (const group of caseGroups) {
      const groupMatches = !q || group.items.some((item) => matchesSearch(item.doc));
      if (!groupMatches) continue;

      const isPairedGroup = group.items.length > 1;
      group.items.forEach((item) => {
        flattened.push({
          doc: item.doc,
          caseKey: group.key,
          isPaired: isPairedGroup,
          pairRole: item.pairRole,
          pairedDoc: item.pairedDoc,
        });
      });
    }

    return flattened;
  }, [documents, filterType, searchQuery]);

  const totalEstimatesCount = documents.filter((d) => d.type === 'estimate').length;
  const totalInvoicesCount = documents.filter((d) => d.type === 'invoice').length;

  return (
    <div className="space-y-6">
      {/* Top Header & Quick Actions */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-2xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-black text-white flex items-center justify-center font-bold">
              <FileText className="w-4 h-4" />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-stone-900 tracking-tight">
              Estimates &amp; Invoices
            </h2>
          </div>
          <p className="text-xs text-stone-500 mt-1">
            Create and generate official client project estimates and final invoices matching the Artful Nest studio template with instant PDF export.
          </p>
        </div>

        <div className="flex items-center space-x-2.5 self-start md:self-auto">
          <button
            type="button"
            id="create-estimate-btn"
            onClick={() => handleOpenCreate('estimate')}
            className="flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-stone-900 hover:bg-stone-800 text-white transition-all shadow-xs"
          >
            <Plus className="w-4 h-4 text-emerald-400" />
            <span>New Estimate</span>
          </button>

          <button
            type="button"
            id="create-invoice-btn"
            onClick={() => handleOpenCreate('invoice')}
            className="flex items-center space-x-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white transition-all shadow-xs"
          >
            <Plus className="w-4 h-4 text-white" />
            <span>New Invoice</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white p-3.5 border border-stone-200 rounded-2xl shadow-2xs">
        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => setFilterType('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              filterType === 'all'
                ? 'bg-stone-900 text-white font-semibold'
                : 'text-stone-600 hover:bg-stone-100'
            }`}
          >
            All Records ({documents.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterType('estimate')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              filterType === 'estimate'
                ? 'bg-stone-900 text-white font-semibold'
                : 'text-stone-600 hover:bg-stone-100'
            }`}
          >
            Estimates ({totalEstimatesCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterType('invoice')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
              filterType === 'invoice'
                ? 'bg-stone-900 text-white font-semibold'
                : 'text-stone-600 hover:bg-stone-100'
            }`}
          >
            Final Invoices ({totalInvoicesCount})
          </button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-stone-400" />
          <input
            type="text"
            placeholder="Search by client, title, ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:bg-white focus:ring-1 focus:ring-stone-900"
          />
        </div>
      </div>

      {/* Documents Table / Card Records */}
      <div className="bg-white border border-stone-200 rounded-2xl shadow-2xs overflow-hidden">
        {/* Pairing info banner when viewing All Records */}
        {filterType === 'all' && (
          <div className="px-4 py-2.5 bg-stone-50/90 border-b border-stone-200 text-[11px] text-stone-600 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>Related Estimates &amp; Invoices stay strictly paired together in sequence.</span>
            </div>
            <div className="text-[11px] font-mono text-stone-500">
              Next Auto Estimate No: <span className="font-bold text-stone-900 bg-white px-2 py-0.5 rounded border border-stone-200 shadow-2xs">{getNextEstimateNumber(documents)}</span>
            </div>
          </div>
        )}

        {displayItems.length === 0 ? (
          <div className="p-12 text-center text-xs text-stone-500">
            <FileText className="w-8 h-8 text-stone-300 mx-auto mb-2" />
            <p className="font-semibold text-stone-700">No documents found.</p>
            <p className="mt-1">
              {searchQuery
                ? `No records matching "${searchQuery}".`
                : 'Click "New Estimate" or "New Invoice" above to create your first client project document.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-50 text-stone-500 border-b border-stone-200 text-[11px] font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Doc Type &amp; ID</th>
                  <th className="py-3 px-4">Client</th>
                  <th className="py-3 px-4">Project Title</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Total Amount</th>
                  <th className="py-3 px-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-stone-800">
                {displayItems.map((item) => {
                  const { doc, pairRole, pairedDoc } = item;
                  const isInv = doc.type === 'invoice';

                  // Dynamic row styling based on pairing
                  let rowClasses = 'hover:bg-stone-50/70 transition-colors bg-white';
                  if (pairRole === 'estimate-lead') {
                    // Estimate already converted to an invoice: light green so it stands out
                    rowClasses = 'hover:bg-emerald-100/70 transition-colors border-l-4 border-l-emerald-600 bg-emerald-50';
                  } else if (pairRole === 'invoice-follower') {
                    rowClasses = 'hover:bg-emerald-50/60 transition-colors border-l-4 border-l-emerald-500 bg-emerald-50/20';
                  }

                  return (
                    <tr key={doc.id} className={rowClasses}>
                      {/* Doc Type & Number */}
                      <td className="py-3.5 px-4">
                        {pairRole === 'invoice-follower' ? (
                          <div className="flex flex-col">
                            <div className="flex items-center space-x-2">
                              <span className="text-emerald-600 font-bold text-sm select-none">↳</span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
                                INVOICE
                              </span>
                              <span className="font-mono font-bold text-emerald-950">
                                {doc.docNumber}
                              </span>
                            </div>
                            <div className="text-[10px] text-emerald-700/80 font-mono mt-0.5 pl-4">
                              Linked to Est: <span className="font-bold">{pairedDoc?.docNumber || doc.estimateNumber}</span>
                            </div>
                          </div>
                        ) : pairRole === 'estimate-lead' ? (
                          <div className="flex flex-col">
                            <div className="flex items-center space-x-2">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-stone-100 text-stone-800 border border-stone-300">
                                ESTIMATE
                              </span>
                              <span className="font-mono font-bold text-stone-900">
                                {doc.docNumber}
                              </span>
                            </div>
                            {pairedDoc && (
                              <div className="flex items-center space-x-1 text-[10px] text-emerald-700 font-medium mt-1">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Invoiced: <span className="font-mono font-bold">{pairedDoc.docNumber}</span></span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-col">
                            <div className="flex items-center space-x-2">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                  isInv
                                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                    : 'bg-stone-100 text-stone-800 border border-stone-300'
                                }`}
                              >
                                {isInv ? 'INVOICE' : 'ESTIMATE'}
                              </span>
                              <span className="font-mono font-bold text-stone-900">
                                {doc.docNumber}
                              </span>
                            </div>
                            {isInv && doc.estimateNumber ? (
                              <div className="text-[10px] text-stone-400 font-mono mt-0.5">
                                Ref Est: {doc.estimateNumber}
                              </div>
                            ) : !isInv ? (
                              <div className="text-[10px] text-stone-400 italic mt-0.5">
                                Awaiting invoice
                              </div>
                            ) : null}
                          </div>
                        )}
                      </td>

                      {/* Client */}
                      <td className="py-3.5 px-4 font-semibold text-stone-950">
                        {doc.clientName}
                      </td>

                      {/* Project Title */}
                      <td className="py-3.5 px-4 text-stone-700 max-w-xs truncate">
                        {doc.projectTitle}
                      </td>

                      {/* Date */}
                      <td className="py-3.5 px-4 font-mono text-[11px] text-stone-500">
                        <div>{doc.date}</div>
                        <div className="text-[10px] text-stone-400">
                          Due: {doc.validUntil}
                        </div>
                      </td>

                      {/* Total Amount */}
                      <td className="py-3.5 px-4 text-right font-mono">
                        <div className="font-bold text-stone-950 text-sm">
                          {formatCurrency(doc.totalAmount, doc.currency)}
                        </div>
                        {doc.currency === 'USD' && (
                          <div className="text-[10px] text-stone-400">
                            ≈ ₹{Math.round(doc.totalAmount * usdToInrRate).toLocaleString('en-IN')} INR
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-center space-x-1.5">
                          {/* Preview Button */}
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            className="p-1.5 text-stone-600 hover:text-stone-950 hover:bg-stone-100 rounded-lg transition-colors"
                            title="View Full Template"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {/* Instant Download PDF */}
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(doc)}
                            disabled={isDownloading}
                            className="flex items-center space-x-1 px-2.5 py-1 text-xs font-semibold bg-stone-900 hover:bg-stone-800 text-white rounded-lg transition-colors shadow-2xs"
                            title="Download PDF"
                          >
                            <Download className="w-3.5 h-3.5 text-emerald-400" />
                            <span>PDF</span>
                          </button>

                          {/* Contextual Convert or View Partner */}
                          {!isInv ? (
                            pairedDoc ? (
                              <button
                                type="button"
                                onClick={() => setPreviewDoc(pairedDoc)}
                                className="px-2 py-1 text-[11px] font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors flex items-center space-x-1"
                                title={`View paired Invoice ${pairedDoc.docNumber}`}
                              >
                                <Eye className="w-3 h-3 text-emerald-600" />
                                <span>Invoice</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleConvertToInvoice(doc)}
                                className="px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-2xs flex items-center space-x-1"
                                title="Generate Invoice from this Estimate"
                              >
                                <span>To Invoice →</span>
                              </button>
                            )
                          ) : pairedDoc ? (
                            <button
                              type="button"
                              onClick={() => setPreviewDoc(pairedDoc)}
                              className="px-2 py-1 text-[11px] font-medium text-stone-700 bg-stone-100 hover:bg-stone-200 rounded-lg transition-colors flex items-center space-x-1"
                              title={`View paired Estimate ${pairedDoc.docNumber}`}
                            >
                              <Eye className="w-3 h-3 text-stone-500" />
                              <span>Estimate</span>
                            </button>
                          ) : null}

                          {/* Edit */}
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(doc)}
                            className="p-1.5 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition-colors"
                            title="Edit Document"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete */}
                          <button
                            type="button"
                            onClick={() => setDocToDelete(doc)}
                            className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            title="Delete Document"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* =====================================================================
          DOCUMENT CREATOR / EDITOR MODAL
         ===================================================================== */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 bg-stone-950/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white border border-stone-200 rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-stone-100 flex items-center justify-between bg-stone-50">
              <div className="flex items-center space-x-3">
                <div className="w-9 h-9 rounded-xl bg-black text-white flex items-center justify-center font-bold">
                  <FileText className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-stone-900">
                    {editingDocId ? 'Edit' : 'Create'}{' '}
                    {editorDocType === 'estimate' ? 'Project Estimate' : 'Final Invoice'}
                  </h3>
                  <p className="text-xs text-stone-500">
                    Pre-filled with Artful Nest company &amp; studio branding
                  </p>
                </div>
              </div>

              {/* Mode Switcher: Form or Live Preview */}
              <div className="flex items-center space-x-2">
                <div className="flex items-center bg-stone-200/70 p-1 rounded-xl text-xs">
                  <button
                    type="button"
                    onClick={() => setEditorTab('form')}
                    className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                      editorTab === 'form'
                        ? 'bg-white text-stone-950 font-semibold shadow-xs'
                        : 'text-stone-600 hover:text-stone-950'
                    }`}
                  >
                    Edit Details
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorTab('preview')}
                    className={`px-3 py-1 rounded-lg font-medium transition-colors ${
                      editorTab === 'preview'
                        ? 'bg-white text-stone-950 font-semibold shadow-xs'
                        : 'text-stone-600 hover:text-stone-950'
                    }`}
                  >
                    Template Preview
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-200 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              {editorTab === 'preview' ? (
                /* Live Preview Mode */
                <div className="flex justify-center bg-stone-100 p-4 rounded-2xl overflow-x-auto">
                  <ProjectDocumentTemplate
                    document={currentDraftDoc}
                    usdToInrRate={usdToInrRate}
                  />
                </div>
              ) : (
                /* Form Mode */
                <div className="space-y-6">
                  {/* Top Switcher: Estimate vs Invoice */}
                  <div className="flex items-center space-x-3 p-1.5 bg-stone-100 rounded-xl max-w-sm">
                    <button
                      type="button"
                      onClick={() => {
                        setEditorDocType('estimate');
                        if (!docNumber.startsWith('AN-EST-')) {
                          setDocNumber(getNextEstimateNumber(documents));
                        }
                        if (deliverables === 'All final files delivered') {
                          setDeliverables(DEFAULT_COMPANY_PROFILE.defaultDeliverables);
                        }
                        if (!timeline) {
                          setTimeline(DEFAULT_COMPANY_PROFILE.defaultTimeline);
                        }
                        if (commercialTerms === DEFAULT_COMPANY_PROFILE.defaultInvoiceCommercialTerms) {
                          setCommercialTerms(DEFAULT_COMPANY_PROFILE.defaultCommercialTerms);
                        }
                      }}
                      className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                        editorDocType === 'estimate'
                          ? 'bg-stone-900 text-white shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Project Estimate
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditorDocType('invoice');
                        if (!docNumber.startsWith('AN-INV-')) {
                          if (estimateNumber) {
                            setDocNumber(impliedInvoiceNumber(estimateNumber) ?? getNextStandaloneInvoiceNumber(documents));
                          } else {
                            setDocNumber(getNextStandaloneInvoiceNumber(documents));
                          }
                        }
                        setTimeline('');
                        if (deliverables === DEFAULT_COMPANY_PROFILE.defaultDeliverables || !deliverables.trim()) {
                          setDeliverables('All final files delivered');
                        }
                        if (commercialTerms === DEFAULT_COMPANY_PROFILE.defaultCommercialTerms || !commercialTerms.trim()) {
                          setCommercialTerms(DEFAULT_COMPANY_PROFILE.defaultInvoiceCommercialTerms);
                        }
                      }}
                      className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                        editorDocType === 'invoice'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      Final Invoice
                    </button>
                  </div>

                  {/* 1. Document Metadata Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-stone-50 border border-stone-200 rounded-2xl">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-600 mb-1">
                        {editorDocType === 'estimate' ? 'Estimate No.' : 'Invoice No.'}
                      </label>
                      <input
                        type="text"
                        value={docNumber}
                        onChange={(e) => setDocNumber(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs font-mono font-bold bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-stone-900"
                        placeholder="AN-EST-001"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-600 mb-1">
                        Issue Date
                      </label>
                      <input
                        type="text"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-stone-900"
                        placeholder="29 Sep 2026"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-600 mb-1">
                        {editorDocType === 'estimate' ? 'Valid Until' : 'Due Date'}
                      </label>
                      <input
                        type="text"
                        value={validUntil}
                        onChange={(e) => setValidUntil(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-stone-900"
                        placeholder="29 Oct 2026"
                      />
                    </div>

                    {/* Invoice-only fields: Estimate Ref & PO */}
                    {editorDocType === 'invoice' && (
                      <>
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-600 mb-1">
                            Reference Estimate No.
                          </label>
                          <input
                            type="text"
                            value={estimateNumber}
                            onChange={(e) => setEstimateNumber(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-stone-900"
                            placeholder="AN-EST-001"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-600 mb-1">
                            Client PO No.
                          </label>
                          <input
                            type="text"
                            value={poNumber}
                            onChange={(e) => setPoNumber(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-stone-900"
                            placeholder="PO-84920"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  {/* 2. Client & Project Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    {/* Bill To */}
                    <div className="space-y-3 p-4 bg-white border border-stone-200 rounded-2xl">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-stone-900">
                        Bill To (Client Information)
                      </h4>

                      <div>
                        <label className="block text-[11px] text-stone-500 mb-1">Client Company Name</label>
                        <input
                          type="text"
                          value={clientName}
                          onChange={(e) => setClientName(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs font-semibold bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900"
                          placeholder="OMLC INC"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] text-stone-500 mb-1">Address Line 1</label>
                          <input
                            type="text"
                            value={clientAddressLine1}
                            onChange={(e) => setClientAddressLine1(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900"
                            placeholder="155 Avenue of the Americas"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-stone-500 mb-1">Floor / Suite</label>
                          <input
                            type="text"
                            value={clientAddressLine2}
                            onChange={(e) => setClientAddressLine2(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900"
                            placeholder="Floor 11"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] text-stone-500 mb-1">City &amp; Zip</label>
                          <input
                            type="text"
                            value={clientCityZip}
                            onChange={(e) => setClientCityZip(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900"
                            placeholder="New York 10013"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-stone-500 mb-1">Country</label>
                          <input
                            type="text"
                            value={clientCountry}
                            onChange={(e) => setClientCountry(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900"
                            placeholder="United States"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Project & Contact */}
                    <div className="space-y-3 p-4 bg-white border border-stone-200 rounded-2xl">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-stone-900">
                        Project &amp; Contact Information
                      </h4>

                      <div>
                        <label className="block text-[11px] text-stone-500 mb-1">Project Name / Campaign Title</label>
                        <input
                          type="text"
                          value={projectTitle}
                          onChange={(e) => setProjectTitle(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs font-semibold bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900"
                          placeholder="Creative 3D Campaign Visuals"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] text-stone-500 mb-1">Contact Person (Artful Nest)</label>
                        <input
                          type="text"
                          value={contactPerson}
                          onChange={(e) => setContactPerson(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900"
                          placeholder="Ekta Sharma, ekta.s@artfulnest.in"
                        />
                      </div>

                      {/* Currency & Tax */}
                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <div>
                          <label className="block text-[11px] text-stone-500 mb-1">Billing Currency</label>
                          <select
                            value={currency}
                            onChange={(e) => setCurrency(e.target.value as Currency)}
                            className="w-full px-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900"
                          >
                            <option value="USD">USD ($)</option>
                            <option value="INR">INR (₹)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] text-stone-500 mb-1">GST Tax (%)</label>
                          <input
                            type="number"
                            value={gstPercent}
                            onChange={(e) => setGstPercent(parseFloat(e.target.value) || 0)}
                            className="w-full px-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900 font-mono"
                            placeholder="0"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 3. Line Items Table Editor */}
                  <div className="p-4 bg-white border border-stone-200 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-stone-900">
                        Deliverables &amp; Pricing Items
                      </h4>
                      <button
                        type="button"
                        onClick={handleAddItem}
                        className="flex items-center space-x-1 px-2.5 py-1 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Line Item</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {items.map((item, idx) => (
                        <div
                          key={item.id}
                          className="flex items-center space-x-2 p-2 bg-stone-50 rounded-xl border border-stone-200/80"
                        >
                          <div className="text-xs font-mono font-semibold text-stone-400 w-5 text-center">
                            {idx + 1}
                          </div>
                          <div className="flex-1">
                            <input
                              type="text"
                              placeholder="Description of deliverable / service"
                              value={item.description}
                              onChange={(e) => handleUpdateItem(item.id, 'description', e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-stone-900"
                            />
                          </div>
                          <div className="w-20">
                            <input
                              type="number"
                              placeholder="Qty"
                              value={item.qty}
                              onChange={(e) => handleUpdateItem(item.id, 'qty', e.target.value)}
                              className="w-full px-2 py-1.5 text-xs text-center font-mono bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-stone-900"
                            />
                          </div>
                          <div className="w-28">
                            <input
                              type="number"
                              placeholder="Rate"
                              value={item.rate}
                              onChange={(e) => handleUpdateItem(item.id, 'rate', e.target.value)}
                              className="w-full px-2 py-1.5 text-xs text-right font-mono bg-white border border-stone-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-stone-900"
                            />
                          </div>
                          <div className="w-28 text-right font-mono font-bold text-xs text-stone-900 px-2">
                            {formatCurrency(item.amount, currency)}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            disabled={items.length <= 1}
                            className="p-1.5 text-stone-400 hover:text-rose-600 disabled:opacity-30 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* Calculated Totals Summary */}
                    <div className="pt-3 border-t border-stone-100 flex justify-end">
                      <div className="w-64 space-y-1 text-xs">
                        <div className="flex justify-between text-stone-500">
                          <span>Subtotal:</span>
                          <span className="font-mono font-semibold text-stone-900">
                            {formatCurrency(subtotal, currency)}
                          </span>
                        </div>
                        {gstPercent > 0 && (
                          <div className="flex justify-between text-stone-500">
                            <span>GST ({gstPercent}%):</span>
                            <span className="font-mono font-semibold text-stone-900">
                              {formatCurrency(gstAmount, currency)}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between text-sm font-bold text-stone-950 pt-1 border-t border-stone-200">
                          <span>Total ({currency}):</span>
                          <span className="font-mono text-base">
                            {formatCurrency(totalAmount, currency)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 4. Terms, Deliverables & Timeline Clauses */}
                  <div
                    className={`grid grid-cols-1 ${
                      editorDocType === 'estimate' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                    } gap-4`}
                  >
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 mb-1">
                        Deliverables Notes
                      </label>
                      <textarea
                        rows={3}
                        value={deliverables}
                        onChange={(e) => setDeliverables(e.target.value)}
                        placeholder={editorDocType === 'invoice' ? 'All final files delivered' : 'Deliverables description'}
                        className="w-full p-2.5 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900"
                      />
                    </div>

                    {editorDocType === 'estimate' && (
                      <div>
                        <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 mb-1">
                          Production Timeline
                        </label>
                        <textarea
                          rows={3}
                          value={timeline}
                          onChange={(e) => setTimeline(e.target.value)}
                          className="w-full p-2.5 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-stone-700 mb-1">
                        Commercial Terms
                      </label>
                      <textarea
                        rows={3}
                        value={commercialTerms}
                        onChange={(e) => setCommercialTerms(e.target.value)}
                        className="w-full p-2.5 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:bg-white focus:outline-none focus:ring-1 focus:ring-stone-900"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 sm:p-5 border-t border-stone-200 bg-stone-50 flex items-center justify-between">
              <div className="text-xs text-stone-500 font-mono">
                Total: <strong className="text-stone-900">{formatCurrency(totalAmount, currency)}</strong>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-stone-600 hover:text-stone-900 rounded-xl hover:bg-stone-200 transition-colors"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  id="save-document-btn"
                  onClick={handleSaveDocument}
                  className="px-5 py-2 text-xs font-semibold bg-stone-900 hover:bg-stone-800 text-white rounded-xl transition-all shadow-md flex items-center space-x-1.5"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>{editingDocId ? 'Save' : 'Generate'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          DOCUMENT PREVIEW & PRINT/DOWNLOAD MODAL
         ===================================================================== */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white border border-stone-200 rounded-3xl max-w-4xl w-full max-h-[94vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 border-b border-stone-200 flex items-center justify-between bg-stone-900 text-white">
              <div className="flex items-center space-x-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-white/20 text-white">
                  {previewDoc.type === 'invoice' ? 'INVOICE' : 'ESTIMATE'}
                </span>
                <span className="font-mono font-bold text-sm">
                  {previewDoc.docNumber}
                </span>
                <span className="text-stone-400 text-xs">• {previewDoc.clientName}</span>
              </div>

              <div className="flex items-center space-x-2">
                {/* Download PDF Button */}
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(previewDoc)}
                  disabled={isDownloading}
                  className="flex items-center space-x-1.5 px-3.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl transition-colors shadow-sm disabled:opacity-50"
                >
                  <Download className="w-4 h-4 text-white" />
                  <span>{isDownloading ? 'Generating...' : 'Download PDF'}</span>
                </button>

                {/* Print Button */}
                <button
                  type="button"
                  onClick={handlePrint}
                  className="flex items-center space-x-1 px-3 py-1.5 text-xs font-medium bg-stone-800 hover:bg-stone-700 text-stone-200 rounded-xl transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>

                {/* Edit Button */}
                <button
                  type="button"
                  onClick={() => {
                    handleOpenEdit(previewDoc);
                    setPreviewDoc(null);
                  }}
                  className="flex items-center space-x-1 px-3 py-1.5 text-xs font-medium bg-stone-800 hover:bg-stone-700 text-stone-200 rounded-xl transition-colors"
                  title="Edit Document"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>

                {/* Delete Button */}
                <button
                  type="button"
                  onClick={() => setDocToDelete(previewDoc)}
                  className="flex items-center space-x-1 px-3 py-1.5 text-xs font-medium bg-rose-950/60 hover:bg-rose-900/80 text-rose-200 rounded-xl transition-colors"
                  title="Delete Document"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                  <span>Delete</span>
                </button>

                {/* Close Button */}
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 text-stone-400 hover:text-white rounded-lg hover:bg-stone-800 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body: The High-Fidelity Printable Template */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-stone-100 flex justify-center">
              <ProjectDocumentTemplate
                ref={modalTemplateRef}
                document={previewDoc}
                usdToInrRate={usdToInrRate}
              />
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          DELETE CONFIRMATION WARNING MODAL
         ===================================================================== */}
      {docToDelete && (
        <div className="fixed inset-0 z-60 bg-stone-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-3xl max-w-md w-full p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start space-x-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 flex items-center justify-center shrink-0 text-rose-600">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-stone-900">
                  Delete {docToDelete.type === 'invoice' ? 'Invoice' : 'Estimate'}?
                </h3>
                <p className="text-xs text-stone-500 mt-1.5 leading-relaxed">
                  Are you sure you want to permanently delete{' '}
                  <span className="font-mono font-semibold text-stone-900">
                    {docToDelete.docNumber}
                  </span>{' '}
                  for <strong className="text-stone-800">{docToDelete.clientName}</strong>?
                  This action cannot be undone.
                </p>

                <div className="mt-6 flex items-center justify-end space-x-2">
                  <button
                    type="button"
                    onClick={() => setDocToDelete(null)}
                    disabled={isDeleting}
                    className="px-4 py-2 text-xs font-medium text-stone-600 hover:text-stone-900 rounded-xl hover:bg-stone-100 transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDelete}
                    disabled={isDeleting}
                    className="px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-xl transition-all shadow-md flex items-center space-x-1.5 disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4 text-white" />
                    <span>{isDeleting ? 'Deleting...' : 'Yes, Delete'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Offscreen container for rendering document when downloading PDF directly from list */}
      {activeDownloadDoc && (
        <div
          style={{
            position: 'fixed',
            left: '-9999px',
            top: '0',
            width: '794px',
            pointerEvents: 'none',
            zIndex: -9999,
          }}
        >
          <ProjectDocumentTemplate
            ref={directDownloadRef}
            document={activeDownloadDoc}
            usdToInrRate={usdToInrRate}
          />
        </div>
      )}
    </div>
  );
};
