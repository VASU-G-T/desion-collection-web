import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AdminUser, ImageItem, SiteSettings } from '../types';
import { getDesignGalleryImages } from '../utils/relatedDesigns';
import { DesignReviewsSection } from './DesignReviewsSection';
import { RelatedDesignsCarousel } from './RelatedDesignsCarousel';
import { DesignGallerySection } from './DesignGallerySection';
import {
  X,
  Download,
  Heart,
  Copy,
  Check,
  Shirt,
  Layers,
  Calendar,
  HardDrive,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';

interface LightboxModalProps {
  image: ImageItem | null;
  allImages?: ImageItem[];
  adminUser?: AdminUser | null;
  siteSettings?: SiteSettings | null;
  onClose: () => void;
  onToggleFavorite: (imageId: string) => void;
  onDownload: (image: ImageItem) => void;
  onOpenMockup?: (image: ImageItem) => void;
  onOrderNow?: (image: ImageItem) => void;
  onSelectImage?: (image: ImageItem) => void;
}

export const LightboxModal: React.FC<LightboxModalProps> = ({
  image,
  allImages = [],
  adminUser = null,
  siteSettings = null,
  onClose,
  onToggleFavorite,
  onDownload,
  onOpenMockup,
  onOrderNow,
  onSelectImage,
}) => {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [activeGalleryIndex, setActiveGalleryIndex] = useState(0);
  const [mainZoom, setMainZoom] = useState(1);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const galleryImages = useMemo(() => {
    if (!image) return [];
    return getDesignGalleryImages(image);
  }, [image]);

  // Reset gallery index, zoom, and scroll cleanly when switching to a different design
  useEffect(() => {
    setActiveGalleryIndex(0);
    setMainZoom(1);
    setCopiedUrl(false);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [image?.id]);

  // Escape key closes modal
  useEffect(() => {
    if (!image) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [image, onClose]);

  if (!image) return null;

  const currentSlide = galleryImages[activeGalleryIndex] || galleryImages[0];
  const displayImageUrl = currentSlide?.url || image.url;
  const effectivePrice = image.price ?? siteSettings?.defaultTShirtPrice;

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(displayImageUrl || image.url);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  const handlePrevImage = () => {
    if (galleryImages.length <= 1) return;
    setActiveGalleryIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length);
    setMainZoom(1);
  };

  const handleNextImage = () => {
    if (galleryImages.length <= 1) return;
    setActiveGalleryIndex((prev) => (prev + 1) % galleryImages.length);
    setMainZoom(1);
  };

  const handleSelectRelated = (design: ImageItem) => {
    if (onSelectImage) {
      onSelectImage(design);
    }
  };

  const formattedDate = new Date(image.createdAt).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div
        className="relative w-full max-w-6xl bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col my-auto max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Top Close Bar on Mobile + Absolute Close on Desktop */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3 right-3 z-30 p-2 text-slate-500 hover:text-slate-900 bg-white/95 hover:bg-slate-100 rounded-full transition-colors border border-slate-200 shadow-sm"
          title="Close Design Details"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Scrollable Full Design Details Popup Content */}
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto">
          {/* TOP TWO-COLUMN SHOWCASE */}
          <div className="flex flex-col lg:flex-row">
            {/* LEFT SIDE: Main Artwork Preview + Zoom + Image Navigation */}
            <div className="lg:w-3/5 bg-slate-50 p-5 sm:p-6 flex flex-col justify-between relative min-h-[340px] lg:min-h-[520px] border-b lg:border-b-0 lg:border-r border-slate-200">
              {/* Top Zoom Controls Bar */}
              <div className="flex items-center justify-between gap-2 mb-3 z-10 pr-10 lg:pr-0">
                <div className="flex items-center gap-1.5 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1 text-[11px] font-bold text-slate-700 shadow-sm">
                  <span>{currentSlide?.label || 'Main Artwork'}</span>
                  {galleryImages.length > 1 && (
                    <span className="text-sky-600">
                      ({activeGalleryIndex + 1}/{galleryImages.length})
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 bg-white/95 border border-slate-200 rounded-xl p-1 shadow-sm">
                  <button
                    type="button"
                    onClick={() => setMainZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                    className="p-1.5 rounded-lg hover:bg-sky-50 text-slate-600 hover:text-sky-700 transition-colors"
                    title="Zoom Out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] font-mono font-bold text-slate-700 px-1.5 min-w-[40px] text-center">
                    {Math.round(mainZoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setMainZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                    className="p-1.5 rounded-lg hover:bg-sky-50 text-slate-600 hover:text-sky-700 transition-colors"
                    title="Zoom In"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  {mainZoom !== 1 && (
                    <button
                      type="button"
                      onClick={() => setMainZoom(1)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 transition-colors"
                      title="Reset Zoom"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Center Artwork Display with Prev/Next Arrows when multiple images exist */}
              <div className="relative flex-1 flex items-center justify-center overflow-auto rounded-xl bg-white/60 border border-slate-200/80 p-3 min-h-[260px]">
                {galleryImages.length > 1 && (
                  <button
                    type="button"
                    onClick={handlePrevImage}
                    className="absolute left-2.5 z-10 p-2 rounded-full bg-white/95 hover:bg-sky-50 border border-slate-200 text-slate-800 shadow-md transition-transform hover:scale-105"
                    title="Previous Design Image"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                )}

                <img
                  src={displayImageUrl}
                  alt={image.title}
                  referrerPolicy="no-referrer"
                  onClick={() => setMainZoom((z) => (z === 1 ? 1.5 : 1))}
                  style={{ transform: `scale(${mainZoom})`, transformOrigin: 'center center' }}
                  className="max-h-[58vh] w-auto object-contain rounded-lg shadow-lg border border-slate-200 bg-white transition-transform duration-200 cursor-zoom-in"
                />

                {galleryImages.length > 1 && (
                  <button
                    type="button"
                    onClick={handleNextImage}
                    className="absolute right-2.5 z-10 p-2 rounded-full bg-white/95 hover:bg-sky-50 border border-slate-200 text-slate-800 shadow-md transition-transform hover:scale-105"
                    title="Next Design Image"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Bottom Bar: Thumbnail Strip (if multiple images) & Resolution Info */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="bg-white/95 border border-slate-200 px-3 py-1.5 rounded-lg text-xs text-slate-700 font-medium shadow-sm">
                  <span>{image.width} × {image.height} px</span>
                  <span className="mx-2 text-slate-300">•</span>
                  <span>{image.fileSize}</span>
                </div>

                {galleryImages.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
                    {galleryImages.map((thumb, idx) => (
                      <button
                        key={`left-thumb-${thumb.id}`}
                        type="button"
                        onClick={() => {
                          setActiveGalleryIndex(idx);
                          setMainZoom(1);
                        }}
                        className={`w-11 h-11 rounded-lg border overflow-hidden shrink-0 bg-white transition-all ${
                          idx === activeGalleryIndex
                            ? 'border-sky-600 ring-2 ring-sky-500/25'
                            : 'border-slate-200 opacity-75 hover:opacity-100'
                        }`}
                        title={thumb.label}
                      >
                        <img src={thumb.url} alt={thumb.label} className="w-full h-full object-contain p-0.5" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT SIDE: Print Specs, URL, Tags & Action Buttons */}
            <div className="lg:w-2/5 p-6 flex flex-col justify-between space-y-5 bg-white">
              <div className="space-y-4">
                {/* Category, Date & Price */}
                <div>
                  <div className="flex items-center flex-wrap gap-2 mb-1.5 pr-8">
                    <span className="px-2.5 py-0.5 text-[10px] uppercase font-bold tracking-wider rounded-md bg-sky-50 text-sky-700 border border-sky-200">
                      {image.category}
                    </span>
                    <span className="text-xs text-slate-500 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      {formattedDate}
                    </span>
                    {effectivePrice !== undefined && (
                      <span className="ml-auto px-2.5 py-0.5 text-xs font-extrabold rounded-md bg-teal-50 text-teal-700 border border-teal-200">
                        ₹{effectivePrice}
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl font-extrabold text-slate-900 leading-snug">{image.title}</h2>
                  <p className="text-xs text-slate-500 font-medium mt-0.5">By {image.author}</p>
                </div>

                {/* Description */}
                {image.description && (
                  <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 p-3 rounded-xl">
                    {image.description}
                  </p>
                )}

                {/* Master Print Specifications Box */}
                <div className="bg-slate-50 border border-sky-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                    <span className="text-xs font-bold text-sky-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-sky-600" /> Print Specifications
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500">
                      Target DPI: <strong className="text-teal-700">{image.printSpec?.dpi || 300} DPI</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-semibold">Print Method</span>
                      <span className="font-semibold text-slate-800">{image.printSpec?.method || 'Screen Printing'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-semibold">Print Location</span>
                      <span className="font-semibold text-slate-800">{image.printSpec?.printLocation || 'Front Chest'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-semibold">Garment Material</span>
                      <span className="font-semibold text-slate-800">{image.printSpec?.material || '100% Cotton'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-semibold">Colorway Process</span>
                      <span className="font-semibold text-slate-800">{image.printSpec?.colorWay || 'CMYK / Spot Color'}</span>
                    </div>
                  </div>
                </div>

                {/* Artwork URL / Storage Path & Copy URL */}
                <div className="flex items-center justify-between text-xs text-slate-500 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <span className="truncate flex items-center gap-1.5 text-slate-500 min-w-0">
                    <HardDrive className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate font-mono text-[10px]">
                      {image.storagePath || displayImageUrl}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="text-sky-600 hover:text-sky-700 font-bold ml-2 shrink-0 flex items-center gap-1 text-[11px]"
                  >
                    {copiedUrl ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedUrl ? 'Copied' : 'Copy URL'}</span>
                  </button>
                </div>

                {/* Tags */}
                {image.tags && image.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {image.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 bg-slate-100 text-slate-700 text-[11px] font-medium rounded-md border border-slate-200"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Action Buttons (ORDER NOW + Download + Favorite + Garment Studio) */}
              <div className="pt-4 border-t border-slate-200 space-y-2.5">
                {onOrderNow && (
                  <button
                    type="button"
                    onClick={() => onOrderNow(image)}
                    className="w-full bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-700 hover:to-teal-700 text-white font-extrabold py-3 px-4 rounded-xl text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-sky-600/20 active:scale-[0.99]"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    <span>ORDER NOW{effectivePrice ? ` — ₹${effectivePrice}` : ''}</span>
                  </button>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onDownload(image)}
                    className="flex-1 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-300 font-bold py-2.5 px-4 rounded-xl text-xs flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download className="w-4 h-4 text-sky-600" />
                    <span>Download Print File ({image.fileSize})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleFavorite(image.id)}
                    className={`p-2.5 rounded-xl border transition-colors ${
                      image.isFavorite
                        ? 'bg-red-50 border-red-300 text-red-600'
                        : 'bg-slate-100 border-slate-300 text-slate-600 hover:text-red-500 hover:bg-red-50'
                    }`}
                    title="Toggle Favorite"
                  >
                    <Heart className={`w-5 h-5 ${image.isFavorite ? 'fill-current' : ''}`} />
                  </button>
                </div>

                {onOpenMockup && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMockup(image);
                    }}
                    className="w-full bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-semibold py-2.5 px-4 rounded-xl text-xs flex items-center justify-center gap-2 transition-colors"
                  >
                    <Shirt className="w-4 h-4 text-teal-600" />
                    <span>Preview on Apparel in Garment Studio</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 1. CUSTOMER REVIEWS SECTION */}
          <DesignReviewsSection design={image} adminUser={adminUser} />

          {/* 2. RELATED DESIGNS AUTOMATIC INFINITE LOOP CAROUSEL */}
          <RelatedDesignsCarousel
            currentImage={image}
            allImages={allImages}
            siteSettings={siteSettings}
            onSelectDesign={handleSelectRelated}
          />

          {/* 3. MORE IMAGES OF THIS DESIGN */}
          <DesignGallerySection
            designId={image.id}
            designTitle={image.title}
            galleryImages={galleryImages}
            activeIndex={activeGalleryIndex}
            onSelectIndex={setActiveGalleryIndex}
          />
        </div>
      </div>
    </div>
  );
};
