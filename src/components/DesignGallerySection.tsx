import React, { useEffect, useState } from 'react';
import { DesignGalleryImage } from '../types';
import {
  ChevronLeft,
  ChevronRight,
  Images,
  Maximize2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface DesignGallerySectionProps {
  designId: string;
  designTitle: string;
  galleryImages: DesignGalleryImage[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
}

export const DesignGallerySection: React.FC<DesignGallerySectionProps> = ({
  designId,
  designTitle,
  galleryImages,
  activeIndex,
  onSelectIndex,
}) => {
  const [largePreviewIndex, setLargePreviewIndex] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);

  // Close large preview and reset zoom when selected design changes
  useEffect(() => {
    setLargePreviewIndex(null);
    setZoom(1);
  }, [designId]);

  useEffect(() => {
    if (largePreviewIndex === null) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLargePreviewIndex(null);
      } else if (e.key === 'ArrowLeft') {
        setLargePreviewIndex((prev) =>
          prev === null ? null : (prev - 1 + galleryImages.length) % galleryImages.length
        );
        setZoom(1);
      } else if (e.key === 'ArrowRight') {
        setLargePreviewIndex((prev) =>
          prev === null ? null : (prev + 1) % galleryImages.length
        );
        setZoom(1);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [largePreviewIndex, galleryImages.length]);

  if (galleryImages.length === 0) return null;

  const activeLargeItem =
    largePreviewIndex !== null ? galleryImages[largePreviewIndex] || galleryImages[0] : null;

  return (
    <section className="border-t border-slate-200 bg-white p-6 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 uppercase tracking-wide flex items-center gap-2">
            <Images className="w-4 h-4 text-sky-600" />
            <span>More Images of This Design</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {galleryImages.length === 1
              ? `Showing the verified primary image for "${designTitle}"`
              : `${galleryImages.length} design previews & mockups available for "${designTitle}" — click any image to zoom`}
          </p>
        </div>

        <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700 self-start sm:self-auto">
          {galleryImages.length} {galleryImages.length === 1 ? 'Image' : 'Images'}
        </span>
      </div>

      {/* Responsive Image Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
        {galleryImages.map((img, idx) => {
          const isCurrentMain = idx === activeIndex;
          return (
            <div
              key={img.id}
              onClick={() => {
                onSelectIndex(idx);
                setLargePreviewIndex(idx);
                setZoom(1);
              }}
              className={`group relative rounded-2xl border overflow-hidden cursor-pointer bg-slate-50 transition-all duration-200 ${
                isCurrentMain
                  ? 'border-sky-500 ring-2 ring-sky-500/20 shadow-md'
                  : 'border-slate-200 hover:border-teal-400 hover:shadow-md'
              }`}
            >
              <div className="aspect-square bg-slate-100 overflow-hidden">
                <img
                  src={img.url}
                  alt={img.label || designTitle}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain p-2 transition-transform duration-300 group-hover:scale-105"
                />
              </div>

              {/* Hover Zoom Badge */}
              <div className="absolute top-2 right-2 p-1.5 rounded-lg bg-white/90 text-slate-700 border border-slate-200 opacity-0 group-hover:opacity-100 transition-opacity shadow-sm">
                <Maximize2 className="w-3.5 h-3.5 text-sky-600" />
              </div>

              {/* Label Footer */}
              <div className="px-3 py-2 bg-white border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-800 truncate">{img.label}</span>
                {isCurrentMain && (
                  <span className="px-1.5 py-0.2 rounded bg-sky-50 text-sky-700 border border-sky-200 text-[9px] font-extrabold uppercase shrink-0">
                    Active
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Large Image Preview Modal with Prev/Next Navigation, Zoom & Thumbnail Strip */}
      {activeLargeItem && largePreviewIndex !== null && (
        <div
          onClick={() => setLargePreviewIndex(null)}
          className="fixed inset-0 z-[80] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-hidden flex flex-col shadow-2xl"
          >
            {/* Modal Top Bar */}
            <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h4 className="text-sm font-extrabold text-slate-900 truncate">
                  {activeLargeItem.label} — {designTitle}
                </h4>
                <p className="text-[11px] text-slate-500">
                  Image {largePreviewIndex + 1} of {galleryImages.length}
                  {activeLargeItem.caption ? ` • ${activeLargeItem.caption}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                  className="p-2 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-sky-50 hover:text-sky-700"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-xs font-mono font-bold text-slate-700 w-12 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                  className="p-2 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-sky-50 hover:text-sky-700"
                  title="Zoom In"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="p-2 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                  title="Reset Zoom"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLargePreviewIndex(null)}
                  className="p-2 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-100 ml-1"
                  title="Close Preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Viewport */}
            <div className="relative flex-1 bg-slate-100 overflow-auto flex items-center justify-center p-6 min-h-[320px]">
              {galleryImages.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = (largePreviewIndex - 1 + galleryImages.length) % galleryImages.length;
                    setLargePreviewIndex(nextIdx);
                    onSelectIndex(nextIdx);
                    setZoom(1);
                  }}
                  className="absolute left-3 z-10 p-2.5 rounded-full bg-white/95 hover:bg-sky-50 border border-slate-200 text-slate-800 shadow-lg transition-transform hover:scale-105"
                  title="Previous Image"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}

              <img
                src={activeLargeItem.url}
                alt={activeLargeItem.label}
                referrerPolicy="no-referrer"
                onClick={() => setZoom((z) => (z === 1 ? 1.75 : 1))}
                style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                className="max-h-[62vh] w-auto object-contain rounded-xl shadow-lg bg-white p-1 transition-transform duration-200 cursor-zoom-in"
              />

              {galleryImages.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = (largePreviewIndex + 1) % galleryImages.length;
                    setLargePreviewIndex(nextIdx);
                    onSelectIndex(nextIdx);
                    setZoom(1);
                  }}
                  className="absolute right-3 z-10 p-2.5 rounded-full bg-white/95 hover:bg-sky-50 border border-slate-200 text-slate-800 shadow-lg transition-transform hover:scale-105"
                  title="Next Image"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Thumbnail Strip */}
            {galleryImages.length > 1 && (
              <div className="px-4 py-3 bg-white border-t border-slate-200 flex items-center gap-2 overflow-x-auto">
                {galleryImages.map((thumb, idx) => (
                  <button
                    key={`modal-thumb-${thumb.id}`}
                    type="button"
                    onClick={() => {
                      setLargePreviewIndex(idx);
                      onSelectIndex(idx);
                      setZoom(1);
                    }}
                    className={`w-14 h-14 rounded-xl border overflow-hidden shrink-0 bg-slate-50 transition-all ${
                      idx === largePreviewIndex
                        ? 'border-sky-600 ring-2 ring-sky-500/25 scale-105'
                        : 'border-slate-200 opacity-70 hover:opacity-100'
                    }`}
                    title={thumb.label}
                  >
                    <img src={thumb.url} alt={thumb.label} className="w-full h-full object-contain p-1" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
