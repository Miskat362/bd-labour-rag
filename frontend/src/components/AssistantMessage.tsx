import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  AlertTriangle,
  BookMarked,
  Check,
  Copy,
  FileText,
  Scale,
} from 'lucide-react'
import { ChatMessage, Citation } from '../types'

interface AssistantMessageProps {
  message: ChatMessage
  onSelectCitation: (
    citation: Citation,
    allCitations: Citation[],
    index: number,
  ) => void
}

export function AssistantMessage({
  message,
  onSelectCitation,
}: AssistantMessageProps) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  }

  const citations = message.citations ?? []

  return (
    <div className="flex justify-start">
      <article
        className={`w-full max-w-3xl rounded-2xl border bg-white p-5 sm:p-6 shadow-sm ${
          message.isError ? 'border-rose-200 bg-rose-50/40' : 'border-slate-200'
        }`}
      >
        {/* Card Top Bar */}
        <div className="flex items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                message.isError
                  ? 'bg-rose-100 text-rose-600'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
              }`}
            >
              {message.isError ? (
                <AlertTriangle className="h-4 w-4" />
              ) : (
                <Scale className="h-4 w-4" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-900">
                  {message.isError ? 'Service Notice' : 'LabourLaw AI Brief'}
                </span>
                {!message.isError && message.language === 'bn' && (
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                    বাংলা অনুবাদ
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                {message.timestamp}
              </p>
            </div>
          </div>

          {!message.isError && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Answer</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Markdown Body */}
        <div className="prose prose-slate legal-prose max-w-none prose-headings:font-semibold prose-p:leading-relaxed prose-li:leading-relaxed">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>
            {message.content}
          </ReactMarkdown>
        </div>

        {/* Retrieved Legal Sources Strip */}
        {citations.length > 0 && (
          <div className="mt-6 pt-4 border-t border-slate-100">
            <div className="flex items-center gap-2 mb-3">
              <BookMarked className="h-4 w-4 text-emerald-600" />
              <span className="text-xs font-semibold text-slate-700">
                Retrieved Legal Sources ({citations.length})
              </span>
              <span className="text-[11px] text-slate-400">
                Click any source to inspect verbatim statutory text
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {citations.map((citation, idx) => {
                const matchPercent = Math.round(
                  Math.max(0, Math.min(1, citation.relevance_score)) * 100,
                )
                return (
                  <button
                    key={`${citation.section_number}-${citation.page_number}-${idx}`}
                    type="button"
                    onClick={() => onSelectCitation(citation, citations, idx)}
                    className="group flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left transition-all hover:border-emerald-400 hover:bg-emerald-50/40 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700">
                          <FileText className="h-3 w-3 shrink-0" />
                          {citation.section_number}
                        </span>
                        <span className="text-slate-300">•</span>
                        <span className="font-mono text-[11px] text-slate-600">
                          Page {citation.page_number}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs font-medium text-slate-800 group-hover:text-slate-950">
                        {citation.section_title || citation.chapter}
                      </p>
                    </div>

                    <span className="shrink-0 rounded-md bg-white border border-slate-200 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 group-hover:border-emerald-300">
                      {matchPercent}%
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </article>
    </div>
  )
}
