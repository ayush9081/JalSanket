// Curated, local reference photos served from `frontend/public/gallery/`.
// Vite copies `public/` as-is, so these load from `/gallery/N.jpg` in both
// development and production without external image hosts or scraping.

const PHOTO_FILES = ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg', '6.jpg']
const CAPTION_IDS = ['photo1', 'photo2', 'photo3', 'photo4', 'photo5', 'photo6']
const GALLERY_KEYS = ['shelters', 'timeline', 'alerts', 'map']

export const CURATED_GALLERIES = Object.fromEntries(
  GALLERY_KEYS.map((galleryKey) => [
    galleryKey,
    PHOTO_FILES.map((file, index) => ({
      id: `${galleryKey}-${index + 1}`,
      src: `/gallery/${file}`,
      captionKey: `photoGallery.galleries.${galleryKey}.captions.${CAPTION_IDS[index]}`,
    })),
  ]),
)
