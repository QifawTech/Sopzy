import { getCharsPerLine, getPrinterWidth } from "./printer";
import type { OrderItem, OrderRefundLine, TheatreService } from "@/types";

export interface ReceiptData {
  storeName: string;
  orderId: string;
  items: OrderItem[];
  subtotal?: number;
  gstPercent?: number;
  gstAmount?: number;
  gstInclusive?: boolean;
  gstExempt?: boolean;
  cgstAmount?: number;
  sgstAmount?: number;
  gstin?: string;
  deliveryFee?: number;
  total: number;
  date: string;
  theatreService?: TheatreService;
  customerMobile?: string;
  paymentMethod?: string;
  cashAmount?: number | null;
  upiAmount?: number | null;
  isSplitPayment?: boolean;
  refundedAmount?: number;
  refundItems?: OrderRefundLine[];
  refundReason?: string;
  discountAmount?: number;
  freeDelivery?: boolean;
  walletAmount?: number;
  couponAmount?: number;
  couponCode?: string;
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

// "Full + Extra Cheese" — null when the line has no customization.
function itemDetail(item: OrderItem): string | null {
  const parts: string[] = [];
  if (item.variant) parts.push(item.variant);
  const addonNames = (item.addons ?? []).map((a) => a.name).join(", ");
  if (addonNames) parts.push(addonNames);
  return parts.length > 0 ? parts.join(" + ") : null;
}

// Bill display only: fold identical lines (same item + variant + add-ons
// + unit price) into one line with summed qty/total. Unit price in the key
// keeps BOGO free lines (Rs. 0) apart from paid lines.
function mergeLines(items: OrderItem[]): OrderItem[] {
  const map = new Map<string, OrderItem>();
  for (const item of items) {
    const key = [
      item.item_id,
      item.variant ?? "",
      (item.addons ?? []).map((a) => a.name).sort().join("+"),
      item.item_price,
    ].join("|");
    const existing = map.get(key);
    if (existing) {
      existing.quantity += item.quantity;
      existing.row_total = Math.round((existing.row_total + item.row_total) * 100) / 100;
    } else {
      map.set(key, { ...item, addons: item.addons ? [...item.addons] : item.addons });
    }
  }
  return [...map.values()];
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
  if (data.gstin) addLine(formatLine("GSTIN:", data.gstin, width));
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

  for (const item of mergeLines(data.items)) {
    const qty = String(item.quantity);
    const isFree = item.row_total === 0 && item.quantity > 0;
    const amount = isFree ? "FREE" : fmt(item.row_total);
    const nameMax = width - qty.length - amount.length - 2;
    const name = item.item_name.length > nameMax ? item.item_name.slice(0, nameMax - 1) + "." : item.item_name;
    addLine(padRight(name, nameMax) + " " + padRight(qty, qty.length) + " " + padLeft(amount, amount.length));
    const detail = itemDetail(item);
    if (detail) addLine("  " + (detail.length > width - 2 ? detail.slice(0, width - 3) + "." : detail));
  }

  addLine(divider);

  const escGstAmount = data.gstAmount ?? 0;
  const escDeliveryFee = data.deliveryFee ?? 0;
  const escDiscount = data.discountAmount ?? 0;
  const escWallet = data.walletAmount ?? 0;
  const escCoupon = data.couponAmount ?? 0;
  const escGstShown = escGstAmount > 0;
  const escNetSubtotal = data.gstInclusive
    ? (data.subtotal ?? data.total) - escGstAmount
    : (data.subtotal ?? data.total);
  const escCgst = data.cgstAmount ?? escGstAmount / 2;
  const escSgst = data.sgstAmount ?? escGstAmount - escCgst;
  if (escGstShown || escDeliveryFee > 0 || escDiscount > 0 || escWallet > 0 || escCoupon > 0 || data.freeDelivery || data.gstExempt) {
    addLine(formatLine("Subtotal:", "Rs." + fmt(escNetSubtotal), width));
    if (escGstShown) {
      addLine(formatLine(`${data.gstInclusive ? "Incl. CGST" : "CGST"} (${(data.gstPercent ?? 0) / 2}%):`, "Rs." + fmt(escCgst), width));
      addLine(formatLine(`${data.gstInclusive ? "Incl. SGST" : "SGST"} (${(data.gstPercent ?? 0) / 2}%):`, "Rs." + fmt(escSgst), width));
    }
    if (data.gstExempt) addLine(formatLine("GST:", "Exempt", width));
    if (escDeliveryFee > 0) addLine(formatLine("Delivery Fee:", "Rs." + fmt(escDeliveryFee), width));
    if (data.freeDelivery && escDeliveryFee > 0) addLine(formatLine("Delivery FREE:", "Rs." + fmt(escDeliveryFee), width));
    if (escDiscount > 0) addLine(formatLine("Discount:", "-Rs." + fmt(escDiscount), width));
    if (escWallet > 0) addLine(formatLine("Wallet:", "-Rs." + fmt(escWallet), width));
    if (escCoupon > 0) addLine(formatLine(`Coupon${data.couponCode ? ` ${data.couponCode}` : ""}:`, "-Rs." + fmt(escCoupon), width));
  }

  add(cmd(ESC, 0x45, 1));
  add(cmd(GS, 0x21, 0x01));
  addLine(formatLine("TOTAL:", "Rs." + fmt(data.total), width));
  add(cmd(GS, 0x21, 0x00));
  add(cmd(ESC, 0x45, 0));

  const refunded = data.refundedAmount ?? 0;
  if (refunded > 0) {
    addLine(divider);
    addLine("*** REFUND ***");
    for (const r of data.refundItems ?? []) {
      const name = r.variant ? `${r.item_name} (${r.variant})` : r.item_name;
      addLine(`${r.quantity} x ${name}`);
      addLine(`Rs. ${fmt(r.amount)} returned`);
    }
    add(cmd(ESC, 0x45, 1));
    addLine(formatLine("Refunded:", "Rs." + fmt(refunded), width));
    add(cmd(ESC, 0x45, 0));
    if (data.refundReason) addLine(`Reason: ${data.refundReason}`);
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

  const itemRows = mergeLines(data.items)
    .map((item) => {
      const detail = itemDetail(item);
      const isFree = item.row_total === 0 && item.quantity > 0;
      return `
      <tr>
        <td style="text-align:left;">${item.item_name}</td>
        <td style="text-align:center;">${item.quantity}</td>
        <td style="text-align:right;">${isFree ? "FREE" : fmt(item.row_total)}</td>
      </tr>` + (detail
        ? `<tr><td colspan="3" style="text-align:left;font-size:10px;color:#555;">${detail}</td></tr>`
        : "");
    })
    .join("");

  const gstAmount = data.gstAmount ?? 0;
  const deliveryFee = data.deliveryFee ?? 0;
  const discountAmount = data.discountAmount ?? 0;
  const walletAmount = data.walletAmount ?? 0;
  const couponAmount = data.couponAmount ?? 0;
  const gstShown = gstAmount > 0;
  const netSubtotal = data.gstInclusive
    ? (data.subtotal ?? data.total) - gstAmount
    : (data.subtotal ?? data.total);
  const cgstAmount = data.cgstAmount ?? gstAmount / 2;
  const sgstAmount = data.sgstAmount ?? gstAmount - cgstAmount;
  const breakdownRows =
    gstShown || deliveryFee > 0 || discountAmount > 0 || walletAmount > 0 || couponAmount > 0 || data.freeDelivery || data.gstExempt
      ? `<div class="info-row"><span>Subtotal:</span><span>Rs.${fmt(netSubtotal)}</span></div>` +
        (gstShown ? `<div class="info-row"><span>${data.gstInclusive ? "Incl. CGST" : "CGST"} (${(data.gstPercent ?? 0) / 2}%):</span><span>Rs.${fmt(cgstAmount)}</span></div><div class="info-row"><span>${data.gstInclusive ? "Incl. SGST" : "SGST"} (${(data.gstPercent ?? 0) / 2}%):</span><span>Rs.${fmt(sgstAmount)}</span></div>` : "") +
        (data.gstExempt ? `<div class="info-row"><span>GST:</span><span>Exempt</span></div>` : "") +
        (deliveryFee > 0 ? `<div class="info-row"><span>Delivery Fee:</span><span>Rs.${fmt(deliveryFee)}</span></div>` : "") +
        (data.freeDelivery && deliveryFee > 0 ? `<div class="info-row"><span>Delivery FREE:</span><span>Rs.${fmt(deliveryFee)}</span></div>` : "") +
        (discountAmount > 0 ? `<div class="info-row"><span>Discount:</span><span>-Rs.${fmt(discountAmount)}</span></div>` : "") +
        (walletAmount > 0 ? `<div class="info-row"><span>Wallet:</span><span>-Rs.${fmt(walletAmount)}</span></div>` : "") +
        (couponAmount > 0 ? `<div class="info-row"><span>Coupon${data.couponCode ? ` (${data.couponCode})` : ""}:</span><span>-Rs.${fmt(couponAmount)}</span></div>` : "")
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
    table-layout: fixed;
  }
  th {
    font-weight: bold;
    border-bottom: 1px solid #000;
    padding: 3px 0;
    font-size: 11px;
  }
  th:first-child, td:first-child { text-align: left; width: 55%; word-break: break-word; overflow-wrap: anywhere; }
  th:nth-child(2), td:nth-child(2) { text-align: center; width: 15%; }
  th:last-child, td:last-child { text-align: right; width: 30%; }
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
  ${data.gstin ? `<div class="info-row"><span>GSTIN:</span><span>${data.gstin}</span></div>` : ""}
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
  ${(data.refundedAmount ?? 0) > 0 ? `<div class="divider"></div>
  <div class="info-row"><span>*** REFUND ***</span><span></span></div>` +
    (data.refundItems ?? []).map((r) => `<div class="info-row"><span>${r.quantity} x ${r.variant ? `${r.item_name} (${r.variant})` : r.item_name}</span><span>Rs.${fmt(r.amount)}</span></div>`).join("") +
    `<div class="total-row"><span>Refunded:</span><span>Rs.${fmt(data.refundedAmount ?? 0)}</span></div>` +
    (data.refundReason ? `<div class="info-row"><span>Reason:</span><span>${data.refundReason}</span></div>` : "") : ""}
  <div class="divider"></div>

  <div class="footer">
    <p>Thank you for your visit!</p>
    <p>Powered by Sopzy</p>
  </div>
</body>
</html>`;
}
