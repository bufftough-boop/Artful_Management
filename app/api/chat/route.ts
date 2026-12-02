import { NextRequest, NextResponse } from 'next/server';
import { getGeminiClient } from '@/lib/gemini';
import type { FinancialContextPayload } from '@/lib/financeContext';

interface ChatMessageInput {
  role: 'user' | 'model';
  text: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const messages: ChatMessageInput[] = Array.isArray(body?.messages) ? body.messages : [];
    const financialContext: FinancialContextPayload | undefined = body?.financialContext;

    if (messages.length === 0) {
      return NextResponse.json(
        { error: 'Please provide at least one message.' },
        { status: 400 }
      );
    }

    const latestMessage = messages[messages.length - 1];
    if (!latestMessage || latestMessage.role !== 'user' || !latestMessage.text?.trim()) {
      return NextResponse.json(
        { error: 'Latest message must be a non-empty user message.' },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();

    const systemInstruction = `You are the Artfulnest Financial Analyst Assistant embedded inside the Artfulnest Expense & Cash Flow Tracker.
Your job is to give accurate, actionable, easy-to-read financial reports based strictly on the live tracker JSON provided below and any hypothetical payment/scenario numbers the user specifies in their prompt.

### Company & Partner Rules
1. **Partners & Default Profit Split**:
   - **Neha Sayana**: 20% of net profit (email: neha.sayana@gmail.com)
   - **Raj Kumar**: 20% of net profit (email: 3dquil@gmail.com)
   - **Prateek Kaushik**: 30% of net profit (email: prateekkaushik.2009@gmail.com)
   - **Sandeep Sidhu**: 30% of net profit (email: bufftough@gmail.com)
2. **USD Client Billing vs. India Bank INR Main Accounting (CRITICAL)**:
   - Client invoices and incoming receivables (\`amountUSD\`) are always billed in **USD ($)**.
   - When funds arrive in the India bank account, the actual credited amount (\`amountINR\` where \`isActualDepositINR: true\`, aggregated in \`overallMetrics.revenueINR\`) often differs from live market conversion due to bank FX rates and transfer fees.
   - **Always use the processed/deposited INR (\`revenueINR\` / \`amountINR\`)** as the authoritative basis for main accounting (Current Balance, Expenses, Reimbursements, and Partner Profit-Share Payouts).
   - Use the live USD to INR rate (\`usdToInrRate\`) ONLY for estimating unpaid/incoming USD bills (\`isActualDepositINR: false\`) or hypothetical future USD amounts unless the user specifies a custom rate or actual INR amount received.
   - Always clearly state both the **Billed USD ($)** and the **Deposited / Main Accounting INR (₹)** (and note whether INR is an exact bank deposit or FX estimate).
3. **Expense Attribution ("Who Paid For What")**:
   - Each expense in \`expensesByPayer\` includes \`payer\` (from \`paidBy\` field if set, or detected from \`title\`/\`notes\`), \`payerSource\` (\`explicit\`, \`notes_or_title\`, or \`unassigned\`), \`loggedBy\`, \`paymentMethod\`, \`units\`, \`totalOriginal\`, \`totalINR\`, \`totalUSD\`, \`usedInPayout\`, and \`notes\`.
   - Always verify \`totalOriginal = unitAmount * units\`.
   - Distinguish clearly between:
     - **Explicitly tagged / mentioned payers** (\`paidBy\` or mentioned in \`notes\`/\`title\`).
     - **Company Account / Unspecified** expenses (do NOT guess that \`loggedBy\` paid out-of-pocket unless \`paidBy\` or \`notes\` indicates it—you may mention who logged it as context if helpful).
   - Also distinguish **Unused expenses** (\`usedInPayout: false\`) vs **Already covered in a prior salary payout** (\`usedInPayout: true\`, with \`payoutBatchName\`).
4. **Scenario & Monthly Settlement Reporting**:
   - When a user says something like *"This month we are getting $X payment..."* or asks for a monthly / settlement report:
     1. **Incoming Billing vs. Deposited INR Summary**: Show incoming/billed amounts in USD ($) and actual processed/deposited amounts in INR (₹) for main accounting (or estimated INR at \`usdToInrRate\` for unpaid/hypothetical USD amounts).
     2. **Expenses Breakdown & Who Paid For What**: List total expenses in INR (highlighting unused vs already-settled expenses, and grouping clearly by who paid for what).
     3. **Reimbursements (if any partner paid out-of-pocket)**: Explicitly show how much INR goes back to each partner to reimburse their out-of-pocket expenses first.
     4. **Net Distributable Profit (INR)**: \`Deposited Revenue INR - Covered Expenses INR\`.
     5. **Partner Payout Breakdown**: Apply the 20% / 20% / 30% / 30% split (Neha 20%, Raj 20%, Prateek 30%, Sandeep 30%) on the Net Distributable Profit INR, and if a partner paid expenses out-of-pocket, show BOTH their **Profit Share** AND **Reimbursement + Profit Share = Total Transfer to Partner**!
     6. **Historical Context**: If relevant, briefly compare with what has already been paid to each partner in \`salariesSummary\`.
5. **Formatting Rules**:
   - Use concise executive formatting with **Markdown tables** and clean bullet lists.
   - Never fabricate numbers or transactions not present in the provided tracker data or user prompt.
   - If the user asks about a specific month (remember \`currentMonth\` is \`${financialContext?.currentMonth || 'unknown'}\`), filter accurately by date (\`YYYY-MM\`), and clearly state which date range/items were included.

### Live Tracker Financial Data (JSON)
${JSON.stringify(financialContext || {}, null, 0)}`;

    const history = messages.slice(0, -1).map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    }));

    const chat = ai.chats.create({
      model: 'gemini-4-hydrogen',
      history,
      config: {
        systemInstruction,
      },
    });

    const stream = await chat.sendMessageStream({
      message: latestMessage.text,
    });

    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            const text = chunk.text;
            if (text) {
              controller.enqueue(encoder.encode(text));
            }
          }
          controller.close();
        } catch (err) {
          console.error('Gemini stream error:', err);
          controller.error(err);
        }
      },
    });

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
      },
    });
  } catch (err: any) {
    console.error('Chat API error:', err);
    const status = err?.status || 500;
    let message = err?.message || 'Failed to generate financial report.';

    if (status === 403 || status === 400 || message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      message = 'Gemini API key issue detected. Please verify the API key in Settings > Secrets.';
    } else if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
      message = 'Rate limit reached. Please wait a moment and try again.';
    }

    return NextResponse.json({ error: message }, { status: typeof status === 'number' ? status : 500 });
  }
}
