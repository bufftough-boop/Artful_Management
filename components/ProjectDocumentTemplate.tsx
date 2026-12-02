'use client';

import React from 'react';
import { ProjectDocument, ProjectDocItem } from '@/lib/types';
import { formatCurrency } from '@/lib/currency';

interface ProjectDocumentTemplateProps {
  document: ProjectDocument;
  usdToInrRate?: number;
}

/**
 * Paginates items into page batches based on visual row weights
 * so multi-page documents expand naturally onto new pages without clipping.
 */
function paginateDocumentItems(items: ProjectDocItem[]): ProjectDocItem[][] {
  if (items.length === 0) {
    return [[]];
  }

  // Calculate approximate row weight: 1 line description = 1, longer descriptions add weight
  const weights = items.map((item) => {
    const lines = (item.description || '').split('\n').length;
    const len = (item.description || '').length;
    return Math.max(lines, Math.ceil(len / 55), 1);
  });

  const totalWeight = weights.reduce((a, b) => a + b, 0);

  // If total weight is <= 5 and 5 or fewer items, all fit on 1 single page
  if (totalWeight <= 5 && items.length <= 5) {
    return [items];
  }

  const pages: ProjectDocItem[][] = [];
  let currentBatch: ProjectDocItem[] = [];
  let currentWeight = 0;

  // Page 1 budget: max weight ~6-7
  let maxWeight = totalWeight > 6 ? 6 : Math.ceil(totalWeight / 2);

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const w = weights[i];

    if (currentBatch.length > 0 && currentWeight + w > maxWeight) {
      pages.push(currentBatch);
      currentBatch = [item];
      currentWeight = w;
      // Subsequent pages (with compact continuation header) can accommodate up to 10 weight units
      maxWeight = 10;
    } else {
      currentBatch.push(item);
      currentWeight += w;
    }
  }

  if (currentBatch.length > 0) {
    pages.push(currentBatch);
  }

  return pages;
}

export const ProjectDocumentTemplate = React.forwardRef<
  HTMLDivElement,
  ProjectDocumentTemplateProps
>(({ document: doc }, ref) => {
  const isInvoice = doc.type === 'invoice';
  const currency = doc.currency || 'USD';

  // Paginate items into pages
  const pagedItems = React.useMemo(() => {
    return paginateDocumentItems(doc.items || []);
  }, [doc.items]);

  const totalPages = pagedItems.length;

  // Clean commercial terms: remove remittance advice line for invoices if present, and ensure 3 rounds of revisions for estimates
  const displayCommercialTerms = React.useMemo(() => {
    let terms = doc.commercialTerms;
    if (!terms) {
      return isInvoice
        ? `• Final Invoice\n• Payment: 100% within 30 days of invoice date\n• Wire Transfer / ACH directly to the HDFC Bank account detailed below.`
        : `• Payment: 100% within 30 days of final delivery.\n• Estimate includes 3 rounds of revisions within the agreed scope.\n• Additional work or out-of-scope changes will be quoted separately.\n• This estimate is valid for 30 days from the issue date.`;
    }
    if (isInvoice) {
      return terms
        .split('\n')
        .filter(
          (line) =>
            !line.toLowerCase().includes('remittance advice') &&
            !line.toLowerCase().includes('kindly reference invoice no')
        )
        .join('\n');
    }
    return terms.replace(/2 rounds of revision/gi, '3 rounds of revision');
  }, [doc.commercialTerms, isInvoice]);

  // GST display condition: Only show if percent and amount are greater than 0
  const showGst = Boolean((doc.gstPercent || 0) > 0 && (doc.gstAmount || 0) > 0);

  return (
    <div
      ref={ref}
      id="printable-project-document"
      className="pdf-document-container flex flex-col gap-8 print:gap-0"
      style={{
        boxSizing: 'border-box',
        width: '794px',
        margin: '0 auto',
      }}
    >
      {pagedItems.map((pageItems, pageIndex) => {
        const isFirstPage = pageIndex === 0;
        const isLastPage = pageIndex === totalPages - 1;

        // If single page, ensure at least 4 display rows for a balanced aesthetic
        const minRows = totalPages === 1 ? Math.max(pageItems.length, 4) : pageItems.length;
        const displayRows = [];
        for (let i = 0; i < minRows; i++) {
          displayRows.push(pageItems[i] || null);
        }

        return (
          <div
            key={pageIndex}
            className="pdf-page bg-white text-stone-900 font-sans w-full max-w-[794px] mx-auto shadow-md border border-stone-200 print:border-none print:shadow-none print:break-after-page"
            style={{
              width: '794px',
              minHeight: '1123px',
              height: '1123px',
              maxHeight: '1123px',
              boxSizing: 'border-box',
              backgroundColor: '#ffffff',
              color: '#111827',
              fontFamily:
                '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
              WebkitFontSmoothing: 'antialiased',
              MozOsxFontSmoothing: 'grayscale',
              textRendering: 'geometricPrecision',
              padding: '42px 48px',
              display: 'flex',
              flexDirection: 'column',
              position: 'relative',
              margin: '0 auto',
            }}
          >
            {/* ==============================================================
                PAGE HEADER: Full Branding on Page 1, Continuation on Subsequent
               ============================================================== */}
            {isFirstPage ? (
              <>
                {/* 1. Full Studio Header Banner */}
                <div
                  className="relative overflow-hidden bg-black text-white rounded-none flex items-center justify-between"
                  style={{
                    position: 'relative',
                    overflow: 'hidden',
                    backgroundColor: '#000000',
                    color: '#ffffff',
                    padding: '22px 28px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    boxSizing: 'border-box',
                  }}
                >
                  {/* Branding: ARTFUL NEST (not bold) with CGI tagline and www.artfulnest.in on same line */}
                  <div style={{ position: 'relative', zIndex: 10, width: '100%' }}>
                    <h1
                      style={{
                        fontSize: '22px',
                        fontWeight: 400,
                        letterSpacing: '0.11em',
                        color: '#ffffff',
                        textTransform: 'uppercase',
                        margin: 0,
                        lineHeight: 1.2,
                      }}
                    >
                      ARTFUL&nbsp;&nbsp;NEST
                    </h1>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginTop: '5px',
                        fontSize: '10px',
                        fontWeight: 600,
                        letterSpacing: '0.08em',
                        color: '#d1d5db',
                        width: '100%',
                      }}
                    >
                      <span style={{ textTransform: 'uppercase' }}>
                        CGI &nbsp;|&nbsp; VISUALISATION &nbsp;|&nbsp; CREATIVE PRODUCTION
                      </span>
                      <span style={{ textTransform: 'lowercase', letterSpacing: '0.06em' }}>
                        www.artfulnest.in
                      </span>
                    </div>
                  </div>

                  {/* Right CGI Atmosphere Glow */}
                  <div
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: 0,
                      bottom: 0,
                      width: '280px',
                      pointerEvents: 'none',
                      opacity: 0.85,
                      background:
                        'radial-gradient(circle at 100% 50%, rgba(255,255,255,0.22) 0%, rgba(140,170,220,0.12) 35%, rgba(0,0,0,0) 70%)',
                    }}
                  >
                    <div
                      style={{
                        position: 'absolute',
                        right: '16px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        width: '180px',
                        height: '180px',
                        borderRadius: '9999px',
                        border: '1px solid rgba(255,255,255,0.2)',
                        boxShadow: 'inset -2px 0 16px rgba(255,255,255,0.3)',
                      }}
                    />
                  </div>
                </div>

                {/* 2. Document Title & Date Row */}
                <div
                  style={{
                    marginTop: '22px',
                    marginBottom: '16px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-end',
                  }}
                >
                  <h2
                    style={{
                      fontSize: '28px',
                      fontWeight: 900,
                      letterSpacing: '-0.02em',
                      color: '#111827',
                      textTransform: 'uppercase',
                      margin: 0,
                      lineHeight: 1.1,
                    }}
                  >
                    {isInvoice ? 'INVOICE' : 'PROJECT ESTIMATE'}
                  </h2>

                  {/* Date aligned with Title and directly above VALID UNTIL */}
                  <div style={{ textAlign: 'right' }}>
                    <span
                      style={{
                        display: 'block',
                        fontSize: '10px',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        color: '#4b5563',
                        marginBottom: '2px',
                      }}
                    >
                      DATE
                    </span>
                    <span
                      style={{
                        color: '#111827',
                        fontWeight: 600,
                        fontSize: '13px',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {doc.date}
                    </span>
                  </div>
                </div>

                {/* 3. Top Metadata Bar */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    fontSize: '12px',
                    paddingBottom: '16px',
                    borderBottom: '1px solid #e5e7eb',
                    boxSizing: 'border-box',
                  }}
                >
                  <div>
                    <span
                      style={{
                        display: 'block',
                        fontSize: '10px',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        color: '#4b5563',
                        marginBottom: '2px',
                      }}
                    >
                      {isInvoice ? 'INVOICE NO.' : 'ESTIMATE NO.'}
                    </span>
                    <span
                      style={{
                        fontWeight: 700,
                        color: '#111827',
                        fontSize: '13px',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {doc.docNumber}
                    </span>

                    {isInvoice && doc.estimateNumber && (
                      <div style={{ marginTop: '8px' }}>
                        <span
                          style={{
                            display: 'block',
                            fontSize: '10px',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.08em',
                            color: '#4b5563',
                            marginBottom: '2px',
                          }}
                        >
                          ESTIMATE NO.
                        </span>
                        <span
                          style={{
                            color: '#1f2937',
                            fontWeight: 600,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {doc.estimateNumber}
                        </span>
                      </div>
                    )}

                    {isInvoice && doc.poNumber && (
                      <div style={{ marginTop: '8px' }}>
                        <span
                          style={{
                            display: 'block',
                            fontSize: '10px',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.08em',
                            color: '#4b5563',
                            marginBottom: '2px',
                          }}
                        >
                          PO NO :
                        </span>
                        <span
                          style={{
                            color: '#1f2937',
                            fontWeight: 600,
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {doc.poNumber}
                        </span>
                      </div>
                    )}
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <span
                      style={{
                        display: 'block',
                        fontSize: '10px',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        color: '#4b5563',
                        marginBottom: '2px',
                      }}
                    >
                      {isInvoice ? 'DUE DATE / VALID UNTIL' : 'VALID UNTIL'}
                    </span>
                    <span
                      style={{
                        color: '#111827',
                        fontWeight: 600,
                        fontSize: '12px',
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {doc.validUntil}
                    </span>
                  </div>
                </div>

                {/* 4. BILL TO & FROM Section */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '36px',
                    marginTop: '18px',
                    marginBottom: '18px',
                    fontSize: '12px',
                    boxSizing: 'border-box',
                  }}
                >
                  {/* Bill To */}
                  <div>
                    <span
                      style={{
                        display: 'block',
                        fontSize: '10px',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        color: '#4b5563',
                        marginBottom: '6px',
                      }}
                    >
                      BILL TO
                    </span>
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '2px',
                        color: '#374151',
                      }}
                    >
                      <div
                        style={{
                          fontWeight: 800,
                          fontSize: '13px',
                          color: '#111827',
                          textTransform: 'uppercase',
                        }}
                      >
                        {doc.clientName || 'CLIENT NAME'}
                      </div>
                      {doc.clientAddressLine1 && <div>{doc.clientAddressLine1}</div>}
                      {doc.clientAddressLine2 && <div>{doc.clientAddressLine2}</div>}
                      {doc.clientCityZip && <div>{doc.clientCityZip}</div>}
                      {doc.clientCountry && <div>{doc.clientCountry}</div>}
                    </div>
                  </div>

                  {/* From (Shifted to right) */}
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-end',
                      textAlign: 'right',
                    }}
                  >
                    <span
                      style={{
                        display: 'block',
                        fontSize: '10px',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        color: '#4b5563',
                        marginBottom: '6px',
                      }}
                    >
                      FROM
                    </span>
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-end',
                        gap: '2px',
                        color: '#374151',
                      }}
                    >
                      <div
                        style={{
                          fontWeight: 800,
                          fontSize: '13px',
                          color: '#111827',
                        }}
                      >
                        {doc.fromLegalName || 'TFS Media Pvt. Ltd.'}
                      </div>
                      <div>{doc.fromAddressLine1 || 'KG-1/599, Vikas Puri'}</div>
                      <div>{doc.fromAddressLine2 || 'New Delhi - 110018, India'}</div>
                      <div>{doc.fromPhone || 'Ph: +91-120-4048380'}</div>
                      <div>GST: {doc.fromGst || '07AAGCT3860L1ZY'}</div>
                    </div>
                  </div>
                </div>

                {/* 5. PROJECT & CONTACT PERSON Shaded Strip */}
                <div
                  style={{
                    backgroundColor: '#f9fafb',
                    borderTop: '1px solid #e5e7eb',
                    borderBottom: '1px solid #e5e7eb',
                    padding: '12px 18px',
                    marginBottom: '18px',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '20px',
                    fontSize: '12px',
                    boxSizing: 'border-box',
                  }}
                >
                  <div>
                    <span
                      style={{
                        display: 'block',
                        fontSize: '10px',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        color: '#4b5563',
                        marginBottom: '2px',
                      }}
                    >
                      PROJECT
                    </span>
                    <span style={{ fontWeight: 700, color: '#111827' }}>
                      {doc.projectTitle || 'Project Name / Campaign Title'}
                    </span>
                  </div>
                  <div
                    style={{
                      textAlign: 'right',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-end',
                    }}
                  >
                    <span
                      style={{
                        display: 'block',
                        fontSize: '10px',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        color: '#4b5563',
                        marginBottom: '2px',
                      }}
                    >
                      CONTACT PERSON
                    </span>
                    <span style={{ color: '#374151', fontWeight: 500 }}>
                      {doc.contactPerson || 'Ekta Sharma, ekta.s@artfulnest.in'}
                    </span>
                  </div>
                </div>
              </>
            ) : (
              /* Continuation Header on Pages 2, 3, etc. */
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  backgroundColor: '#000000',
                  color: '#ffffff',
                  padding: '12px 20px',
                  marginBottom: '20px',
                  boxSizing: 'border-box',
                }}
              >
                <div>
                  <span
                    style={{
                      fontWeight: 400,
                      letterSpacing: '0.11em',
                      textTransform: 'uppercase',
                      fontSize: '13px',
                      color: '#ffffff',
                    }}
                  >
                    ARTFUL&nbsp;&nbsp;NEST
                  </span>
                  <span
                    style={{
                      color: '#9ca3af',
                      fontSize: '11px',
                      marginLeft: '14px',
                      fontWeight: 500,
                    }}
                  >
                    {isInvoice ? 'INVOICE' : 'PROJECT ESTIMATE'}: {doc.docNumber}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
                  <span
                    style={{
                      fontSize: '10px',
                      color: '#9ca3af',
                      letterSpacing: '0.06em',
                      textTransform: 'lowercase',
                    }}
                  >
                    www.artfulnest.in
                  </span>
                  <span
                    style={{
                      fontSize: '11px',
                      color: '#d1d5db',
                      fontWeight: 600,
                      letterSpacing: '0.05em',
                    }}
                  >
                    Page {pageIndex + 1} of {totalPages}
                  </span>
                </div>
              </div>
            )}

            {/* ==============================================================
                6. Line Items Table (Natural expansion for this page)
               ============================================================== */}
            <div
              style={{
                border: '1px solid #e5e7eb',
                overflow: 'hidden',
                marginBottom: isLastPage ? '20px' : 'auto',
                boxSizing: 'border-box',
              }}
            >
              {/* Table Header */}
              <div
                style={{
                  backgroundColor: '#000000',
                  color: '#ffffff',
                  fontSize: '10px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  display: 'flex',
                  alignItems: 'center',
                  padding: '10px 14px',
                  boxSizing: 'border-box',
                }}
              >
                <div style={{ flex: 1 }}>DESCRIPTION</div>
                <div style={{ width: '60px', textAlign: 'center' }}>QTY</div>
                <div style={{ width: '130px', textAlign: 'right' }}>
                  RATE ({currency})
                </div>
                <div style={{ width: '130px', textAlign: 'right' }}>
                  AMOUNT ({currency})
                </div>
              </div>

              {/* Table Rows for this page */}
              <div style={{ fontSize: '12px' }}>
                {displayRows.map((item, idx) => (
                  <div
                    key={item ? item.id || idx : `empty-${idx}`}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      padding: '10px 14px',
                      borderBottom:
                        idx === displayRows.length - 1 ? 'none' : '1px solid #f3f4f6',
                      boxSizing: 'border-box',
                      minHeight: '36px',
                    }}
                  >
                    {item ? (
                      <>
                        <div
                          style={{
                            flex: 1,
                            fontWeight: 500,
                            color: '#111827',
                            paddingRight: '12px',
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word',
                            lineHeight: 1.4,
                          }}
                        >
                          {item.description}
                        </div>
                        <div
                          style={{
                            width: '60px',
                            textAlign: 'center',
                            color: '#4b5563',
                            fontWeight: 600,
                            paddingTop: '1px',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {item.qty}
                        </div>
                        <div
                          style={{
                            width: '130px',
                            textAlign: 'right',
                            color: '#374151',
                            fontWeight: 500,
                            paddingTop: '1px',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {formatCurrency(item.rate, currency)}
                        </div>
                        <div
                          style={{
                            width: '130px',
                            textAlign: 'right',
                            fontWeight: 700,
                            color: '#111827',
                            paddingTop: '1px',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {formatCurrency(item.amount, currency)}
                        </div>
                      </>
                    ) : (
                      <>
                        <div style={{ flex: 1, color: '#d1d5db', fontStyle: 'italic' }}>
                          –
                        </div>
                        <div style={{ width: '60px', textAlign: 'center', color: '#d1d5db' }}>
                          –
                        </div>
                        <div style={{ width: '130px', textAlign: 'right', color: '#d1d5db' }}>
                          –
                        </div>
                        <div style={{ width: '130px', textAlign: 'right', color: '#d1d5db' }}>
                          –
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* ==============================================================
                PAGE FOOTER / CLOSING SECTION
                If this is an intermediate page, show continuation indicator.
                If this is the LAST page, show Totals, Terms, and Full Signatory Footer.
               ============================================================== */}
            {!isLastPage ? (
              <div
                style={{
                  borderTop: '1px solid #e5e7eb',
                  paddingTop: '14px',
                  marginTop: 'auto',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '11px',
                  color: '#6b7280',
                  boxSizing: 'border-box',
                }}
              >
                <span style={{ fontStyle: 'italic' }}>
                  Continued on Page {pageIndex + 2}...
                </span>
                <span style={{ fontWeight: 600 }}>
                  Page {pageIndex + 1} of {totalPages}
                </span>
              </div>
            ) : (
              <>
                {/* 7. Totals Box (NO GST 0%, NO Equivalent) */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'flex-end',
                    marginBottom: '20px',
                    boxSizing: 'border-box',
                  }}
                >
                  <div
                    style={{
                      width: '280px',
                      fontSize: '12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '2px 0',
                        color: '#4b5563',
                      }}
                    >
                      <span
                        style={{
                          fontWeight: 600,
                          textTransform: 'uppercase',
                          fontSize: '11px',
                        }}
                      >
                        SUBTOTAL
                      </span>
                      <span
                        style={{
                          fontWeight: 700,
                          color: '#111827',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {formatCurrency(doc.subtotal, currency)}
                      </span>
                    </div>

                    {/* GST Line: Only show if percent and amount are greater than 0 */}
                    {showGst && (
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          padding: '2px 0',
                          color: '#4b5563',
                          borderTop: '1px solid #f3f4f6',
                        }}
                      >
                        <span
                          style={{
                            fontWeight: 600,
                            textTransform: 'uppercase',
                            fontSize: '11px',
                          }}
                        >
                          GST ({doc.gstPercent}%)
                        </span>
                        <span
                          style={{
                            fontWeight: 700,
                            color: '#111827',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {formatCurrency(doc.gstAmount || 0, currency)}
                        </span>
                      </div>
                    )}

                    <div
                      style={{
                        backgroundColor: '#000000',
                        color: '#ffffff',
                        padding: '10px 14px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontWeight: 800,
                        fontSize: '13px',
                        boxSizing: 'border-box',
                      }}
                    >
                      <span style={{ letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                        TOTAL ({currency})
                      </span>
                      <span
                        style={{
                          fontSize: '15px',
                          fontWeight: 800,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {formatCurrency(doc.totalAmount, currency)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 8. Terms, Deliverables & Timeline Section */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '36px',
                    borderTop: '1px solid #e5e7eb',
                    paddingTop: '18px',
                    marginBottom: '20px',
                    fontSize: '12px',
                    boxSizing: 'border-box',
                  }}
                >
                  {/* Left Column: Deliverables & Timeline */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          letterSpacing: '0.08em',
                          color: '#111827',
                          fontSize: '11px',
                          marginBottom: '6px',
                        }}
                      >
                        <span
                          style={{
                            display: 'inline-block',
                            width: '9px',
                            height: '9px',
                            border: '1px solid #374151',
                            backgroundColor: '#ffffff',
                          }}
                        />
                        <span>DELIVERABLES</span>
                      </div>
                      <p style={{ color: '#374151', lineHeight: 1.55, margin: 0 }}>
                        {doc.deliverables || 'List key deliverables, formats and specifications.'}
                      </p>
                    </div>

                    {/* Timeline is removed from invoices as requested. Shown for estimates only if specified */}
                    {!isInvoice && doc.timeline && (
                      <div>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            fontWeight: 800,
                            textTransform: 'uppercase',
                            letterSpacing: '0.08em',
                            color: '#111827',
                            fontSize: '11px',
                            marginBottom: '6px',
                          }}
                        >
                          <span
                            style={{
                              display: 'inline-block',
                              width: '9px',
                              height: '9px',
                              border: '1px solid #374151',
                              backgroundColor: '#ffffff',
                            }}
                          />
                          <span>TIMELINE</span>
                        </div>
                        <p style={{ color: '#374151', lineHeight: 1.55, margin: 0 }}>
                          {doc.timeline}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Right Column: Commercial Terms */}
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontWeight: 800,
                        textTransform: 'uppercase',
                        letterSpacing: '0.08em',
                        color: '#111827',
                        fontSize: '11px',
                        marginBottom: '6px',
                      }}
                    >
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: '9px',
                          height: '9px',
                          border: '1px solid #111827',
                          backgroundColor: '#111827',
                          color: '#ffffff',
                          fontSize: '7px',
                          lineHeight: 1,
                        }}
                      >
                        ≡
                      </span>
                      <span>COMMERCIAL TERMS</span>
                    </div>
                    <div
                      style={{
                        color: '#374151',
                        lineHeight: 1.55,
                        whiteSpace: 'pre-line',
                      }}
                    >
                      {displayCommercialTerms}
                    </div>
                  </div>
                </div>

                {/* 9. Final Footer Section */}
                <div
                  style={{
                    borderTop: '1px solid #e5e7eb',
                    paddingTop: '18px',
                    marginTop: 'auto',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-end',
                    fontSize: '11px',
                    color: '#4b5563',
                    boxSizing: 'border-box',
                  }}
                >
                  {/* Left Footer Details: Blank for Estimate, Bank/Company details for Invoice */}
                  {isInvoice ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      <div
                        style={{
                          fontWeight: 800,
                          color: '#111827',
                          fontSize: '11px',
                          textTransform: 'uppercase',
                          letterSpacing: '0.06em',
                        }}
                      >
                        Account Details
                      </div>

                      {/* Invoice Banking Details */}
                      <div
                        style={{
                          paddingTop: '4px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '2px',
                          fontSize: '10.5px',
                          color: '#4b5563',
                        }}
                      >
                        <div>
                          GST: {doc.fromGst || '07AAGCT3860L1ZY'} &nbsp; PAN:{' '}
                          {doc.fromPan || 'AAGCT3860L'}
                        </div>
                        <div style={{ fontVariantNumeric: 'tabular-nums' }}>
                          Account no. {doc.fromAccountNo || '50200084057147'}
                        </div>
                        <div>IFSC: {doc.fromIfsc || 'HDFC0001408'}</div>
                        <div style={{ color: '#6b7280' }}>
                          Branch:{' '}
                          {doc.fromBranch ||
                            'G-149, Vikas Puri, New Delhi-110018, India'}
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Blank left side in Estimate as requested */
                    <div style={{ flex: 1 }} />
                  )}

                  {/* Right Footer Signatory: Full company & address for Invoice; Signatory only for Estimate */}
                  <div
                    style={{
                      textAlign: 'right',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '2px',
                      fontSize: '10px',
                      color: '#4b5563',
                    }}
                  >
                    {isInvoice && (
                      <>
                        <div
                          style={{
                            fontWeight: 800,
                            color: '#111827',
                            fontSize: '12px',
                            paddingBottom: '2px',
                          }}
                        >
                          {doc.fromCompanyName || 'Artful Nest'}
                        </div>
                        <div
                          style={{
                            fontWeight: 600,
                            color: '#1f2937',
                            fontSize: '11px',
                          }}
                        >
                          {doc.fromLegalName || 'TFS Media Pvt. Ltd.'}
                        </div>
                        <div>
                          {doc.fromAddressLine1 || 'KG-1/599, Vikas Puri'},{' '}
                          {doc.fromAddressLine2 || 'New Delhi - 110018, India'}
                        </div>
                        <div>
                          {doc.fromPhone || 'Ph: +91-120-4048380'} | GST:{' '}
                          {doc.fromGst || '07AAGCT3860L1ZY'}
                        </div>
                      </>
                    )}
                    <div
                      style={{
                        fontWeight: 600,
                        color: '#111827',
                        paddingTop: isInvoice ? '4px' : '0px',
                      }}
                    >
                      Authorised Signatory:{' '}
                      {doc.fromAuthorisedSignatory || 'Kishan Das, Director'}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
});

ProjectDocumentTemplate.displayName = 'ProjectDocumentTemplate';
