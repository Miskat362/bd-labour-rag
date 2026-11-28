import {
  FormEvent,
  KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from 'react'
import {
  AlertCircle,
  Languages,
  Menu,
  SendHorizontal,
  ShieldCheck,
} from 'lucide-react'
import { fetchHealth, sendChatQuery } from './api'
import { AssistantMessage } from './components/AssistantMessage'
import { CitationModal } from './components/CitationModal'
import { LoadingSkeleton } from './components/LoadingSkeleton'
import { Sidebar } from './components/Sidebar'
import { WelcomeState } from './components/WelcomeState'
import { ChatMessage, Citation, HealthStatus, LanguageMode } from './types'

function formatTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [languageMode, setLanguageMode] = useState<LanguageMode>('en')
  const [isLoading, setIsLoading] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [health, setHealth] = useState<HealthStatus | null>(null)
  const [modalState, setModalState] = useState<{
    citations: Citation[]
    activeIndex: number
  } | null>(null)

  const messagesEndRef = useRef<HTMLDivElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch(() => setHealth(null))
  }, [])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, isLoading])

  // Auto-resize textarea cleanly up to 160px
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [input])

  const submitQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim()
    if (!question || isLoading) return

    const activeLang = languageMode
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: question,
      timestamp: formatTime(),
      language: activeLang,
    }

    setMessages((prev) => [...prev, userMessage])
    setInput('')
    setIsLoading(true)

    try {
      const response = await sendChatQuery(question, activeLang === 'bn', 4)
      if (response.masked_pii?.length) {
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === userMessage.id
              ? { ...msg, maskedPii: response.masked_pii }
              : msg,
          ),
        )
      }
      const assistantMessage: ChatMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: response.answer,
        citations: response.citations,
        timestamp: formatTime(),
        language: activeLang,
      }
      setMessages((prev) => [...prev, assistantMessage])
    } catch (err) {
      const errText =
        err instanceof Error
          ? err.message
          : 'Unable to reach the LabourLaw AI backend service.'
      const errorMessage: ChatMessage = {
        id: `error-${Date.now()}`,
        role: 'assistant',
        content: `**Request could not be completed:** ${errText}\n\nVerify that the FastAPI server is running on port \`8000\`, \`qdrant_bd_labour_db/\` is populated, and \`GROQ_API_KEY\` is set in \`backend/.env\`.`,
        timestamp: formatTime(),
        language: activeLang,
        isError: true,
      }
      setMessages((prev) => [...prev, errorMessage])
    } finally {
      setIsLoading(false)
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void submitQuestion(input)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      void submitQuestion(input)
    }
  }

  const handleNewConsultation = () => {
    if (isLoading) return
    setMessages([])
    setInput('')
    setModalState(null)
  }

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 text-slate-900">
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onNewConsultation={handleNewConsultation}
        onSelectPrompt={(prompt) => void submitQuestion(prompt)}
        disabled={isLoading}
        health={health}
      />

      {/* Main Chat Canvas */}
      <div className="flex min-w-0 flex-1 flex-col bg-slate-50">
        {/* Top Header */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 backdrop-blur-sm px-4 sm:px-6 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-sm sm:text-base font-semibold text-slate-900">
                  Legal Consultation Workspace
                </h2>
                {health?.status === 'ok' && (
                  <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                    <ShieldCheck className="h-3 w-3" />
                    {health.indexed_points ?? 731} chunks ready
                  </span>
                )}
                {health?.status === 'degraded' && (
                  <span
                    title={health.details ?? 'Backend setup incomplete'}
                    className="hidden sm:inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-medium text-amber-700"
                  >
                    <AlertCircle className="h-3 w-3" />
                    Setup Pending
                  </span>
                )}
              </div>
              <p className="hidden sm:block text-xs text-slate-500">
                Bangladesh Labour Act, 2006 (English Amended Version)
              </p>
            </div>
          </div>

          {/* Language Mode Toggle Pill */}
          <div
            className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 p-1"
            role="group"
            aria-label="Language Mode"
          >
            <span className="hidden md:inline-flex items-center gap-1 pl-2.5 pr-1.5 text-xs font-medium text-slate-500">
              <Languages className="h-3.5 w-3.5" />
            </span>
            <button
              type="button"
              onClick={() => setLanguageMode('en')}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-all cursor-pointer ${
                languageMode === 'en'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguageMode('bn')}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-all cursor-pointer ${
                languageMode === 'bn'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              বাংলা অনুবাদ
            </button>
          </div>
        </header>

        {/* Scrollable Message Area */}
        <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
          <div className="mx-auto max-w-4xl space-y-6">
            {messages.length === 0 ? (
              <WelcomeState
                onSelectPrompt={(prompt) => void submitQuestion(prompt)}
                disabled={isLoading}
              />
            ) : (
              messages.map((msg) =>
                msg.role === 'user' ? (
                  <div key={msg.id} className="flex flex-col items-end gap-1.5">
                    <div className="max-w-xl rounded-2xl rounded-tr-sm bg-[#1E293B] px-5 py-3.5 text-white shadow-sm border border-slate-700/60">
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">
                        {msg.content}
                      </p>
                      <div className="mt-1.5 flex items-center justify-end gap-2 text-[10px] text-slate-400">
                        {msg.language === 'bn' && (
                          <span className="text-emerald-400">বাংলা</span>
                        )}
                        <span>{msg.timestamp}</span>
                      </div>
                    </div>
                    {msg.maskedPii && msg.maskedPii.length > 0 && (
                      <div className="inline-flex max-w-xl items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-medium text-amber-800 shadow-2xs">
                        <span aria-hidden="true">🛡️</span>
                        <span>
                          Privacy Guardrail: Sensitive info ({msg.maskedPii.join(', ')}) was
                          redacted before AI processing.
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <AssistantMessage
                    key={msg.id}
                    message={msg}
                    onSelectCitation={(_citation, allCitations, idx) =>
                      setModalState({
                        citations: allCitations,
                        activeIndex: idx,
                      })
                    }
                  />
                ),
              )
            )}

            {isLoading && <LoadingSkeleton />}
            <div ref={messagesEndRef} />
          </div>
        </main>

        {/* Sticky Bottom Input Bar */}
        <footer className="shrink-0 border-t border-slate-200 bg-white/95 backdrop-blur-sm px-4 sm:px-6 py-3.5">
          <form
            onSubmit={handleSubmit}
            className="mx-auto flex max-w-4xl items-end gap-3"
          >
            <div className="relative flex-1">
              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isLoading}
                placeholder={
                  languageMode === 'bn'
                    ? 'বাংলাদেশ শ্রম আইন ২০০৬ সম্পর্কে প্রশ্ন লিখুন... (Enter to send, Shift+Enter for new line)'
                    : 'Ask an HR or legal question about the Bangladesh Labour Act, 2006...'
                }
                className="block w-full resize-none rounded-xl border border-slate-300 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 transition-all focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/25 disabled:opacity-60"
              />
            </div>

            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              aria-label="Send query"
              className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 sm:px-5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer"
            >
              <span className="hidden sm:inline">Consult</span>
              <SendHorizontal className="h-4 w-4" />
            </button>
          </form>
          <p className="mx-auto mt-2 max-w-4xl text-center text-[11px] text-slate-400">
            Press <kbd className="font-mono text-slate-500">Enter</kbd> to send •{' '}
            <kbd className="font-mono text-slate-500">Shift + Enter</kbd> for new line •
            Citations link directly to indexed statutory text
          </p>
        </footer>
      </div>

      {/* Expandable Legal Source Modal */}
      {modalState && (
        <CitationModal
          citations={modalState.citations}
          activeIndex={modalState.activeIndex}
          onChangeIndex={(nextIndex) =>
            setModalState((prev) =>
              prev ? { ...prev, activeIndex: nextIndex } : null,
            )
          }
          onClose={() => setModalState(null)}
        />
      )}
    </div>
  )
}

export default App
