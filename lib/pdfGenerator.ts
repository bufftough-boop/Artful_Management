import jsPDF from 'jspdf';
import { toPng } from 'html-to-image';
import html2canvas from 'html2canvas-pro';

/**
 * Injects an invisible, vector-precise text layer into the PDF page
 * at the exact coordinates of every word in the DOM.
 * This makes the resulting PDF 100% selectable, searchable, and copyable,
 * while preserving the native visual fidelity of the browser preview.
 */
function addSelectableTextLayer(
  pdf: jsPDF,
  pageEl: HTMLElement,
  pageWidthMm = 210,
  pageHeightMm = 297
): void {
  try {
    const containerRect = pageEl.getBoundingClientRect();
    if (!containerRect.width || !containerRect.height) return;

    const scaleX = pageWidthMm / containerRect.width;
    const scaleY = pageHeightMm / containerRect.height;

    const walker = document.createTreeWalker(
      pageEl,
      NodeFilter.SHOW_TEXT,
      null
    );

    let node: Node | null;
    while ((node = walker.nextNode())) {
      const rawText = node.textContent;
      if (!rawText || !rawText.trim()) continue;

      const parent = node.parentElement;
      if (!parent) continue;

      const computed = window.getComputedStyle(parent);
      if (
        computed.display === 'none' ||
        computed.visibility === 'hidden' ||
        parseFloat(computed.opacity || '1') === 0
      ) {
        continue;
      }

      const isMono =
        computed.fontFamily.toLowerCase().includes('mono') ||
        computed.fontFamily.toLowerCase().includes('consolas');
      const isBold =
        parseInt(computed.fontWeight, 10) >= 600 ||
        computed.fontWeight.toLowerCase() === 'bold';

      const fontSizePx = parseFloat(computed.fontSize) || 12;
      const fontSizePt = Math.max(fontSizePx * 0.75, 5);

      pdf.setFont(isMono ? 'courier' : 'helvetica', isBold ? 'bold' : 'normal');
      pdf.setFontSize(fontSizePt);

      // Match each word token
      const regex = /\S+/g;
      let match: RegExpExecArray | null;

      while ((match = regex.exec(rawText)) !== null) {
        const word = match[0];
        const start = match.index;
        const end = regex.lastIndex;

        try {
          const range = document.createRange();
          range.setStart(node, start);
          range.setEnd(node, end);
          const rect = range.getBoundingClientRect();

          if (rect.width > 0 && rect.height > 0) {
            const xMm = (rect.left - containerRect.left) * scaleX;
            // Baseline sits ~80% down from the top of the line bounding box
            const yMm =
              (rect.top - containerRect.top) * scaleY +
              rect.height * scaleY * 0.8;

            pdf.text(word, xMm, yMm, { renderingMode: 'invisible' });
          }
        } catch {
          // Skip if range measurement fails on a specific token
        }
      }
    }
  } catch (err) {
    console.warn('Could not add selectable text layer:', err);
  }
}

/**
 * Exports an HTML document (single page or multi-page) to an A4 PDF document
 * with crystal clear visual layout and 100% selectable text.
 */
export async function exportElementToPdf(
  element: HTMLElement,
  fileName: string
): Promise<void> {
  try {
    // 1. Find all distinct pages inside the document (.pdf-page)
    const pageElements = Array.from(
      element.querySelectorAll<HTMLElement>('.pdf-page')
    );
    const pagesToRender = pageElements.length > 0 ? pageElements : [element];

    // Standard A4 PDF (210mm x 297mm)
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pdfWidth = pdf.internal.pageSize.getWidth(); // 210mm
    const pdfHeight = pdf.internal.pageSize.getHeight(); // 297mm

    for (let i = 0; i < pagesToRender.length; i++) {
      const pageEl = pagesToRender[i];

      // Add a new page for pages after the first
      if (i > 0) {
        pdf.addPage();
      }

      let dataUrl = '';

      try {
        // Primary: html-to-image SVG foreignObject rendering for true vector fonts
        dataUrl = await toPng(pageEl, {
          quality: 1.0,
          pixelRatio: 2.5,
          backgroundColor: '#ffffff',
          skipFonts: true,
          cacheBust: true,
          style: {
            border: 'none',
            boxShadow: 'none',
            margin: '0',
            opacity: '1',
            visibility: 'visible',
          },
        });
      } catch (err) {
        console.warn('html-to-image page render failed, falling back to html2canvas-pro:', err);
        const canvas = await html2canvas(pageEl, {
          scale: 2.5,
          useCORS: true,
          logging: false,
          backgroundColor: '#ffffff',
          width: pageEl.offsetWidth || 794,
          height: pageEl.offsetHeight || 1123,
          onclone: (_, clonedEl) => {
            if (clonedEl) {
              clonedEl.style.opacity = '1';
              clonedEl.style.visibility = 'visible';
              clonedEl.style.border = 'none';
              clonedEl.style.boxShadow = 'none';
              clonedEl.style.margin = '0';
            }
          },
        });
        dataUrl = canvas.toDataURL('image/png');
      }

      // Add visual background image
      pdf.addImage(
        dataUrl,
        'PNG',
        0,
        0,
        pdfWidth,
        pdfHeight,
        undefined,
        'FAST'
      );

      // Add 100% selectable text layer over the page
      addSelectableTextLayer(pdf, pageEl, pdfWidth, pdfHeight);
    }

    const safeName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
    pdf.save(safeName);
  } catch (error) {
    console.error('Error generating PDF:', error);
    throw error;
  }
}
