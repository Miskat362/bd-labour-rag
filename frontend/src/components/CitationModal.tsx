import { useEffect, useState } from 'react'
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  X,
} from 'lucide-react'
import { Citation } from '../types'

interface CitationModalProps {
  citations: Citation[]
  activeIndex: number
  onChangeIndex: (nextIndex: number) => void
  onClose: () => void
}

export function CitationModal({
  citations,
  activeIndex,
  onChangeIndex,
  onClose,
}: CitationModalProps) {
  const [copied, setCopied] = useState(false)
  const citation = citations[activeIndex]

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      } else if (event.key === 'ArrowLeft' && activeIndex > 0) {
        onChangeIndex(activeIndex - 1)
      } else if (
        event.key === 'ArrowRight' &&
        activeIndex < citations.length - 1
      ) {
        onChangeIndex(activeIndex + 1)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeIndex, citations.length, onChangeIndex, onClose])

  if (!citation) return null

  const matchPercent = Math.round(
    Math.max(0, Math.min(1, citation.relevance_score)) * 100,
  )

  const handleCopyExcerpt = async () => {
    const formatted = `${citation.section_number} — ${citation.section_title} (Page ${citation.page_number})\n${citation.chapter}\n\n${citation.snippet}`
    try {
      await navigator.clipboard.writeText(formatted)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Ignore clipboard unavailability
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="citation-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-100/80 border border-emerald-200 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-800">
                <FileText className="h-3.5 w-3.5" />
                {citation.section_number}
              </span>
              <span className="rounded-md bg-slate-200/70 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-700">
                Page {citation.page_number}
              </span>
              <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-700">
                {matchPercent}% Match
              </span>
            </div>
            <h2
              id="citation-modal-title"
              className="mt-2 text-base font-semibold text-slate-900"
            >
              {citation.section_title || 'Statutory Provision'}
            </h2>
            {citation.chapter && (
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                <BookOpen className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span>{citation.chapter}</span>
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close source drawer"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Verbatim Statutory Text */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">
              Verbatim Statutory Excerpt
            </span>
            <button
              type="button"
              onClick={handleCopyExcerpt}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied Excerpt</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Excerpt</span>
                </>
              )}
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">
            {citation.snippet}
          </div>
        </div>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-6 py-3">
          <span className="text-xs text-slate-500">
            Source {activeIndex + 1} of {citations.length}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={activeIndex === 0}
              onClick={() => onChangeIndex(activeIndex - 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              disabled={activeIndex >= citations.length - 1}
              onClick={() => onChangeIndex(activeIndex + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
