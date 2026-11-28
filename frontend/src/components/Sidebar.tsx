import {
  BookOpen,
  CalendarClock,
  FileWarning,
  HeartHandshake,
  Plus,
  Scale,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react'
import { QUICK_PROMPTS } from '../data/prompts'
import { HealthStatus } from '../types'

interface SidebarProps {
  isOpen: boolean
  onClose: () => void
  onNewConsultation: () => void
  onSelectPrompt: (prompt: string) => void
  disabled: boolean
  health: HealthStatus | null
}

const CATEGORY_ICONS: Record<string, typeof Scale> = {
  'leave-holidays': CalendarClock,
  'maternity-benefit': HeartHandshake,
  'termination-notice': FileWarning,
  'probation-confirmation': UserCheck,
}

export function Sidebar({
  isOpen,
  onClose,
  onNewConsultation,
  onSelectPrompt,
  disabled,
  health,
}: SidebarProps) {
  const isBackendReady = health?.status === 'ok'

  const sidebarContent = (
    <aside className="flex h-full w-72 flex-col bg-[#0F172A] text-slate-100 border-r border-slate-800/80 select-none">
      {/* Brand Header */}
      <div className="px-5 pt-5 pb-4 border-b border-slate-800/80">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 shadow-inner">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-white">
                LabourLaw AI
              </h1>
              <p className="text-[11px] text-slate-400">HR &amp; Legal Counsel</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation drawer"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Live Verified Badge */}
        <div className="mt-3.5 inline-flex items-center gap-2 rounded-full bg-emerald-950/70 border border-emerald-500/30 px-3 py-1 text-[11px] font-medium text-emerald-300">
          <span className="relative flex h-2 w-2">
            <span
              className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                isBackendReady ? 'animate-ping bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${
                isBackendReady ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
          </span>
          <span>Act XLII of 2006 • Verified</span>
        </div>

        {/* New Consultation CTA */}
        <button
          type="button"
          onClick={() => {
            onNewConsultation()
            onClose()
          }}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-400/50 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          <span>New Consultation</span>
        </button>
      </div>

      {/* Quick-Ask Prompts */}
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-2.5">
        <div className="flex items-center gap-2 px-1 pb-1 text-xs font-medium text-slate-400">
          <BookOpen className="h-3.5 w-3.5 text-emerald-400" />
          <span>Quick-Ask Legal Topics</span>
        </div>

        <div className="space-y-2.5">
          {QUICK_PROMPTS.map((item) => {
            const Icon = CATEGORY_ICONS[item.id] ?? Scale
            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => {
                  onSelectPrompt(item.prompt)
                  onClose()
                }}
                className="group w-full rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-left transition-all hover:border-emerald-500/40 hover:bg-slate-800/80 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.category}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-300 group-hover:text-white">
                  {item.prompt}
                </p>
              </button>
            )
          })}
        </div>
      </div>

      {/* Footer Disclaimer */}
      <div className="border-t border-slate-800/80 px-5 py-4 bg-slate-950/40">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
          <p className="text-[11px] leading-relaxed text-slate-400">
            Grounded strictly in Bangladesh Labour Act, 2006 (317 Sections Indexed).
          </p>
        </div>
      </div>
    </aside>
  )

  return (
    <>
      {/* Desktop Fixed Rail */}
      <div className="hidden lg:block lg:shrink-0">{sidebarContent}</div>

      {/* Mobile Slide-Over Drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onClose}
            aria-hidden="true"
          />
          <div className="relative z-50 flex h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  )
}
