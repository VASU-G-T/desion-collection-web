import React, { useEffect, useMemo, useState } from 'react';
import { AdminUser, DesignReview, ImageItem } from '../types';
import {
  checkReviewEligibility,
  deleteDesignReview,
  moderateDesignReview,
  submitDesignReview,
  subscribeToDesignReviews,
  validateImageFile,
} from '../services/firebaseGalleryService';
import { computeReviewStats } from '../utils/relatedDesigns';
import { formatOrderDate, getCustomerInitials } from '../utils/orderHelpers';
import { getLocalCustomerOrderRefs } from './CustomerOrderPortalModal';
import {
  Star,
  MessageSquarePlus,
  ShieldCheck,
  Image as ImageIcon,
  X,
  Loader2,
  AlertCircle,
  CheckCircle2,
  EyeOff,
  Eye,
  Trash2,
  ZoomIn,
} from 'lucide-react';

interface DesignReviewsSectionProps {
  design: ImageItem;
  adminUser?: AdminUser | null;
}

export const DesignReviewsSection: React.FC<DesignReviewsSectionProps> = ({
  design,
  adminUser = null,
}) => {
  const [reviews, setReviews] = useState<DesignReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFormOpen, setIsFormOpen] = useState(false);

  // Review Submission State
  const [orderIdInput, setOrderIdInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [rating, setRating] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [reviewText, setReviewText] = useState('');
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [attachedPreviews, setAttachedPreviews] = useState<string[]>([]);

  // Verification & Submit State
  const [checkingEligibility, setCheckingEligibility] = useState(false);
  const [eligibilityStatus, setEligibilityStatus] = useState<{
    checked: boolean;
    eligible: boolean;
    customerName?: string;
    message?: string;
  }>({ checked: false, eligible: false });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  // Lightbox for customer-uploaded review photos
  const [zoomedPhotoUrl, setZoomedPhotoUrl] = useState<string | null>(null);

  // Saved customer order refs for quick selection
  const recentOrderRefs = useMemo(() => getLocalCustomerOrderRefs(), [design.id, isFormOpen]);

  // Subscribe to real-time reviews for the selected design
  useEffect(() => {
    setLoading(true);
    setIsFormOpen(false);
    setEligibilityStatus({ checked: false, eligible: false });
    setSubmitError(null);
    setSubmitSuccess(null);

    if (recentOrderRefs.length > 0) {
      setOrderIdInput(recentOrderRefs[0].id);
      setPhoneInput(recentOrderRefs[0].phone);
    } else {
      setOrderIdInput('');
      setPhoneInput('');
    }

    const unsub = subscribeToDesignReviews(
      design.id,
      (list) => {
        setReviews(list);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, [design.id]);

  // Generate local object URLs for attached review photos
  useEffect(() => {
    const urls = attachedFiles.map((f) => URL.createObjectURL(f));
    setAttachedPreviews(urls);
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [attachedFiles]);

  const stats = useMemo(() => computeReviewStats(reviews), [reviews]);

  const visibleReviews = useMemo(() => {
    if (adminUser?.isAdmin) return reviews;
    return reviews.filter((r) => r.status === 'approved');
  }, [reviews, adminUser]);

  const handleVerifyOrder = async () => {
    setCheckingEligibility(true);
    setSubmitError(null);
    setEligibilityStatus({ checked: false, eligible: false });

    try {
      const res = await checkReviewEligibility(design.id, orderIdInput, phoneInput);
      if (res.eligible && res.order) {
        setEligibilityStatus({
          checked: true,
          eligible: true,
          customerName: res.order.customer.fullName,
          message: `Verified Buyer: ${res.order.customer.fullName} (Order #${res.order.id})`,
        });
      } else {
        setEligibilityStatus({
          checked: true,
          eligible: false,
          message: res.reason || 'Order is not eligible for reviewing this design.',
        });
      }
    } catch (err: any) {
      setEligibilityStatus({
        checked: true,
        eligible: false,
        message: err.message || 'Verification failed.',
      });
    } finally {
      setCheckingEligibility(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from(e.target.files) : [];
    const validFiles: File[] = [];
    for (const file of files) {
      const check = validateImageFile(file);
      if (!check.valid) {
        setSubmitError(check.error || 'Unsupported file.');
        return;
      }
      validFiles.push(file);
    }
    setSubmitError(null);
    setAttachedFiles((prev) => [...prev, ...validFiles].slice(0, 3));
    e.target.value = '';
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);

    if (!orderIdInput.trim() || !phoneInput.trim()) {
      setSubmitError('Please enter your Order ID and Mobile Number to verify your purchase.');
      return;
    }

    try {
      setSubmitting(true);
      await submitDesignReview({
        designId: design.id,
        designTitle: design.title,
        orderId: orderIdInput,
        mobileNumber: phoneInput,
        rating,
        reviewText,
        imageFiles: attachedFiles,
      });

      setSubmitSuccess('Thank you! Your verified customer review has been published.');
      setReviewText('');
      setRating(5);
      setAttachedFiles([]);
      setEligibilityStatus({ checked: false, eligible: false });
      setTimeout(() => {
        setIsFormOpen(false);
        setSubmitSuccess(null);
      }, 2200);
    } catch (err: any) {
      setSubmitError(err.message || 'Could not submit review.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderStars = (count: number, sizeClass = 'w-4 h-4') => (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${sizeClass} ${
            star <= Math.round(count)
              ? 'fill-teal-500 text-teal-500'
              : 'fill-slate-100 text-slate-300'
          }`}
        />
      ))}
    </div>
  );

  return (
    <section className="border-t border-slate-200 bg-white p-6 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <span>Customer Reviews</span>
            <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-sky-50 text-sky-700 border border-sky-200">
              {stats.totalCount} {stats.totalCount === 1 ? 'Review' : 'Reviews'}
            </span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            100% authentic feedback from verified buyers who ordered this design
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setIsFormOpen((prev) => !prev);
            setSubmitError(null);
            setSubmitSuccess(null);
          }}
          className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors shadow-sm shrink-0"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span>{isFormOpen ? 'Close Review Form' : 'Write a Review'}</span>
        </button>
      </div>

      {/* Rating Summary + 5-Star Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5">
        <div className="md:col-span-4 flex flex-col items-center justify-center text-center border-b md:border-b-0 md:border-r border-slate-200 pb-4 md:pb-0 md:pr-4">
          <div className="text-4xl font-black text-slate-900 tracking-tight">
            {stats.totalCount > 0 ? stats.averageRating.toFixed(1) : '0.0'}
            <span className="text-base font-bold text-slate-400"> / 5</span>
          </div>
          <div className="mt-1.5">{renderStars(stats.averageRating, 'w-4 h-4')}</div>
          <p className="text-xs text-slate-500 font-medium mt-1.5">
            {stats.totalCount > 0
              ? `Based on ${stats.totalCount} verified customer ${stats.totalCount === 1 ? 'review' : 'reviews'}`
              : 'No verified reviews yet'}
          </p>
        </div>

        {/* 5-Star Rating Breakdown */}
        <div className="md:col-span-8 space-y-2 flex flex-col justify-center">
          {stats.breakdown.map((row) => (
            <div key={row.star} className="flex items-center gap-3 text-xs">
              <span className="w-12 font-bold text-slate-700 flex items-center gap-1 shrink-0">
                <span>{row.star}</span>
                <Star className="w-3.5 h-3.5 fill-teal-500 text-teal-500" />
              </span>
              <div className="flex-1 h-2.5 bg-slate-200/80 rounded-full overflow-hidden">
                <div
                  className="h-full bg-teal-600 rounded-full transition-all duration-300"
                  style={{ width: `${row.percentage}%` }}
                />
              </div>
              <span className="w-16 text-right text-[11px] font-semibold text-slate-600 shrink-0">
                {row.count} ({row.percentage}%)
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Expandable Write a Review Form (Verified Purchase Required) */}
      {isFormOpen && (
        <form
          onSubmit={handleSubmitReview}
          className="bg-sky-50/50 border border-sky-200 rounded-2xl p-5 space-y-4 text-xs animate-in fade-in duration-150"
        >
          <div className="flex items-center justify-between border-b border-sky-200/70 pb-3">
            <div>
              <h4 className="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-600" />
                <span>Submit Verified Purchase Review</span>
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Only customers who purchased <strong>{design.title}</strong> can leave a review (one review per order).
              </p>
            </div>
          </div>

          {submitSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{submitSuccess}</span>
            </div>
          )}

          {submitError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Quick Select from Local Recent Orders if present */}
          {recentOrderRefs.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-600">Recent Orders:</span>
              {recentOrderRefs.map((ref) => (
                <button
                  key={ref.id}
                  type="button"
                  onClick={() => {
                    setOrderIdInput(ref.id);
                    setPhoneInput(ref.phone);
                    setEligibilityStatus({ checked: false, eligible: false });
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                    orderIdInput === ref.id
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:border-sky-400'
                  }`}
                >
                  #{ref.id}
                </button>
              ))}
            </div>
          )}

          {/* Step 1: Order ID + Phone Eligibility Verification */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <label className="text-[11px] font-bold text-slate-700 block mb-1">Order ID *</label>
              <input
                type="text"
                required
                value={orderIdInput}
                onChange={(e) => {
                  setOrderIdInput(e.target.value);
                  setEligibilityStatus({ checked: false, eligible: false });
                }}
                placeholder="e.g. NP-123456"
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-mono focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="text-[11px] font-bold text-slate-700 block mb-1">Registered Mobile Number *</label>
              <input
                type="tel"
                required
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value);
                  setEligibilityStatus({ checked: false, eligible: false });
                }}
                placeholder="10-digit mobile number"
                className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="sm:col-span-3">
              <button
                type="button"
                disabled={checkingEligibility || !orderIdInput.trim() || !phoneInput.trim()}
                onClick={handleVerifyOrder}
                className="w-full px-3 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {checkingEligibility ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />}
                <span>Verify Order</span>
              </button>
            </div>
          </div>

          {eligibilityStatus.checked && (
            <div
              className={`p-2.5 rounded-xl border text-[11px] font-semibold flex items-center gap-2 ${
                eligibilityStatus.eligible
                  ? 'bg-teal-50 border-teal-200 text-teal-800'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              {eligibilityStatus.eligible ? (
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              )}
              <span>{eligibilityStatus.message}</span>
            </div>
          )}

          {/* Step 2: Star Rating Selector */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-700 block">Your Rating *</label>
            <div className="flex items-center gap-1.5">
              {([1, 2, 3, 4, 5] as const).map((star) => {
                const active = (hoverRating || rating) >= star;
                return (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(star)}
                    className="p-1 transition-transform hover:scale-110"
                    title={`${star} Star${star > 1 ? 's' : ''}`}
                  >
                    <Star
                      className={`w-6 h-6 ${
                        active ? 'fill-teal-500 text-teal-500' : 'fill-white text-slate-300'
                      }`}
                    />
                  </button>
                );
              })}
              <span className="ml-2 text-xs font-bold text-slate-700">{rating} / 5 Stars</span>
            </div>
          </div>

          {/* Step 3: Review Text */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-700 block">Written Review *</label>
            <textarea
              rows={3}
              required
              minLength={5}
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="Share print quality, fabric comfort, color accuracy, and sizing feedback..."
              className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 focus:outline-none focus:border-sky-500"
            />
          </div>

          {/* Step 4: Optional Customer Photo Upload */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-slate-700">
                Upload Product Photos <span className="text-slate-400 font-normal">(Optional, up to 3 photos)</span>
              </label>
              {attachedFiles.length < 3 && (
                <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-sky-700 font-bold text-[11px] inline-flex items-center gap-1.5 transition-colors">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Add Photo</span>
                  <input
                    type="file"
                    accept="image/png, image/jpeg, image/jpg, image/webp"
                    multiple
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            {attachedPreviews.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {attachedPreviews.map((url, idx) => (
                  <div key={url} className="relative w-16 h-16 rounded-xl border border-slate-300 overflow-hidden bg-white">
                    <img src={url} alt={`Attachment ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setAttachedFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-0.5 right-0.5 p-0.5 bg-slate-900/70 text-white rounded-full hover:bg-red-600"
                      title="Remove photo"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 font-semibold hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold shadow-sm flex items-center gap-1.5"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Publishing Review...</span>
                </>
              ) : (
                <span>Publish Review</span>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Review List */}
      {loading ? (
        <div className="py-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-sky-600" />
          <span>Loading verified reviews...</span>
        </div>
      ) : visibleReviews.length === 0 ? (
        <div className="bg-slate-50 border border-dashed border-slate-300 rounded-2xl p-6 text-center text-xs text-slate-500 space-y-1">
          <p className="font-bold text-slate-700">No Customer Reviews Yet</p>
          <p>Only customers with a verified purchase order for this design can publish a review.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleReviews.map((rev) => (
            <div
              key={rev.id}
              className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                rev.status === 'hidden'
                  ? 'bg-red-50/40 border-red-200 opacity-75'
                  : 'bg-white border-slate-200 shadow-sm'
              }`}
            >
              {/* Reviewer Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {rev.customerProfileImageUrl ? (
                    <img
                      src={rev.customerProfileImageUrl}
                      alt={rev.customerName}
                      className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-sky-50 border border-sky-200 text-sky-700 font-extrabold text-xs flex items-center justify-center shrink-0">
                      {getCustomerInitials(rev.customerName)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-xs font-extrabold text-slate-900 truncate">{rev.customerName}</p>
                      {rev.verifiedPurchase && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-teal-50 border border-teal-200 text-teal-700 text-[10px] font-bold">
                          <ShieldCheck className="w-2.5 h-2.5" /> Verified Buyer
                        </span>
                      )}
                      {rev.status === 'hidden' && (
                        <span className="px-1.5 py-0.2 rounded-full bg-red-100 text-red-700 text-[10px] font-bold">
                          Hidden by Admin
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5">{formatOrderDate(rev.createdAt)}</p>
                  </div>
                </div>

                <div className="shrink-0">{renderStars(rev.rating, 'w-3.5 h-3.5')}</div>
              </div>

              {/* Written Review Text */}
              <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{rev.reviewText}</p>

              {/* Customer-uploaded Product Images */}
              {rev.reviewImages && rev.reviewImages.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {rev.reviewImages.map((imgUrl, idx) => (
                    <button
                      key={`${rev.id}-img-${idx}`}
                      type="button"
                      onClick={() => setZoomedPhotoUrl(imgUrl)}
                      className="group relative w-16 h-16 rounded-xl border border-slate-200 overflow-hidden bg-slate-50 hover:border-sky-400 transition-colors"
                      title="Click to enlarge customer photo"
                    >
                      <img src={imgUrl} alt="Customer photo" className="w-full h-full object-cover" />
                      <span className="absolute inset-0 bg-slate-900/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                        <ZoomIn className="w-4 h-4" />
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* Admin Moderation Controls */}
              {adminUser?.isAdmin && (
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
                  <span className="font-mono text-slate-400">Order #{rev.orderId}</span>
                  <div className="flex items-center gap-1.5">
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
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1"
                    >
                      {rev.status === 'hidden' ? (
                        <>
                          <Eye className="w-3 h-3 text-teal-600" /> Restore
                        </>
                      ) : (
                        <>
                          <EyeOff className="w-3 h-3 text-amber-600" /> Hide
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm('Delete this customer review permanently?')) {
                          deleteDesignReview(rev.id, adminUser);
                        }
                      }}
                      className="px-2 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-bold flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Photo Enlargement Lightbox */}
      {zoomedPhotoUrl && (
        <div
          onClick={() => setZoomedPhotoUrl(null)}
          className="fixed inset-0 z-[80] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="relative max-w-2xl w-full bg-white rounded-2xl p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setZoomedPhotoUrl(null)}
              className="absolute top-3 right-3 p-1.5 bg-white/90 hover:bg-slate-100 rounded-full border border-slate-200 text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={zoomedPhotoUrl}
              alt="Customer review attachment"
              className="w-full max-h-[78vh] object-contain rounded-xl bg-slate-50"
            />
          </div>
        </div>
      )}
    </section>
  );
};
