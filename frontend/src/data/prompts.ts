import { QuickPrompt } from '../types'

export const QUICK_PROMPTS: QuickPrompt[] = [
  {
    id: 'leave-holidays',
    category: 'Leave & Holidays',
    prompt: 'How many days of casual and annual leave are allowed?',
    description: 'Statutory leave entitlements, accumulation, and festival holidays.',
  },
  {
    id: 'maternity-benefit',
    category: 'Maternity Benefit',
    prompt: 'What are the eligibility rules and duration for maternity leave?',
    description: 'Qualifying service period, 16-week benefit window, and payment rules.',
  },
  {
    id: 'termination-notice',
    category: 'Termination & Notice',
    prompt: 'Can an employer terminate a permanent worker without notice?',
    description: 'Notice periods, pay in lieu of notice, and termination compensation.',
  },
  {
    id: 'probation-confirmation',
    category: 'Probation & Confirmation',
    prompt: 'What is the probation period for clerical vs skilled workers?',
    description: 'Worker classifications, probation duration, and extension limits.',
  },
]
