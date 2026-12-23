"use client";

import { useEffect, useState } from "react";
import {
  IconArrowDown,
  IconArrowLeft,
  IconArrowRight,
  IconArrowUp,
  IconCopy,
  IconPlayerPlay,
  IconPlus,
  IconRefresh,
  IconTrash,
  IconX,
} from "@tabler/icons-react";
import type { PresentationPayload, SlideItem, SlideLayout } from "@/lib/schemas";

interface PresentationEditorProps {
  presentation: PresentationPayload;
  onChange: (next: PresentationPayload) => void;
  onResetPreset: () => void;
}

export function PresentationEditor({
  presentation,
  onChange,
  onResetPreset,
}: PresentationEditorProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [presenting, setPresenting] = useState(false);

  const safeIndex = Math.min(activeIndex, Math.max(0, presentation.slides.length - 1));
  const activeSlide = presentation.slides[safeIndex];

  useEffect(() => {
    if (!presenting) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPresenting(false);
      } else if (e.key === "ArrowRight" || e.key === " ") {
        e.preventDefault();
        setActiveIndex((idx) => Math.min(presentation.slides.length - 1, idx + 1));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setActiveIndex((idx) => Math.max(0, idx - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [presenting, presentation.slides.length]);

  const updateSlide = (patch: Partial<SlideItem>) => {
    const nextSlides = presentation.slides.map((s, idx) =>
      idx === safeIndex ? { ...s, ...patch } : s
    );
    onChange({ ...presentation, slides: nextSlides });
  };

  const addSlide = () => {
    const newSlide: SlideItem = {
      id: `slide-${Date.now()}`,
      layout: "bullets",
      title: `Slide ${presentation.slides.length + 1}`,
      subtitle: "Section overview",
      body: "- First key point\n- Second key point\n- Third key point",
      secondaryBody: "",
      notes: "",
    };
    const nextSlides = [...presentation.slides, newSlide];
    onChange({ ...presentation, slides: nextSlides });
    setActiveIndex(nextSlides.length - 1);
  };

  const duplicateSlide = () => {
    if (!activeSlide) return;
    const clone: SlideItem = {
      ...activeSlide,
      id: `slide-${Date.now()}`,
      title: `${activeSlide.title} (Copy)`,
    };
    const nextSlides = [
      ...presentation.slides.slice(0, safeIndex + 1),
      clone,
      ...presentation.slides.slice(safeIndex + 1),
    ];
    onChange({ ...presentation, slides: nextSlides });
    setActiveIndex(safeIndex + 1);
  };

  const moveSlide = (delta: -1 | 1) => {
    const target = safeIndex + delta;
    if (target < 0 || target >= presentation.slides.length) return;
    const nextSlides = [...presentation.slides];
    const [item] = nextSlides.splice(safeIndex, 1);
    if (!item) return;
    nextSlides.splice(target, 0, item);
    onChange({ ...presentation, slides: nextSlides });
    setActiveIndex(target);
  };

  const deleteSlide = () => {
    if (presentation.slides.length <= 1) return;
    const nextSlides = presentation.slides.filter((_, idx) => idx !== safeIndex);
    onChange({ ...presentation, slides: nextSlides });
    setActiveIndex(Math.max(0, safeIndex - 1));
  };

  if (!activeSlide) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-lg border border-border bg-surface p-8 text-center">
        <p className="text-sm text-ink-muted">No slides in this presentation.</p>
        <button
          type="button"
          onClick={onResetPreset}
          className="min-h-[40px] whitespace-nowrap rounded-md bg-accent px-4 text-sm font-medium text-on-accent"
        >
          Restore Starter Deck
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* Deck Controls */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2">
        <button
          type="button"
          onClick={addSlide}
          className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:bg-surface-subtle"
        >
          <IconPlus size={16} stroke={1.5} />
          <span>Add Slide</span>
        </button>
        <button
          type="button"
          onClick={duplicateSlide}
          className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:bg-surface-subtle"
        >
          <IconCopy size={16} stroke={1.5} />
          <span>Duplicate</span>
        </button>
        <button
          type="button"
          aria-label="Move slide up"
          disabled={safeIndex === 0}
          onClick={() => moveSlide(-1)}
          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-border text-ink-secondary transition-colors duration-150 hover:bg-surface-subtle disabled:opacity-40"
        >
          <IconArrowUp size={16} stroke={1.5} />
        </button>
        <button
          type="button"
          aria-label="Move slide down"
          disabled={safeIndex === presentation.slides.length - 1}
          onClick={() => moveSlide(1)}
          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-border text-ink-secondary transition-colors duration-150 hover:bg-surface-subtle disabled:opacity-40"
        >
          <IconArrowDown size={16} stroke={1.5} />
        </button>
        <button
          type="button"
          aria-label="Delete slide"
          disabled={presentation.slides.length <= 1}
          onClick={deleteSlide}
          className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-border text-ink-secondary transition-colors duration-150 hover:bg-danger-soft hover:text-danger disabled:opacity-40"
        >
          <IconTrash size={16} stroke={1.5} />
        </button>

        <select
          aria-label="Slide layout"
          value={activeSlide.layout}
          onChange={(e) => updateSlide({ layout: e.target.value as SlideLayout })}
          className="min-h-[40px] rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink"
        >
          <option value="title">Title Slide</option>
          <option value="bullets">Bullets Layout</option>
          <option value="two-column">Two-Column Comparison</option>
          <option value="metric">Key Metric Layout</option>
        </select>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onResetPreset}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink"
          >
            <IconRefresh size={15} stroke={1.5} />
            <span>Reset Deck</span>
          </button>
          <button
            type="button"
            onClick={() => setPresenting(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md border border-accent-border bg-accent-soft px-3.5 text-xs font-semibold text-accent transition-colors duration-150 hover:bg-accent hover:text-on-accent"
          >
            <IconPlayerPlay size={15} stroke={1.5} />
            <span>Present Deck</span>
          </button>
        </div>
      </div>

      {/* Main Slide Rail + 16:9 Canvas + Fields */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_1fr]">
        {/* Slide Thumbnails */}
        <div className="flex flex-row gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-x-visible">
          {presentation.slides.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`flex min-w-[160px] flex-col rounded-md border p-3 text-left transition-colors duration-150 lg:min-w-0 ${
                idx === safeIndex
                  ? "border-accent bg-accent-soft/70"
                  : "border-border bg-surface hover:bg-surface-subtle"
              }`}
            >
              <div className="mb-1 flex items-center justify-between font-mono text-[11px] text-ink-muted">
                <span>Slide {idx + 1}</span>
                <span>{slide.layout}</span>
              </div>
              <span className="line-clamp-2 text-xs font-semibold text-ink">
                {slide.title || "Untitled Slide"}
              </span>
            </button>
          ))}
        </div>

        {/* Active Slide Preview + Editor */}
        <div className="flex flex-col gap-4">
          <SlideCanvas
            slide={activeSlide}
            index={safeIndex}
            total={presentation.slides.length}
            deckTitle={presentation.title}
          />

          <div className="rounded-lg border border-border bg-surface p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="text-xs font-medium text-ink-muted">Slide Title</span>
                <input
                  type="text"
                  value={activeSlide.title}
                  onChange={(e) => updateSlide({ title: e.target.value })}
                  className="min-h-[40px] w-full rounded-md border border-border bg-canvas px-3 text-sm text-ink"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-medium text-ink-muted">Subtitle</span>
                <input
                  type="text"
                  value={activeSlide.subtitle}
                  onChange={(e) => updateSlide({ subtitle: e.target.value })}
                  className="min-h-[40px] w-full rounded-md border border-border bg-canvas px-3 text-sm text-ink"
                />
              </label>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label
                className={`space-y-1 ${
                  activeSlide.layout === "two-column" || activeSlide.layout === "metric"
                    ? ""
                    : "sm:col-span-2"
                }`}
              >
                <span className="text-xs font-medium text-ink-muted">
                  {activeSlide.layout === "metric"
                    ? "Metric Headline (value | caption)"
                    : activeSlide.layout === "two-column"
                      ? "Left Column Content"
                      : "Slide Body"}
                </span>
                <textarea
                  rows={4}
                  value={activeSlide.body}
                  onChange={(e) => updateSlide({ body: e.target.value })}
                  className="w-full rounded-md border border-border bg-canvas p-3 text-sm text-ink"
                />
              </label>

              {(activeSlide.layout === "two-column" || activeSlide.layout === "metric") && (
                <label className="space-y-1">
                  <span className="text-xs font-medium text-ink-muted">
                    {activeSlide.layout === "metric"
                      ? "Supporting Metrics (one per line)"
                      : "Right Column Content"}
                  </span>
                  <textarea
                    rows={4}
                    value={activeSlide.secondaryBody}
                    onChange={(e) => updateSlide({ secondaryBody: e.target.value })}
                    className="w-full rounded-md border border-border bg-canvas p-3 text-sm text-ink"
                  />
                </label>
              )}
            </div>

            <label className="mt-3 block space-y-1">
              <span className="text-xs font-medium text-ink-muted">
                Speaker Notes (included in PDF export)
              </span>
              <textarea
                rows={2}
                value={activeSlide.notes}
                onChange={(e) => updateSlide({ notes: e.target.value })}
                placeholder="Talking points for this slide..."
                className="w-full rounded-md border border-border bg-canvas p-2.5 text-xs text-ink"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Fullscreen Present Overlay */}
      {presenting && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-ink p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label="Presentation viewer"
        >
          <div className="mb-4 flex w-full max-w-5xl items-center justify-between text-on-accent">
            <span className="font-mono text-xs">
              Slide {safeIndex + 1} / {presentation.slides.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous slide"
                disabled={safeIndex === 0}
                onClick={() => setActiveIndex((i) => Math.max(0, i - 1))}
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-on-accent/25 text-on-accent disabled:opacity-40"
              >
                <IconArrowLeft size={18} stroke={1.5} />
              </button>
              <button
                type="button"
                aria-label="Next slide"
                disabled={safeIndex === presentation.slides.length - 1}
                onClick={() =>
                  setActiveIndex((i) => Math.min(presentation.slides.length - 1, i + 1))
                }
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-md border border-on-accent/25 text-on-accent disabled:opacity-40"
              >
                <IconArrowRight size={18} stroke={1.5} />
              </button>
              <button
                type="button"
                onClick={() => setPresenting(false)}
                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-md border border-on-accent/25 px-3 text-xs font-medium text-on-accent"
              >
                <IconX size={16} stroke={1.5} />
                <span>Exit Present</span>
              </button>
            </div>
          </div>
          <div className="w-full max-w-5xl">
            <SlideCanvas
              slide={activeSlide}
              index={safeIndex}
              total={presentation.slides.length}
              deckTitle={presentation.title}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function SlideCanvas({
  slide,
  index,
  total,
  deckTitle,
}: {
  slide: SlideItem;
  index: number;
  total: number;
  deckTitle: string;
}) {
  const [metricValue, metricCaption] = slide.body.split("|");

  return (
    <div className="flex aspect-video w-full flex-col justify-between overflow-hidden rounded-lg border border-border bg-surface shadow-sheet">
      <div className="h-1.5 w-full bg-accent" />
      <div className="flex flex-1 flex-col justify-center px-6 py-5 sm:px-10 sm:py-8">
        {slide.layout === "title" && (
          <div className="space-y-3">
            <h2 className="text-xl font-bold tracking-tight text-ink sm:text-3xl">
              {slide.title}
            </h2>
            <p className="max-w-2xl text-sm text-ink-muted sm:text-base">{slide.subtitle}</p>
            {slide.body && (
              <p className="pt-4 font-mono text-xs font-medium text-accent">{slide.body}</p>
            )}
          </div>
        )}

        {slide.layout === "bullets" && (
          <div className="space-y-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-ink sm:text-2xl">
                {slide.title}
              </h2>
              <p className="text-xs text-ink-muted sm:text-sm">{slide.subtitle}</p>
            </div>
            <ul className="space-y-1.5 pt-2 text-xs text-ink-secondary sm:text-sm">
              {slide.body
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean)
                .map((line, i) => (
                  <li key={i} className="leading-relaxed">
                    {line}
                  </li>
                ))}
            </ul>
          </div>
        )}

        {slide.layout === "two-column" && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-ink sm:text-2xl">
                {slide.title}
              </h2>
              <p className="text-xs text-ink-muted sm:text-sm">{slide.subtitle}</p>
            </div>
            <div className="grid grid-cols-1 gap-4 border-t border-border pt-3 sm:grid-cols-2">
              <div className="space-y-1 text-xs leading-relaxed text-ink-secondary sm:text-sm">
                {slide.body.split("\n").map((line, i) => (
                  <p key={i} className={i === 0 ? "font-semibold text-ink" : ""}>
                    {line}
                  </p>
                ))}
              </div>
              <div className="space-y-1 border-t border-border pt-3 text-xs leading-relaxed text-ink-secondary sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0 sm:text-sm">
                {slide.secondaryBody.split("\n").map((line, i) => (
                  <p key={i} className={i === 0 ? "font-semibold text-accent" : ""}>
                    {line}
                  </p>
                ))}
              </div>
            </div>
          </div>
        )}

        {slide.layout === "metric" && (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-ink sm:text-2xl">
                {slide.title}
              </h2>
              <p className="text-xs text-ink-muted sm:text-sm">{slide.subtitle}</p>
            </div>
            <div className="pt-2">
              <div className="font-mono text-3xl font-bold tracking-tight text-accent sm:text-5xl">
                {metricValue?.trim()}
              </div>
              {metricCaption && (
                <p className="mt-1 text-xs text-ink-muted sm:text-sm">{metricCaption.trim()}</p>
              )}
            </div>
            <ul className="space-y-1 border-t border-border pt-3 text-xs text-ink-secondary sm:text-sm">
              {slide.secondaryBody
                .split("\n")
                .filter(Boolean)
                .map((line, i) => (
                  <li key={i}>- {line}</li>
                ))}
            </ul>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-border bg-surface-subtle/50 px-6 py-2 font-mono text-[11px] text-ink-muted">
        <span className="truncate">{deckTitle}</span>
        <span>
          Slide {index + 1} / {total}
        </span>
      </div>
    </div>
  );
}
