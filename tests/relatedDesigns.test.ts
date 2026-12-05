import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeReviewStats,
  getDesignGalleryImages,
  getRelatedDesigns,
} from '../src/utils/relatedDesigns';
import { DesignReview, ImageItem } from '../src/types';

const sampleDesigns: ImageItem[] = [
  {
    id: 'des-1',
    title: 'Neon Cyber Samurai',
    category: 'Design',
    description: 'Vibrant neon cyber streetwear artwork',
    author: 'NextPrinters Studio',
    url: 'https://example.com/1.png',
    storagePath: 'gallery_artwork/1.png',
    fileSize: '1.2 MB',
    createdAt: '2026-11-01T00:00:00Z',
    downloadCount: 50,
    favoriteCount: 20,
    tags: ['Cyberpunk', 'Streetwear', 'Neon'],
    aspectRatio: 'square',
    width: 1200,
    height: 1200,
    printSpec: {
      method: 'DTG Direct-to-Garment',
      colorWay: 'Neon CMYK',
      material: '100% Cotton',
      printLocation: 'Front Chest',
      dpi: 300,
    },
    additionalImages: [
      {
        id: 'gal-1',
        url: 'https://example.com/1-front.png',
        label: 'Front View Mockup',
      },
      {
        id: 'gal-2',
        url: 'https://example.com/1-back.png',
        label: 'Back View Mockup',
      },
    ],
  },
  {
    id: 'des-2',
    title: 'Cyber Glitch Skull',
    category: 'Design',
    description: 'Futuristic neon cyber tee graphic',
    author: 'NextPrinters Studio',
    url: 'https://example.com/2.png',
    storagePath: 'gallery_artwork/2.png',
    fileSize: '900 KB',
    createdAt: '2026-11-02T00:00:00Z',
    downloadCount: 30,
    favoriteCount: 15,
    tags: ['Cyberpunk', 'Neon', 'Skull'],
    aspectRatio: 'square',
    width: 1200,
    height: 1200,
    printSpec: {
      method: 'DTG Direct-to-Garment',
      colorWay: 'Neon CMYK',
      material: '100% Cotton',
      printLocation: 'Front Chest',
      dpi: 300,
    },
  },
  {
    id: 'des-3',
    title: 'Minimal Botanical Leaf',
    category: 'T-Shirt',
    description: 'Clean organic cotton print',
    author: 'Botanica Press',
    url: 'https://example.com/3.png',
    storagePath: 'gallery_artwork/3.png',
    fileSize: '700 KB',
    createdAt: '2026-11-03T00:00:00Z',
    downloadCount: 10,
    favoriteCount: 5,
    tags: ['Minimal', 'Botanical'],
    aspectRatio: 'square',
    width: 1200,
    height: 1200,
    printSpec: {
      method: 'Screen Printing',
      colorWay: 'Sage Green',
      material: 'Organic Cotton',
      printLocation: 'Left Sleeve',
      dpi: 300,
    },
  },
];

test('getRelatedDesigns ranks matching tags/category/style highest and excludes current design without duplicates', () => {
  const related = getRelatedDesigns(sampleDesigns[0], sampleDesigns, 10);
  assert.equal(related.length, 2);
  assert.equal(related.some((d) => d.id === 'des-1'), false);
  assert.equal(related[0].id, 'des-2'); // highest matching score
  assert.equal(related[1].id, 'des-3');
});

test('getDesignGalleryImages returns strictly design-specific images without generating fake gallery entries', () => {
  const withExtras = getDesignGalleryImages(sampleDesigns[0]);
  assert.equal(withExtras.length, 3);
  assert.equal(withExtras[0].url, 'https://example.com/1.png');
  assert.equal(withExtras[1].label, 'Front View Mockup');
  assert.equal(withExtras[2].label, 'Back View Mockup');

  const singleOnly = getDesignGalleryImages(sampleDesigns[1]);
  assert.equal(singleOnly.length, 1);
  assert.equal(singleOnly[0].url, 'https://example.com/2.png');
});

test('computeReviewStats calculates genuine average rating and 5-star breakdown ignoring hidden reviews', () => {
  const reviews: DesignReview[] = [
    {
      id: 'r1',
      designId: 'des-1',
      orderId: 'ORD-1',
      customerName: 'Aarav',
      customerPhone: '9876543210',
      rating: 5,
      reviewText: 'Great print quality!',
      verifiedPurchase: true,
      status: 'approved',
      createdAt: '2026-12-01T10:00:00Z',
    },
    {
      id: 'r2',
      designId: 'des-1',
      orderId: 'ORD-2',
      customerName: 'Diya',
      customerPhone: '9876543211',
      rating: 4,
      reviewText: 'Nice cotton tee.',
      verifiedPurchase: true,
      status: 'approved',
      createdAt: '2026-12-01T11:00:00Z',
    },
    {
      id: 'r3',
      designId: 'des-1',
      orderId: 'ORD-3',
      customerName: 'Spam',
      customerPhone: '9876543212',
      rating: 1,
      reviewText: 'Spam hidden',
      verifiedPurchase: true,
      status: 'hidden',
      createdAt: '2026-12-01T12:00:00Z',
    },
  ];

  const stats = computeReviewStats(reviews);
  assert.equal(stats.totalCount, 2);
  assert.equal(stats.averageRating, 4.5);
  assert.equal(stats.breakdown.find((b) => b.star === 5)?.count, 1);
  assert.equal(stats.breakdown.find((b) => b.star === 4)?.count, 1);
  assert.equal(stats.breakdown.find((b) => b.star === 1)?.count, 0);

  const emptyStats = computeReviewStats([]);
  assert.equal(emptyStats.totalCount, 0);
  assert.equal(emptyStats.averageRating, 0);
});
