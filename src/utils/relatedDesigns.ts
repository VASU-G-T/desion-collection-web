import { DesignGalleryImage, DesignReview, ImageItem } from '../types';

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'this',
  'that',
  'your',
  'our',
  'print',
  'design',
  'tshirt',
  'shirt',
]);

function tokenizeKeywords(text?: string): Set<string> {
  if (!text) return new Set();
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(tokens);
}

/**
 * Selects related designs strictly from the database collection (`allImages`),
 * scoring by matching tags, category, collection, print method/style, designer,
 * and title/description keywords. Never hardcodes or duplicates entries.
 */
export function getRelatedDesigns(
  currentImage: ImageItem,
  allImages: ImageItem[],
  maxItems = 12
): ImageItem[] {
  const currentTags = new Set((currentImage.tags || []).map((t) => t.trim().toLowerCase()).filter(Boolean));
  const currentKeywords = new Set([
    ...tokenizeKeywords(currentImage.title),
    ...tokenizeKeywords(currentImage.description),
    ...tokenizeKeywords(currentImage.printSpec?.colorWay),
  ]);
  const currentCollection = (currentImage.collection || '').trim().toLowerCase();
  const currentAuthor = (currentImage.author || '').trim().toLowerCase();
  const currentMethod = (currentImage.printSpec?.method || '').trim().toLowerCase();
  const currentLocation = (currentImage.printSpec?.printLocation || '').trim().toLowerCase();

  const seenIds = new Set<string>([currentImage.id]);
  const scored: Array<{ item: ImageItem; score: number }> = [];

  for (const candidate of allImages) {
    if (!candidate || !candidate.id || seenIds.has(candidate.id)) continue;
    seenIds.add(candidate.id);

    let score = 0;

    // 1. Tag matching (+4 exact, +1.5 partial)
    const candTags = (candidate.tags || []).map((t) => t.trim().toLowerCase()).filter(Boolean);
    for (const ct of candTags) {
      if (currentTags.has(ct)) {
        score += 4;
      } else {
        for (const curT of currentTags) {
          if (curT.includes(ct) || ct.includes(curT)) {
            score += 1.5;
            break;
          }
        }
      }
    }

    // 2. Category match
    if (candidate.category === currentImage.category) {
      score += 3;
    }

    // 3. Collection match
    const candCollection = (candidate.collection || '').trim().toLowerCase();
    if (currentCollection && candCollection && currentCollection === candCollection) {
      score += 3;
    }

    // 4. Style / print method / location overlap
    if (currentMethod && candidate.printSpec?.method?.trim().toLowerCase() === currentMethod) {
      score += 2;
    }
    if (currentLocation && candidate.printSpec?.printLocation?.trim().toLowerCase() === currentLocation) {
      score += 1;
    }

    // 5. Same designer / studio
    if (currentAuthor && candidate.author?.trim().toLowerCase() === currentAuthor) {
      score += 1.5;
    }

    // 6. Title & description keyword overlap
    const candKeywords = new Set([
      ...tokenizeKeywords(candidate.title),
      ...tokenizeKeywords(candidate.description),
      ...tokenizeKeywords(candidate.printSpec?.colorWay),
    ]);
    for (const kw of candKeywords) {
      if (currentKeywords.has(kw)) {
        score += 1;
      }
    }

    scored.push({ item: candidate, score });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const bPop = (b.item.favoriteCount || 0) * 2 + (b.item.downloadCount || 0);
    const aPop = (a.item.favoriteCount || 0) * 2 + (a.item.downloadCount || 0);
    if (bPop !== aPop) return bPop - aPop;
    return new Date(b.item.createdAt).getTime() - new Date(a.item.createdAt).getTime();
  });

  return scored.slice(0, maxItems).map((s) => s.item);
}

/**
 * Returns only the gallery images belonging strictly to the selected design.
 * If no additional images are uploaded for this design, returns only the primary image.
 */
export function getDesignGalleryImages(image: ImageItem): DesignGalleryImage[] {
  const primary: DesignGalleryImage = {
    id: `${image.id}__primary`,
    url: image.url,
    storagePath: image.storagePath,
    label: 'Main Artwork',
    caption: image.title,
    createdAt: image.createdAt,
  };

  const extras = Array.isArray(image.additionalImages)
    ? image.additionalImages.filter((entry) => entry && entry.url && entry.url !== image.url)
    : [];

  return [primary, ...extras];
}

export interface ReviewBreakdownRow {
  star: 5 | 4 | 3 | 2 | 1;
  count: number;
  percentage: number;
}

export interface ReviewStatsSummary {
  averageRating: number;
  totalCount: number;
  breakdown: ReviewBreakdownRow[];
}

export function computeReviewStats(reviews: DesignReview[]): ReviewStatsSummary {
  const approved = reviews.filter((r) => r.status === 'approved');
  const totalCount = approved.length;

  const counts: Record<1 | 2 | 3 | 4 | 5, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;

  for (const r of approved) {
    const clamped = Math.min(5, Math.max(1, Math.round(Number(r.rating) || 0))) as 1 | 2 | 3 | 4 | 5;
    counts[clamped] += 1;
    sum += clamped;
  }

  const averageRating = totalCount > 0 ? Math.round((sum / totalCount) * 10) / 10 : 0;
  const breakdown: ReviewBreakdownRow[] = ([5, 4, 3, 2, 1] as const).map((star) => ({
    star,
    count: counts[star],
    percentage: totalCount > 0 ? Math.round((counts[star] / totalCount) * 100) : 0,
  }));

  return {
    averageRating,
    totalCount,
    breakdown,
  };
}
