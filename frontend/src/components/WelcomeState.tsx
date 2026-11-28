import { ArrowUpRight, Scale, ShieldCheck } from 'lucide-react'
import { QUICK_PROMPTS } from '../data/prompts'

interface WelcomeStateProps {
  onSelectPrompt: (prompt: string) => void
  disabled: boolean
}

export function WelcomeState({ onSelectPrompt, disabled }: WelcomeStateProps) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center justify-center py-6 sm:py-10">
      {/* Hero Card */}
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#0F172A] text-emerald-400 shadow-sm">
            <Scale className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
              Bangladesh Labour Act, 2006 Assistant
            </h2>
            <p className="mt-1 text-sm text-slate-600 leading-relaxed">
              Ask HR compliance, employment contract, leave, or termination questions. Every
              response is strictly grounded in the English Amended Act with verifiable{' '}
              <span className="font-medium text-slate-900">Section</span> and{' '}
              <span className="font-medium text-slate-900">Page</span> citations.
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-slate-50 border border-slate-200/80 px-4 py-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Zero-hallucination statutory grounding
          </span>
          <span>•</span>
          <span>Exact Section &amp; Page source drawer</span>
          <span>•</span>
          <span>English &amp; বাংলা অনুবাদ mode</span>
        </div>
      </div>

      {/* 4 Interactive Starter Cards */}
      <div className="mt-6 grid w-full grid-cols-1 sm:grid-cols-2 gap-3.5">
        {QUICK_PROMPTS.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelectPrompt(item.prompt)}
            className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition-all hover:border-emerald-500/60 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-emerald-500/30 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-md bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  {item.category}
                </span>
                <ArrowUpRight className="h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-emerald-600" />
              </div>
              <p className="mt-2.5 text-sm font-medium text-slate-900 leading-snug">
                {item.prompt}
              </p>
            </div>
            <p className="mt-2 text-xs text-slate-500">{item.description}</p>
          </button>
        ))}
      </div>
    </div>
  )
}
