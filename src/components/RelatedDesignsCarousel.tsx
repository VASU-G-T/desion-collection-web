import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ImageItem, SiteSettings } from '../types';
import { getRelatedDesigns } from '../utils/relatedDesigns';
import { ChevronLeft, ChevronRight, Eye, Sparkles, Tag } from 'lucide-react';

interface RelatedDesignsCarouselProps {
  currentImage: ImageItem;
  allImages: ImageItem[];
  siteSettings?: SiteSettings | null;
  onSelectDesign: (design: ImageItem) => void;
}

export const RelatedDesignsCarousel: React.FC<RelatedDesignsCarouselProps> = ({
  currentImage,
  allImages,
  siteSettings = null,
  onSelectDesign,
}) => {
  const relatedItems = useMemo(
    () => getRelatedDesigns(currentImage, allImages, 12),
    [currentImage, allImages]
  );

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [canAutoLoop, setCanAutoLoop] = useState(false);
  const resumeTimerRef = useRef<number | null>(null);

  // Determine whether duplicated loop track is needed to fill viewport without blank gaps
  useEffect(() => {
    const checkOverflow = () => {
      const container = scrollContainerRef.current;
      if (!container) return;
      // Enable seamless loop cloning when we have 3+ items so there's rich variety without awkward small duplication
      setCanAutoLoop(relatedItems.length >= 3);
    };
    checkOverflow();
    window.addEventListener('resize', checkOverflow);
    return () => window.removeEventListener('resize', checkOverflow);
  }, [relatedItems.length]);

  // Reset scroll position smoothly when switching designs
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollLeft = 0;
    }
  }, [currentImage.id]);

  // Automatic continuous infinite loop using requestAnimationFrame
  useEffect(() => {
    if (!canAutoLoop || isPaused) return;
    let frameId: number;
    let lastTime = performance.now();
    const SPEED_PX_PER_SEC = 42;

    const tick = (now: number) => {
      const dt = Math.min(50, now - lastTime);
      lastTime = now;

      const el = scrollContainerRef.current;
      if (el) {
        const halfScrollWidth = el.scrollWidth / 2;
        if (halfScrollWidth > 0) {
          el.scrollLeft += (SPEED_PX_PER_SEC * dt) / 1000;
          if (el.scrollLeft >= halfScrollWidth) {
            el.scrollLeft -= halfScrollWidth;
          }
        }
      }

      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [canAutoLoop, isPaused, relatedItems]);

  const handleManualScroll = (direction: 'left' | 'right') => {
    const el = scrollContainerRef.current;
    if (!el) return;

    setIsPaused(true);
    if (resumeTimerRef.current) {
      window.clearTimeout(resumeTimerRef.current);
    }

    const step = 280;
    const halfWidth = canAutoLoop ? el.scrollWidth / 2 : el.scrollWidth;

    if (direction === 'left') {
      if (canAutoLoop && el.scrollLeft <= 10) {
        el.scrollLeft = halfWidth;
      }
      el.scrollBy({ left: -step, behavior: 'smooth' });
    } else {
      if (canAutoLoop && el.scrollLeft >= halfWidth - 10) {
        el.scrollLeft = 0;
      }
      el.scrollBy({ left: step, behavior: 'smooth' });
    }

    resumeTimerRef.current = window.setTimeout(() => {
      setIsPaused(false);
    }, 3000);
  };

  if (relatedItems.length === 0) return null;

  const renderedTrack = canAutoLoop ? [...relatedItems, ...relatedItems] : relatedItems;

  return (
    <section className="border-t border-slate-200 bg-slate-50/70 p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-600" />
            <span>Related Designs</span>
            <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-teal-50 text-teal-700 border border-teal-200">
              {relatedItems.length} Matches
            </span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Matched automatically from tags, category, print style, and collection keywords
          </p>
        </div>

        {/* Left / Right Arrow Controls */}
        <div className="flex items-center gap-2 self-end sm:self-auto">
          <button
            type="button"
            onClick={() => handleManualScroll('left')}
            className="p-2 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 hover:border-sky-300 text-slate-700 hover:text-sky-700 shadow-sm transition-colors"
            title="Scroll Previous Designs"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleManualScroll('right')}
            className="p-2 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 hover:border-sky-300 text-slate-700 hover:text-sky-700 shadow-sm transition-colors"
            title="Scroll Next Designs"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Carousel Viewport */}
      <div
        ref={scrollContainerRef}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onTouchStart={() => setIsPaused(true)}
        onTouchEnd={() => {
          if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
          resumeTimerRef.current = window.setTimeout(() => setIsPaused(false), 2500);
        }}
        className="flex gap-4 overflow-x-auto pb-2 select-none"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {renderedTrack.map((item, idx) => {
          const displayPrice =
            item.price !== undefined
              ? item.price
              : siteSettings?.defaultTShirtPrice;

          return (
            <div
              key={`${item.id}-${idx}`}
              onClick={() => onSelectDesign(item)}
              className="group w-56 sm:w-60 shrink-0 bg-white rounded-2xl border border-slate-200 hover:border-sky-400 shadow-sm hover:shadow-lg transition-all duration-200 overflow-hidden flex flex-col cursor-pointer"
            >
              {/* Card Image Preview */}
              <div className="relative h-44 bg-slate-100 overflow-hidden">
                <img
                  src={item.url}
                  alt={item.title}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-white/95 backdrop-blur text-[10px] font-bold uppercase tracking-wider text-sky-700 border border-sky-200 shadow-sm">
                  {item.category}
                </span>
                {displayPrice !== undefined && (
                  <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-teal-600 text-white text-[11px] font-extrabold shadow-sm">
                    ₹{displayPrice}
                  </span>
                )}
              </div>

              {/* Card Body */}
              <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2.5">
                <div>
                  <h4
                    className="text-xs font-extrabold text-slate-900 truncate group-hover:text-sky-700 transition-colors"
                    title={item.title}
                  >
                    {item.title}
                  </h4>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    By {item.author}
                  </p>
                  {item.tags && item.tags.length > 0 && (
                    <div className="flex items-center gap-1 mt-1.5 overflow-hidden">
                      <Tag className="w-2.5 h-2.5 text-teal-600 shrink-0" />
                      <span className="text-[10px] text-slate-500 truncate">
                        {item.tags.slice(0, 3).map((t) => `#${t}`).join(' ')}
                      </span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectDesign(item);
                  }}
                  className="w-full py-1.5 px-3 rounded-xl bg-sky-50 hover:bg-sky-600 text-sky-700 hover:text-white border border-sky-200 hover:border-sky-600 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>View Design</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
