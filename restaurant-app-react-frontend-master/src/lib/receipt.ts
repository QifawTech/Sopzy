import { getCharsPerLine, getPrinterWidth } from "./printer";
import type { OrderItem, TheatreService } from "@/types";

export interface ReceiptData {
  storeName: string;
  orderId: string;
  items: OrderItem[];
  subtotal?: number;
  gstPercent?: number;
  gstAmount?: number;
  gstInclusive?: boolean;
  deliveryFee?: number;
  total: number;
  date: string;
  theatreService?: TheatreService;
  customerMobile?: string;
  paymentMethod?: string;
  cashAmount?: number | null;
  upiAmount?: number | null;
  isSplitPayment?: boolean;
}

// --- ESC/POS receipt (for Web Serial) ---

const ESC = 0x1b;
const GS = 0x1d;

function encode(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function cmd(...bytes: number[]): Uint8Array {
  return new Uint8Array(bytes);
}

function padRight(text: string, length: number): string {
  return text.length >= length ? text.slice(0, length) : text + " ".repeat(length - text.length);
}

function padLeft(text: string, length: number): string {
  return text.length >= length ? text.slice(0, length) : " ".repeat(length - text.length) + text;
}

function fmt(amount: number): string {
  return amount.toFixed(2);
}

function formatLine(left: string, right: string, width: number): string {
  const rightLen = right.length;
  const leftMax = width - rightLen - 1;
  return padRight(left, leftMax) + " " + padLeft(right, rightLen);
}

export function buildEscPosReceipt(data: ReceiptData): Uint8Array {
  const width = getCharsPerLine();
  const divider = "-".repeat(width);
  const parts: Uint8Array[] = [];

  function add(...items: Uint8Array[]): void {
    for (const item of items) parts.push(item);
  }

  function addLine(text: string): void {
    add(encode(text + "\n"));
  }

  add(cmd(ESC, 0x40));
  add(cmd(ESC, 0x61, 1));

  add(cmd(ESC, 0x45, 1));
  add(cmd(GS, 0x21, 0x11));
  addLine(data.storeName);
  add(cmd(GS, 0x21, 0x00));
  add(cmd(ESC, 0x45, 0));

  addLine("");

  add(cmd(ESC, 0x61, 0));
  addLine(divider);
  addLine(formatLine("Order ID:", data.orderId, width));
  addLine(formatLine("Date:", data.date, width));
  if (data.theatreService) {
    addLine(formatLine("Service:", data.theatreService.service === "deliver" ? "Deliver to Seat" : "Self Pickup", width));
    if (data.theatreService.service === "deliver") {
      if (data.theatreService.screen) addLine(formatLine("Screen:", data.theatreService.screen, width));
      if (data.theatreService.seat_number) addLine(formatLine("Seat:", data.theatreService.seat_number, width));
    }
  }
  addLine(divider);

  add(cmd(ESC, 0x45, 1));
  const headerQty = "Qty";
  const headerAmt = "Amount";
  const headerItemMax = width - headerQty.length - headerAmt.length - 2;
  addLine(
    padRight("Item", headerItemMax) + " " + padRight(headerQty, headerQty.length) + " " + padLeft(headerAmt, headerAmt.length)
  );
  add(cmd(ESC, 0x45, 0));
  addLine(divider);

  for (const item of data.items) {
    const qty = String(item.quantity);
    const amount = fmt(item.row_total);
    const nameMax = width - qty.length - amount.length - 2;
    const name = item.item_name.length > nameMax ? item.item_name.slice(0, nameMax - 1) + "." : item.item_name;
    addLine(padRight(name, nameMax) + " " + padRight(qty, qty.length) + " " + padLeft(amount, amount.length));
  }

  addLine(divider);

  const escGstAmount = data.gstAmount ?? 0;
  const escDeliveryFee = data.deliveryFee ?? 0;
  const escGstAdds = escGstAmount > 0 && !data.gstInclusive;
  if (escGstAdds || escDeliveryFee > 0) {
    addLine(formatLine("Subtotal:", "Rs." + fmt(data.subtotal ?? data.total), width));
    if (escGstAdds) addLine(formatLine(`GST (${data.gstPercent ?? 0}%):`, "Rs." + fmt(escGstAmount), width));
    if (escDeliveryFee > 0) addLine(formatLine("Delivery Fee:", "Rs." + fmt(escDeliveryFee), width));
  }

  add(cmd(ESC, 0x45, 1));
  add(cmd(GS, 0x21, 0x01));
  addLine(formatLine("TOTAL:", "Rs." + fmt(data.total), width));
  add(cmd(GS, 0x21, 0x00));
  add(cmd(ESC, 0x45, 0));

  if (escGstAmount > 0 && data.gstInclusive) {
    addLine(formatLine(`Incl. GST (${data.gstPercent ?? 0}%):`, "Rs." + fmt(escGstAmount), width));
  }

  addLine(divider);

  add(cmd(ESC, 0x61, 1));
  addLine("");
  addLine("Thank you for your visit!");
  addLine("Powered by Sopzy");
  addLine("");
  addLine("");

  add(cmd(GS, 0x56, 0x41, 3));

  const totalLength = parts.reduce((sum, p) => sum + p.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }

  return result;
}

// --- HTML receipt (for Browser Print) ---

export function buildHtmlReceipt(data: ReceiptData): string {
  const width = getPrinterWidth() === "80mm" ? "72mm" : "48mm";

  const itemRows = data.items
    .map(
      (item) => `
      <tr>
        <td style="text-align:left;">${item.item_name}</td>
        <td style="text-align:center;">${item.quantity}</td>
        <td style="text-align:right;">${fmt(item.row_total)}</td>
      </tr>`
    )
    .join("");

  const gstAmount = data.gstAmount ?? 0;
  const deliveryFee = data.deliveryFee ?? 0;
  const gstAdds = gstAmount > 0 && !data.gstInclusive;
  const breakdownRows =
    gstAdds || deliveryFee > 0
      ? `<div class="info-row"><span>Subtotal:</span><span>Rs.${fmt(data.subtotal ?? data.total)}</span></div>` +
        (gstAdds ? `<div class="info-row"><span>GST (${data.gstPercent ?? 0}%):</span><span>Rs.${fmt(gstAmount)}</span></div>` : "") +
        (deliveryFee > 0 ? `<div class="info-row"><span>Delivery Fee:</span><span>Rs.${fmt(deliveryFee)}</span></div>` : "")
      : "";
  const inclGstRow =
    gstAmount > 0 && data.gstInclusive
      ? `<div class="info-row"><span>Incl. GST (${data.gstPercent ?? 0}%):</span><span>Rs.${fmt(gstAmount)}</span></div>`
      : "";

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>Receipt</title>
<style>
  @page {
    margin: 0;
    size: ${width} auto;
  }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: 'Courier New', monospace;
    font-size: 12px;
    width: ${width};
    padding: 4mm 2mm;
    color: #000;
  }
  .center { text-align: center; }
  .store-name {
    font-size: 18px;
    font-weight: bold;
    text-align: center;
    margin-bottom: 8px;
  }
  .divider {
    border-top: 1px dashed #000;
    margin: 6px 0;
  }
  .info-row {
    display: flex;
    justify-content: space-between;
    margin: 2px 0;
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th {
    font-weight: bold;
    border-bottom: 1px solid #000;
    padding: 3px 0;
    font-size: 11px;
  }
  th:first-child, td:first-child { text-align: left; }
  th:nth-child(2), td:nth-child(2) { text-align: center; }
  th:last-child, td:last-child { text-align: right; }
  td { padding: 2px 0; }
  .total-row {
    display: flex;
    justify-content: space-between;
    font-size: 16px;
    font-weight: bold;
    margin: 4px 0;
  }
  .footer {
    text-align: center;
    margin-top: 10px;
    font-size: 11px;
  }
  @media print {
    body { width: ${width}; }
  }
</style>
</head>
<body>
  <div class="store-name">${data.storeName}</div>

  <div class="divider"></div>
  <div class="info-row"><span>Order ID:</span><span>${data.orderId}</span></div>
  <div class="info-row"><span>Date:</span><span>${data.date}</span></div>
  ${
    data.customerMobile
      ? `<div class="info-row"><span>Mobile:</span><span>${data.customerMobile}</span></div>`
      : ""
  }
  ${
    data.paymentMethod && data.paymentMethod !== "cash"
      ? `<div class="info-row"><span>Payment:</span><span>${data.paymentMethod === "upi" ? "UPI" : (data.isSplitPayment ? `Cash (${data.cashAmount}) + UPI (${data.upiAmount})` : data.paymentMethod)}</span></div>`
      : ""
  }
  ${
    data.theatreService
      ? `<div class="info-row"><span>Service:</span><span>${data.theatreService.service === "deliver" ? "Deliver to Seat" : "Self Pickup"}</span></div>` +
        (data.theatreService.service === "deliver" && data.theatreService.screen
          ? `<div class="info-row"><span>Screen:</span><span>${data.theatreService.screen}</span></div>`
          : "") +
        (data.theatreService.service === "deliver" && data.theatreService.seat_number
          ? `<div class="info-row"><span>Seat:</span><span>${data.theatreService.seat_number}</span></div>`
          : "")
      : ""
  }
  <div class="divider"></div>

  <table>
    <thead>
      <tr>
        <th>Item</th>
        <th>Qty</th>
        <th>Amount</th>
      </tr>
    </thead>
    <tbody>
      ${itemRows}
    </tbody>
  </table>

  <div class="divider"></div>
  ${breakdownRows}
  <div class="total-row"><span>TOTAL:</span><span>Rs.${fmt(data.total)}</span></div>
  ${inclGstRow}
  <div class="divider"></div>

  <div class="footer">
    <p>Thank you for your visit!</p>
    <p>Powered by Sopzy</p>
  </div>
</body>
</html>`;
}
