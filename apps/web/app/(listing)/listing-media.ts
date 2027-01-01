export type ListingImage = {
  type: "image";
  src: string;
  alt: string;
};

export type ListingVideo = {
  type: "video";
  title: string;
  embedUrl: string;
  viewUrl: string;
};

export type ListingMediaItem = ListingImage | ListingVideo;

export const LISTING_IMAGES: ListingImage[] = [
  {
    type: "image",
    src: "/listing/living-1.jpg",
    alt: "Bright living room with beige sectional sofa and wall-mounted TV",
  },
  {
    type: "image",
    src: "/listing/living-2.jpg",
    alt: "Living area with air conditioning, blackout curtains, and clean finishes",
  },
];

export function buildListingMedia(video: ListingVideo): ListingMediaItem[] {
  return [...LISTING_IMAGES, video];
}