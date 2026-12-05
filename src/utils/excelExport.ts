import * as XLSX from 'xlsx';
import { TShirtOrder } from '../types';
import {
  formatOrderDateTime,
  getOrderCourierDisplayName,
  getOrderDeliveryMethodDisplay,
  getPaymentMethodLabel,
} from './orderHelpers';
import { getEffectivePaymentStatus } from '../services/firebaseGalleryService';

export interface OrderExportRow {
  'S.No': number;
  'Order ID': string;
  'Order Date & Time': string;
  'Customer Name': string;
  'Mobile Number': string;
  'WhatsApp Number': string;
  'Email Address': string;
  'Full Address': string;
  'City': string;
  'District': string;
  'State': string;
  'PIN Code': string;
  'Product Name': string;
  'Size': string;
  'Color': string;
  'Quantity': number;
  'Unit Price (INR)': number;
  'Product Amount (INR)': number;
  'Package Weight (kg)': number;
  'Delivery Method': string;
  'Courier Company': string;
  'Tracking ID': string;
  'Dispatch Date': string;
  'Expected Delivery': string;
  'Shipping Charge (INR)': number;
  'Final Amount (INR)': number;
  'Payment Method': string;
  'Transaction / UTR ID': string;
  'Payment Date': string;
  'Payment Verification Status': string;
  'Order Status': string;
  'Order Level': string;
  'Admin Remarks': string;
  'Finished Date': string;
  'Delivered Date': string;
}

export function formatOrderToExportRow(order: TShirtOrder, index: number): OrderExportRow {
  const pStatus = getEffectivePaymentStatus(order);
  const indPrice = order.unitPrice ?? (order.quantity > 0 ? (order.productAmount ?? order.totalPrice) / order.quantity : order.totalPrice);
  const pAmount = order.productAmount ?? Math.round(indPrice * order.quantity * 100) / 100;
  const shipCharge = order.shippingCharge ?? order.courier?.shippingCharge ?? 0;
  const level = order.orderLevel || (order.status === 'Delivered' ? 'delivered' : order.status === 'Shipped' || order.status === 'Processing' ? 'finished' : 'all');

  return {
    'S.No': index + 1,
    'Order ID': `#${order.id}`,
    'Order Date & Time': formatOrderDateTime(order.createdAt),
    'Customer Name': order.customer?.fullName || '—',
    'Mobile Number': order.customer?.phone || '—',
    'WhatsApp Number': order.customer?.whatsApp || order.whatsApp || '—',
    'Email Address': order.customer?.email || '—',
    'Full Address': order.customer?.streetAddress || '—',
    'City': order.customer?.city || '—',
    'District': order.customer?.district || '—',
    'State': order.customer?.state || '—',
    'PIN Code': order.customer?.zipCode || '—',
    'Product Name': order.garmentName || 'Custom T-Shirt',
    'Size': order.size,
    'Color': order.color || 'Selected Blank',
    'Quantity': order.quantity,
    'Unit Price (INR)': indPrice,
    'Product Amount (INR)': pAmount,
    'Package Weight (kg)': order.productWeightKg ?? Math.round(order.quantity * 0.3 * 100) / 100,
    'Delivery Method': getOrderDeliveryMethodDisplay(order),
    'Courier Company': getOrderCourierDisplayName(order),
    'Tracking ID': order.courier?.trackingId || '—',
    'Dispatch Date': order.courier?.dispatchDate || '—',
    'Expected Delivery': order.courier?.expectedDeliveryDate || '—',
    'Shipping Charge (INR)': shipCharge,
    'Final Amount (INR)': order.totalPrice,
    'Payment Method': getPaymentMethodLabel(order.paymentMethod),
    'Transaction / UTR ID': order.paymentTxnId || (order.cardLast4 ? `Card **** ${order.cardLast4}` : '—'),
    'Payment Date': order.paymentDate || '—',
    'Payment Verification Status': pStatus,
    'Order Status': order.status,
    'Order Level': level.toUpperCase(),
    'Admin Remarks': order.adminRemarks || order.adminNotes || '—',
    'Finished Date': order.finishedAt ? formatOrderDateTime(order.finishedAt) : '—',
    'Delivered Date': order.deliveredAt ? formatOrderDateTime(order.deliveredAt) : '—',
  };
}

function calculateColumnWidths(data: any[]): Array<{ wch: number }> {
  if (data.length === 0) return [];
  const keys = Object.keys(data[0]);
  return keys.map((key) => {
    let maxLen = key.length;
    data.forEach((row) => {
      const val = row[key];
      const str = val !== null && val !== undefined ? String(val) : '';
      if (str.length > maxLen) {
        maxLen = Math.min(60, str.length);
      }
    });
    return { wch: Math.max(12, maxLen + 3) };
  });
}

export function exportThreeLevelExcelWorkbook(allOrders: TShirtOrder[], fileNamePrefix = 'NextPrinters_Orders_Workbook'): void {
  const wb = XLSX.utils.book_new();

  // Filter orders into 3 levels
  const levelAllOrders = allOrders;
  const levelFinishedOrders = allOrders.filter(
    (o) => o.orderLevel === 'finished' || o.status === 'Processing' || o.status === 'Shipped' || o.finishedAt
  );
  const levelDeliveredOrders = allOrders.filter(
    (o) => o.orderLevel === 'delivered' || o.status === 'Delivered' || o.deliveredAt
  );

  // 1. SHEET 1: ALL ORDERS
  const rowsSheet1 = levelAllOrders.map((o, idx) => formatOrderToExportRow(o, idx));
  const ws1 = XLSX.utils.json_to_sheet(rowsSheet1);
  ws1['!cols'] = calculateColumnWidths(rowsSheet1);
  XLSX.utils.book_append_sheet(wb, ws1, 'ALL ORDERS');

  // 2. SHEET 2: FINISHED ORDERS
  const rowsSheet2 = levelFinishedOrders.map((o, idx) => formatOrderToExportRow(o, idx));
  const ws2 = XLSX.utils.json_to_sheet(rowsSheet2);
  ws2['!cols'] = calculateColumnWidths(rowsSheet2);
  XLSX.utils.book_append_sheet(wb, ws2, 'FINISHED ORDERS');

  // 3. SHEET 3: DELIVERED ORDERS
  const rowsSheet3 = levelDeliveredOrders.map((o, idx) => formatOrderToExportRow(o, idx));
  const ws3 = XLSX.utils.json_to_sheet(rowsSheet3);
  ws3['!cols'] = calculateColumnWidths(rowsSheet3);
  XLSX.utils.book_append_sheet(wb, ws3, 'DELIVERED ORDERS');

  // Write file
  const dateStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `${fileNamePrefix}_${dateStr}.xlsx`);
}

export function exportSingleSheetExcel(orders: TShirtOrder[], sheetTitle = 'Orders Report', fileName = 'NextPrinters_Report.xlsx'): void {
  const wb = XLSX.utils.book_new();
  const rows = orders.map((o, idx) => formatOrderToExportRow(o, idx));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = calculateColumnWidths(rows);
  XLSX.utils.book_append_sheet(wb, ws, sheetTitle.slice(0, 31));
  XLSX.writeFile(wb, fileName);
}
