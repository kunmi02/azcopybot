"use client";

import { useCallback, useEffect, useRef, type TouchEvent } from "react";
import type { ListingMediaItem } from "./listing-media";

type Props = {
  items: ListingMediaItem[];
  index: number;
  open: boolean;
  onClose: () => void;
  onIndexChange: (index: number) => void;
};

export function MediaLightbox({
  items,
  index,
  open,
  onClose,
  onIndexChange,
}: Props) {
  const touchStartX = useRef<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const goPrev = useCallback(() => {
    const next = (index - 1 + items.length) % items.length;
    onIndexChange(next);
  }, [index, items.length, onIndexChange]);

  const goNext = useCallback(() => {
    const next = (index + 1) % items.length;
    onIndexChange(next);
  }, [index, items.length, onIndexChange]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "ArrowRight") goNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, goPrev, goNext]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const item = items[index];

  function onTouchStart(e: TouchEvent) {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  }

  function onTouchEnd(e: TouchEvent) {
    const start = touchStartX.current;
    if (start == null) return;
    const end = e.changedTouches[0]?.clientX ?? start;
    const delta = end - start;
    if (Math.abs(delta) > 50) {
      if (delta > 0) goPrev();
      else goNext();
    }
    touchStartX.current = null;
  }

  return (
    <dialog
      ref={dialogRef}
      className="media-lightbox"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div
        className="media-lightbox-inner"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <header className="media-lightbox-toolbar">
          <span className="media-lightbox-counter">
            {index + 1} / {items.length}
          </span>
          <button
            type="button"
            className="media-lightbox-close"
            aria-label="Close gallery"
            onClick={onClose}
          >
            ×
          </button>
        </header>

        <div className="media-lightbox-stage">
          <button
            type="button"
            className="media-lightbox-nav media-lightbox-prev"
            aria-label="Previous"
            onClick={goPrev}
          >
            ‹
          </button>

          <div className="media-lightbox-content" key={`${index}-${item?.type}`}>
            {item?.type === "image" ? (
              <img src={item.src} alt={item.alt} draggable={false} />
            ) : item?.type === "video" ? (
              <div className="media-lightbox-video">
                <iframe
                  src={item.embedUrl}
                  title={item.title}
                  allow="autoplay; fullscreen"
                  allowFullScreen
                />
                <a
                  className="media-lightbox-video-link"
                  href={item.viewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open in new tab if video does not play
                </a>
              </div>
            ) : null}
          </div>

          <button
            type="button"
            className="media-lightbox-nav media-lightbox-next"
            aria-label="Next"
            onClick={goNext}
          >
            ›
          </button>
        </div>

        <div className="media-lightbox-thumbs" role="tablist" aria-label="Gallery">
          {items.map((thumb, i) => (
            <button
              key={`${thumb.type}-${i}`}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={
                thumb.type === "image"
                  ? `Photo ${i + 1}`
                  : `Video ${i + 1}`
              }
              className={`media-lightbox-thumb${i === index ? " active" : ""}${
                thumb.type === "video" ? " video" : ""
              }`}
              onClick={() => onIndexChange(i)}
            >
              {thumb.type === "image" ? (
                <img src={thumb.src} alt="" />
              ) : (
                <span>▶ Tour</span>
              )}
            </button>
          ))}
        </div>
      </div>
    </dialog>
  );
}