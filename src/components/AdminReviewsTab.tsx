import React, { useEffect, useMemo, useState } from 'react';
import { AdminUser, DesignReview } from '../types';
import {
  deleteDesignReview,
  moderateDesignReview,
  subscribeToAllReviews,
} from '../services/firebaseGalleryService';
import { formatOrderDateTime } from '../utils/orderHelpers';
import {
  Star,
  ShieldCheck,
  Search,
  Eye,
  EyeOff,
  Trash2,
  Loader2,
  MessageSquare,
} from 'lucide-react';

interface AdminReviewsTabProps {
  adminUser: AdminUser | null;
}

export const AdminReviewsTab: React.FC<AdminReviewsTabProps> = ({ adminUser }) => {
  const [reviews, setReviews] = useState<DesignReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'hidden'>('all');

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeToAllReviews(
      (list) => {
        setReviews(list);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, []);

  const filtered = useMemo(() => {
    return reviews.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const hit =
          (r.customerName || '').toLowerCase().includes(q) ||
          (r.designTitle || '').toLowerCase().includes(q) ||
          (r.orderId || '').toLowerCase().includes(q) ||
          (r.reviewText || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [reviews, searchQuery, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-teal-600" />
            <span>Customer Review Moderation</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Monitor, approve, hide, or remove verified customer reviews across all designs
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search customer, design, order..."
              className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-sky-500"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'approved' | 'hidden')}
            className="px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-sky-500"
          >
            <option value="all">All Reviews ({reviews.length})</option>
            <option value="approved">Approved ({reviews.filter((r) => r.status === 'approved').length})</option>
            <option value="hidden">Hidden ({reviews.filter((r) => r.status === 'hidden').length})</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
          <Loader2 className="w-7 h-7 animate-spin text-sky-600 mx-auto" />
          <p className="text-xs font-semibold text-slate-600">Loading customer reviews...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500 space-y-1">
          <p className="font-bold text-slate-800 text-sm">No Customer Reviews Found</p>
          <p>Authentic buyer reviews submitted on Design Details pages will appear here for moderation.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((rev) => (
            <div
              key={rev.id}
              className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4 transition-colors ${
                rev.status === 'hidden'
                  ? 'bg-red-50/40 border-red-200'
                  : 'bg-white border-slate-200 shadow-sm'
              }`}
            >
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold text-slate-900">{rev.customerName}</span>
                  <span className="px-2 py-0.2 rounded-full bg-teal-50 border border-teal-200 text-teal-700 text-[10px] font-bold inline-flex items-center gap-1">
                    <ShieldCheck className="w-2.5 h-2.5" /> Order #{rev.orderId}
                  </span>
                  <span className="px-2 py-0.2 rounded-full bg-sky-50 border border-sky-200 text-sky-700 text-[10px] font-bold">
                    {rev.designTitle || rev.designId}
                  </span>
                  <span
                    className={`px-2 py-0.2 rounded-full text-[10px] font-bold uppercase ${
                      rev.status === 'hidden'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    {rev.status}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-3.5 h-3.5 ${
                        s <= rev.rating ? 'fill-teal-500 text-teal-500' : 'fill-slate-100 text-slate-300'
                      }`}
                    />
                  ))}
                  <span className="text-[10px] text-slate-400 ml-2">{formatOrderDateTime(rev.createdAt)}</span>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed">{rev.reviewText}</p>

                {rev.reviewImages && rev.reviewImages.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {rev.reviewImages.map((u, idx) => (
                      <img
                        key={`${rev.id}-att-${idx}`}
                        src={u}
                        alt="Customer upload"
                        className="w-12 h-12 rounded-lg object-cover border border-slate-200"
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    moderateDesignReview(
                      rev.id,
                      rev.status === 'hidden' ? 'approved' : 'hidden',
                      adminUser,
                      rev.status === 'hidden' ? 'Approved by admin' : 'Hidden by admin moderation'
                    )
                  }
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  {rev.status === 'hidden' ? (
                    <>
                      <Eye className="w-3.5 h-3.5 text-teal-600" />
                      <span>Approve / Show</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3.5 h-3.5 text-amber-600" />
                      <span>Hide Review</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm('Delete this review permanently?')) {
                      deleteDesignReview(rev.id, adminUser);
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
