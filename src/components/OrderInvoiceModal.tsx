import React from 'react';
import { TShirtOrder } from '../types';
import {
  formatOrderDateTime,
  formatOrderMoney,
  getOrderCourierDisplayName,
  getOrderDeliveryMethodDisplay,
  getPaymentMethodLabel,
} from '../utils/orderHelpers';
import { getEffectivePaymentStatus } from '../services/firebaseGalleryService';
import { Printer, Download, X, CheckCircle2, ShieldCheck, MapPin, Truck, Package } from 'lucide-react';

interface OrderInvoiceModalProps {
  order: TShirtOrder | null;
  onClose: () => void;
}

export const OrderInvoiceModal: React.FC<OrderInvoiceModalProps> = ({ order, onClose }) => {
  if (!order) return null;

  const paymentStatus = getEffectivePaymentStatus(order);
  const indPrice =
    order.unitPrice ??
    (order.quantity > 0 ? (order.productAmount ?? order.totalPrice) / order.quantity : order.totalPrice);
  const prodAmount = order.productAmount ?? Math.round(indPrice * order.quantity * 100) / 100;
  const shippingCharge = order.shippingCharge ?? order.courier?.shippingCharge ?? 0;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div
        className="relative w-full max-w-3xl bg-white border border-slate-200 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Action Header (Hidden in Print) */}
        <div className="no-print px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-sky-50 text-sky-600 rounded-xl border border-sky-200">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">Tax Invoice & Delivery Manifest</h3>
              <p className="text-xs text-slate-500 font-mono">Invoice Reference: INV-{order.id.replace('ord_', '')}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Body */}
        <div className="p-6 sm:p-8 overflow-y-auto space-y-6 text-slate-900">
          {/* Invoice Header */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
            <div>
              <h1 className="text-2xl font-black text-sky-600 tracking-tight">NEXTPRINTERS</h1>
              <p className="text-xs text-slate-500 font-medium">Custom Apparel & Print Production Studio</p>
              <p className="text-xs text-slate-500">GSTIN / HUB: 33AAAAA0000A1Z5 • support@nextprinters.in</p>
            </div>
            <div className="text-left sm:text-right space-y-1">
              <span className="inline-block px-3 py-1 bg-teal-50 border border-teal-200 text-teal-800 font-extrabold text-xs uppercase rounded-lg">
                Official Order Invoice
              </span>
              <p className="text-xs font-mono font-bold text-slate-900">Invoice ID: #{order.id}</p>
              <p className="text-xs text-slate-500">Date: {formatOrderDateTime(order.createdAt)}</p>
            </div>
          </div>

          {/* Customer & Delivery Addresses */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs">
            <div className="space-y-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-teal-700 block">
                Billed & Shipped To:
              </span>
              <p className="text-sm font-extrabold text-slate-900">{order.customer?.fullName}</p>
              <p className="text-slate-700">{order.customer?.streetAddress}</p>
              <p className="text-slate-700">
                {order.customer?.city}{order.customer?.district ? `, ${order.customer.district}` : ''}, {order.customer?.state} - <strong>{order.customer?.zipCode}</strong>
              </p>
              <p className="text-slate-700">Mobile: <strong>{order.customer?.phone}</strong></p>
              {order.customer?.whatsApp && (
                <p className="text-teal-700">WhatsApp: <strong>{order.customer.whatsApp}</strong></p>
              )}
              {order.customer?.email && (
                <p className="text-slate-500">Email: {order.customer.email}</p>
              )}
            </div>

            <div className="space-y-1.5 border-t sm:border-t-0 sm:border-l border-slate-200 sm:pl-6 pt-3 sm:pt-0">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-700 block">
                Dispatch & Delivery Carrier:
              </span>
              <p className="text-sm font-bold text-slate-900">{getOrderDeliveryMethodDisplay(order)}</p>
              <p className="text-slate-700">Carrier: <strong>{getOrderCourierDisplayName(order)}</strong></p>
              <p className="text-slate-700 font-mono">
                Tracking ID: <strong>{order.courier?.trackingId || 'Assigned on Dispatch'}</strong>
              </p>
              <p className="text-slate-700">
                Dispatch Date: {order.courier?.dispatchDate || 'Standard fulfillment'}
              </p>
              <p className="text-slate-700">
                Est. Delivery: <strong>{order.courier?.expectedDeliveryDate || '2-4 Days'}</strong>
              </p>
            </div>
          </div>

          {/* Product Items Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 border-b border-slate-200 text-[11px] font-extrabold text-slate-700 uppercase">
                <tr>
                  <th className="py-3 px-4">Item & Specifications</th>
                  <th className="py-3 px-4 text-center">Size</th>
                  <th className="py-3 px-4 text-center">Quantity</th>
                  <th className="py-3 px-4 text-right">Unit Price</th>
                  <th className="py-3 px-4 text-right">Total (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-3.5 px-4">
                    <p className="font-extrabold text-slate-900">{order.garmentName}</p>
                    <p className="text-[11px] text-slate-500">Color: {order.color || 'Standard Blank'} • Est. Weight: {order.productWeightKg ?? (order.quantity * 0.3).toFixed(2)} kg</p>
                  </td>
                  <td className="py-3.5 px-4 text-center font-bold text-slate-800">{order.size}</td>
                  <td className="py-3.5 px-4 text-center font-bold text-slate-800">{order.quantity}</td>
                  <td className="py-3.5 px-4 text-right font-medium text-slate-700">₹{indPrice.toFixed(2)}</td>
                  <td className="py-3.5 px-4 text-right font-extrabold text-slate-900">₹{prodAmount.toFixed(2)}</td>
                </tr>
              </tbody>
              <tfoot className="bg-slate-50 border-t border-slate-200 text-xs">
                <tr>
                  <td colSpan={4} className="py-2.5 px-4 text-right font-semibold text-slate-600">Product Subtotal:</td>
                  <td className="py-2.5 px-4 text-right font-bold text-slate-900">₹{prodAmount.toFixed(2)}</td>
                </tr>
                <tr>
                  <td colSpan={4} className="py-2.5 px-4 text-right font-semibold text-slate-600">Shipping & Courier Charge:</td>
                  <td className="py-2.5 px-4 text-right font-bold text-slate-900">
                    {shippingCharge === 0 ? '₹0.00 (Free)' : `₹${shippingCharge.toFixed(2)}`}
                  </td>
                </tr>
                <tr className="border-t border-slate-300 text-sm">
                  <td colSpan={4} className="py-3 px-4 text-right font-black text-slate-900">Final Total Amount Paid/Due:</td>
                  <td className="py-3 px-4 text-right font-black text-sky-700">₹{order.totalPrice.toFixed(2)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Payment & Verification Snapshot */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
            <div className="space-y-1">
              <span className="text-[10px] font-extrabold uppercase text-slate-500 block">Payment Method & UTR Reference</span>
              <p className="font-bold text-slate-900">
                {getPaymentMethodLabel(order.paymentMethod)} • {order.paymentTxnId || (order.cardLast4 ? `Card ending in ${order.cardLast4}` : 'Pending Proof')}
              </p>
              {order.verifiedBy && (
                <p className="text-emerald-700 font-semibold flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Verified by {order.verifiedBy} on {order.verifiedAt?.slice(0, 10)}
                </p>
              )}
            </div>
            <div className="text-left sm:text-right">
              <span className="text-[10px] font-extrabold uppercase text-slate-500 block">Payment Status</span>
              <span className="inline-block font-extrabold px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700">
                {paymentStatus}
              </span>
            </div>
          </div>

          {/* Admin Remarks & Footer */}
          {order.adminRemarks && (
            <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-xs">
              <strong className="text-amber-800">Admin Remarks:</strong> {order.adminRemarks}
            </div>
          )}

          <div className="border-t border-slate-200 pt-4 text-center text-[11px] text-slate-400 space-y-1">
            <p>This is a computer-generated tax invoice and shipping manifest. No physical signature required.</p>
            <p>NextPrinters Garment & Custom Print Studio • Chennai, Tamil Nadu • PIN 600001</p>
          </div>
        </div>
      </div>
    </div>
  );
};
