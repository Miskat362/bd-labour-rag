import { Search } from 'lucide-react'

export function LoadingSkeleton() {
  return (
    <div className="flex justify-start">
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3 pb-4 mb-4 border-b border-slate-100">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200/70 text-emerald-600">
            <Search className="h-4 w-4 animate-pulse" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-slate-700">
              Searching 317 sections of the Labour Act...
            </span>
            <span className="flex gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce [animation-delay:-0.3s]" />
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce [animation-delay:-0.15s]" />
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-bounce" />
            </span>
          </div>
        </div>

        <div className="space-y-3 animate-pulse">
          <div className="h-3.5 w-3/4 rounded-md bg-slate-200/80" />
          <div className="h-3.5 w-full rounded-md bg-slate-200/70" />
          <div className="h-3.5 w-5/6 rounded-md bg-slate-200/60" />
          <div className="pt-2 flex gap-2">
            <div className="h-10 w-44 rounded-xl bg-slate-100 border border-slate-200/70" />
            <div className="h-10 w-44 rounded-xl bg-slate-100 border border-slate-200/70" />
          </div>
        </div>
      </div>
    </div>
  )
}
