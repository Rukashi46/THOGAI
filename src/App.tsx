import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowDownLeft, ArrowUpRight, BarChart3, Bell, CalendarDays, Check, ChevronDown, ChevronRight,
  CircleDollarSign, ClipboardList, Download, Ellipsis, Eye, EyeOff, FileUp, Filter, Home, Leaf,
  Lock, MoreHorizontal, Pencil, PieChart, Plus, ReceiptText, Search, Settings2, ShieldCheck,
  ShoppingBag, SlidersHorizontal, Trash2, TrendingUp, Utensils, WalletCards, X, Bus, Landmark,
  RotateCcw, Fingerprint, Sparkles, Send, Bot, ShieldAlert, KeyRound, LockKeyhole, Delete, Cloud,
  CloudOff, RefreshCw, HardDrive, User, Fuel, Zap, Droplets, Wifi, Smartphone, Percent,
  HeartPulse, GraduationCap, Film, Plane, Users, Repeat, Smile, Cookie, Receipt, Briefcase,
  Laptop, Building2, Coins, Award, Gift, Handshake, PiggyBank, CreditCard,
  FileText, Upload, CheckCircle2, AlertCircle, MinusCircle, FileSpreadsheet,
  Scale, History, ArrowRight, ArrowLeft, ChevronLeft, ExternalLink, Clock,
  Camera, Mic, MicOff, Wand2
} from 'lucide-react'
import { categorySpend, currencies, formatMoney, groupByDate, groupByMonth, labelDate, monthKey, newId, seedBudgets, snapshot, budgetState, getAccountBalances, getTotalStartingBalance } from './lib/finance'
import {
  defaultAccounts, defaultCategories, defaultExpenseCategories, defaultIncomeCategories,
  defaultSettings, storage, getDefaultTheme, setDefaultTheme,
  type Budget, type FinanceData, type ReconciliationRecord,
  type ReconciliationSession, type ReconciliationMatch, type ReconciliationMatchType,
  type Settings, type StatementTransaction, type ThemeId,
  type Transaction, type TransactionType
} from './services/storage'
import { security } from './services/security'
import {
  buildFinancialContext, generateLocalAiResponse, queryAiAdvisor,
  parseNaturalLanguageExpense, parseReceiptImage,
  type FinancialContext, type ConversationTurn, type ParsedTransactionAi
} from './services/ai'
import { SafeMarkdown } from './lib/markdown'
import { ThemedSelect } from './components/ThemedSelect'
import { ThemedDatePicker } from './components/ThemedDatePicker'
import { ThemedDateFilter } from './components/ThemedDateFilter'
import { authService, type AuthUser } from './services/auth'
import { cloudSync, type SyncState } from './services/cloudSync'
import { idbStorage } from './services/idb'
import { isSupabaseConfigured } from './lib/supabase'
import { AuthScreen } from './components/AuthScreen'
import { MoneyOwedModal } from './components/MoneyOwedModal'
import { getThemeLogo } from './lib/branding'
import { isNativePlatform } from './lib/mobile'
import { notificationService } from './services/notifications'
import { NotificationsModal } from './components/NotificationsModal'
import { updaterService, type RemoteVersionInfo } from './services/updater'
import { UpdateModal } from './components/UpdateModal'
import {
  pageVariants, desktopModalVariants, mobileSheetVariants, backdropVariants,
  buttonTap, primaryButtonTap, reducedMotionVariants, iosSpring, sheetSpring, snapSpring,
  onboardingStepVariants, onboardingContentVariants, onboardingItemVariants,
  wordRevealContainer, wordRevealItem, verifyVariants, monthChangeVariants,
  lockScreenVariants, pinDotVariants, syncLabelVariants, balanceRevealVariants,
  homeSectionContainer, homeSectionItem, budgetItemVariants, confirmVariants,
  splitPanelVariants, messageVariants, listItemVariants, listContainerVariants
} from './lib/motion'
import { matchTransactions, calculateReconciliation, filterTransactionsForReconciliation, buildReconciliationRecord } from './services/reconciliation'
import { parseStatement } from './services/statementParser'
import { ReconciliationModal } from './components/ReconciliationModal'
import { ReconciliationHistoryModal } from './components/ReconciliationHistoryModal'
import { OnboardingModal } from './components/OnboardingModal'
import { getCashFlowAmount, getPersonalExpenseAmount, getEarnedIncomeAmount, getOutstandingReceivables } from './lib/finance'

type Page = 'home' | 'ledger' | 'budget' | 'accounts' | 'stats' | 'config'
type ModalState =
  | {
    mode: 'transaction'
    draft?: Transaction
    type?: TransactionType
    category?: string
    repaymentFor?: {
      person: string
      amount?: number
      splitId?: string
      originatingTxId?: string
    }
  }
  | { mode: 'budget'; draft?: Budget }
  | { mode: 'ai' }
  | { mode: 'pin_setup'; nextAction?: 'appLock' | 'biometricLock' | 'changePin' }
  | { mode: 'categories' }
  | { mode: 'accounts' }
  | { mode: 'migration' }
  | { mode: 'money_owed' }
  | { mode: 'privacy' }
  | { mode: 'terms' }
  | { mode: 'reconcile' }
  | { mode: 'reconciliation_history' }
  | { mode: 'onboarding' }
  | null

interface ConfirmDialogState {
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  danger?: boolean
  icon?: 'trash' | 'logout' | 'reset' | 'alert'
  onConfirm: () => void | Promise<void>
  onCancel?: () => void
}

const categories = defaultExpenseCategories

const categoryIcons: Record<string, typeof ReceiptText> = {
  // 23 Expense Categories
  'Food & Dining': Utensils,
  Groceries: ShoppingBag,
  Fuel: Fuel,
  Transport: Bus,
  Shopping: ShoppingBag,
  Rent: Home,
  Electricity: Zap,
  Water: Droplets,
  Internet: Wifi,
  'Mobile Recharge': Smartphone,
  EMI: Percent,
  Insurance: ShieldCheck,
  Medical: HeartPulse,
  Education: GraduationCap,
  Entertainment: Film,
  Travel: Plane,
  Investment: TrendingUp,
  Family: Users,
  Subscription: Repeat,
  'Personal Care': Smile,
  Miscellaneous: ReceiptText,
  Snacks: Cookie,
  'Food Bill': Receipt,

  // 11 Income Categories
  Salary: Briefcase,
  Freelance: Laptop,
  'Business Income': Building2,
  Refund: RotateCcw,
  Cashback: Coins,
  Bonus: Award,
  Gift: Gift,
  'Friend Repayment': Handshake,
  'Asset Sale': PiggyBank,
  Interest: TrendingUp,
  Other: Ellipsis,

  // Fallbacks
  Food: Utensils,
  Bills: ReceiptText,
  Health: HeartPulse
}

const accountIcons: Record<string, typeof WalletCards> = {
  Cash: CircleDollarSign,
  SBI: Landmark,
  HDFC: Landmark,
  ICICI: Landmark,
  Axis: Landmark,
  UPI: Sparkles,
  'Indian Bank': Landmark,
  Wallet: WalletCards,
  'Credit Card': CreditCard,
  'UPI / GPay': Sparkles,
  'Savings Account': Landmark
}

const nav = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'ledger', label: 'Ledger', icon: ClipboardList },
  { id: 'budget', label: 'Budget', icon: WalletCards },
  { id: 'accounts', label: 'Accounts', icon: Landmark },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
  { id: 'config', label: 'Settings', icon: Settings2 }
] as const

function ConfirmModal({
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  danger = false,
  icon,
  onConfirm,
  onCancel
}: ConfirmDialogState) {
  const reduced = useReducedMotion()
  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768
  const modalVariants = isMobile ? mobileSheetVariants : desktopModalVariants
  const cancelBtnRef = useRef<HTMLButtonElement>(null)
  const confirmBtnRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (danger) {
      cancelBtnRef.current?.focus()
    } else {
      confirmBtnRef.current?.focus()
    }
  }, [danger])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onCancel?.()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onCancel])

  return (
    <motion.div
      className="modal-layer confirm-modal-layer"
      variants={backdropVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel?.()
      }}
    >
      <motion.div
        className="modal confirm-modal"
        variants={reduced ? reducedMotionVariants : modalVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        aria-describedby="confirm-modal-desc"
      >
        <div className="confirm-modal-header">
          <div className={`confirm-modal-icon ${danger ? 'danger' : 'accent'}`}>
            {icon === 'logout' ? (
              <User size={22} />
            ) : icon === 'trash' ? (
              <Trash2 size={22} />
            ) : icon === 'reset' ? (
              <RotateCcw size={22} />
            ) : danger ? (
              <ShieldAlert size={22} />
            ) : (
              <Leaf size={22} />
            )}
          </div>
          <IconButton label="Close dialog" onClick={onCancel}>
            <X size={18} />
          </IconButton>
        </div>

        <div className="confirm-modal-body">
          <h2 id="confirm-modal-title">{title}</h2>
          <p id="confirm-modal-desc">{message}</p>
        </div>

        <div className="confirm-modal-actions">
          <button
            ref={cancelBtnRef}
            type="button"
            className="button ghost"
            onClick={onCancel}
          >
            {cancelText}
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            className={`button ${danger ? 'danger' : 'primary'}`}
            onClick={onConfirm}
          >
            {confirmText}
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}
const navOrder: Page[] = ['home', 'ledger', 'budget', 'stats', 'config']
const themes: { id: ThemeId; name: string; copy: string }[] = [
  { id: 'navy', name: 'Obsidian Lavender', copy: 'Deep obsidian & glowing silver-violet (Dark)' },
  { id: 'liquid', name: 'Lilac Pure', copy: 'Clean light lilac minimalist (Light)' },
  { id: 'cream', name: 'Cream Clay', copy: 'Warm sculptural clay & amber (Light)' },
  { id: 'midnight', name: 'Green Midnight', copy: 'Lush dark emerald glow (Dark)' },
  { id: 'cyan', name: 'Graphite Cyan', copy: 'Dark graphite & vibrant cyan (Dark)' },
]
const today = () => new Date().toISOString().slice(0, 10)
const safe = (n: number) => Number.isFinite(n) ? n : 0

function Brand({ small = false, theme }: { small?: boolean; theme?: ThemeId }) {
  const currentTheme = theme || (typeof document !== 'undefined' ? (document.documentElement.dataset.theme as ThemeId) : 'navy') || 'navy'
  return (
    <div className="brand">
      <div className={`brand-mark ${small ? 'brand-mark-small' : ''}`} aria-hidden="true">
        <img src={getThemeLogo(currentTheme)} alt="THOGAI" className="brand-logo-img" />
      </div>
      {!small && <div><strong>THOGAI</strong><span>Know your money.</span></div>}
    </div>
  )
}
function IconButton({ children, label, onClick, active = false, className = '' }: { children: React.ReactNode; label: string; onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void; active?: boolean; className?: string }) { return <motion.button whileTap={buttonTap} className={`icon-button ${active ? 'is-active' : ''} ${className}`} aria-label={label} title={label} onClick={onClick}>{children}</motion.button> }
function Progress({ value, state = 'normal' }: { value: number; state?: string }) { return <div className="progress" aria-label={`${Math.round(value)}% used`}><motion.span className={`progress-fill ${state}`} initial={{ width: 0 }} animate={{ width: `${Math.min(100, Math.max(0, value))}%` }} transition={{ type: 'spring', stiffness: 180, damping: 28, mass: 1.0 }} style={{ willChange: 'width' }} /></div> }
function Empty({ onAction }: { onAction: (type: TransactionType | 'budget') => void }) { return <section className="empty"><div className="empty-orbit"><TrendingUp size={30} /></div><h2>Your money story starts here.</h2><p>Set a foundation, then THOGAI will make every month easier to understand.</p><div className="empty-actions"><button className="button primary" onClick={() => onAction('income')}><ArrowDownLeft size={17} /> Add income</button><button className="button ghost" onClick={() => onAction('expense')}><Plus size={17} /> Add expense</button></div><button className="text-button" onClick={() => onAction('budget')}>Set a monthly budget <ChevronRight size={15} /></button></section> }

function formatRelativeTime(date: Date | null | undefined): string {
  if (!date) return ''
  const diffMs = Date.now() - date.getTime()
  const diffSec = Math.floor(diffMs / 1000)
  if (diffSec < 45) return 'just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin === 1) return '1 minute ago'
  if (diffMin < 60) return `${diffMin} minutes ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr === 1) return '1 hour ago'
  if (diffHr < 24) return `${diffHr} hours ago`
  return `${Math.floor(diffHr / 24)} days ago`
}

function SyncPill({ state, onClick, lastSynced }: { state: SyncState; onClick: () => void; lastSynced?: Date | null }) {
  const label = state === 'syncing' ? 'Syncing…' : state === 'synced' ? '✓ Synced' : state === 'offline' ? 'Offline' : state === 'error' ? 'Sync issue' : '✓ Synced'
  const icon = state === 'syncing' ? <RefreshCw size={12} className="spin" /> : state === 'offline' ? <CloudOff size={12} /> : state === 'error' ? <CloudOff size={12} /> : <Check size={12} />
  const rel = formatRelativeTime(lastSynced)
  const timeStr = rel ? ` · Last synced ${rel}` : ''
  return (
    <button
      type="button"
      className={`sync-pill ${state}`}
      onClick={onClick}
      disabled={state === 'syncing'}
      title={`Sync status: ${label}${timeStr}. Tap to sync.`}
      aria-label={`Sync status: ${label}`}
      style={{ overflow: 'hidden', position: 'relative' }}
    >
      {icon}
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={label}
          variants={syncLabelVariants}
          initial="initial"
          animate="animate"
          exit="exit"
        >{label}</motion.span>
      </AnimatePresence>
    </button>
  )
}

function sanitizeTransactions(txs: Transaction[]): Transaction[] {
  const seen = new Set<string>()
  const clean: Transaction[] = []
  for (const t of txs) {
    const id = (t.id && t.id.trim().length > 0) ? t.id.trim() : newId()
    const splitKey = Array.isArray(t.splits) ? JSON.stringify(t.splits.map(s => ({ p: s.person, a: s.amount }))) : ''
    const fingerprint = `${t.date}|${t.type}|${t.amount}|${t.description}|${t.notes || ''}|${splitKey}`
    if (seen.has(fingerprint)) {
      continue
    }
    seen.add(fingerprint)
    clean.push(t.id === id ? t : { ...t, id })
  }
  return clean
}

function App() {
  const [data, setData] = useState<FinanceData>(() => {
    const raw = storage.read()
    return { ...raw, transactions: sanitizeTransactions(raw.transactions) }
  })
  const [page, setPage] = useState<Page>('home')
  const [pageDirection, setPageDirection] = useState<number>(1)
  const [modal, setModal] = useState<ModalState>(null)
  const [toast, setToast] = useState('')
  const reduced = useReducedMotion()

  // Authentication & Cloud Sync States
  const [isRestoringSession, setIsRestoringSession] = useState(true)
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null)
  const [showAuth, setShowAuth] = useState(false)
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'signup' | 'forgot' | 'reset_password'>('login')
  const [syncState, setSyncState] = useState<SyncState>('idle')
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null)
  const [migrationTxCount, setMigrationTxCount] = useState<number>(0)
  const [reconciliationHistory, setReconciliationHistory] = useState<ReconciliationRecord[]>([])

  const [isLocked, setIsLocked] = useState<boolean>(() => {
    const initialData = storage.read()
    const hasLock = !!(initialData.settings.appLock || initialData.settings.biometricLock)
    const wasUnlocked = sessionStorage.getItem('thogai_unlocked') === 'true'
    return hasLock && !wasUnlocked
  })

  // Notifications State
  const [showNotifications, setShowNotifications] = useState(false)
  const [unreadNotifCount, setUnreadNotifCount] = useState(0)

  // In-App Updater State
  const [updateInfo, setUpdateInfo] = useState<RemoteVersionInfo | null>(null)
  const [currentAppVersion, setCurrentAppVersion] = useState<string>('1.1.0')

  // Notification synchronization & alert evaluation
  useEffect(() => {
    const updateNotifs = async () => {
      await notificationService.syncNativeDetectedPayments()
      const symbol = currencies.find(c => c.code === data.settings.currency)?.symbol || '₹'
      notificationService.evaluateBudgetAndDueAlerts(
        data.budgets,
        data.transactions,
        symbol,
        data.settings.notifications.budget,
        data.settings.notifications.dues
      )
      const list = notificationService.getStoredNotifications()
      setUnreadNotifCount(list.filter(n => !n.read).length)
    }
    updateNotifs()
  }, [data.budgets, data.transactions, data.settings.currency, data.settings.notifications])

  // Configure daily reminder on settings change
  useEffect(() => {
    notificationService.scheduleDailyReminder(
      data.settings.notifications.dailyReminder ?? true,
      data.settings.notifications.dailyReminderTime || '20:30'
    )
  }, [data.settings.notifications.dailyReminder, data.settings.notifications.dailyReminderTime])

  // Check launch intent payment
  useEffect(() => {
    notificationService.checkLaunchPayment().then(lp => {
      if (lp && lp.amount) {
        const now = new Date().toISOString()
        open('expense', undefined, {
          id: newId(),
          date: now.slice(0, 10),
          category: data.settings.defaultCategory || 'Food & Dining',
          amount: lp.amount,
          type: 'expense',
          account: data.settings.defaultAccount || 'Cash',
          notes: lp.merchant ? `Payment to ${lp.merchant}` : '',
          description: lp.merchant ? `Payment to ${lp.merchant}` : '',
          recurring: false,
          createdAt: now,
          updatedAt: now
        })
      }
    })
  }, [])

  // Check for in-app updates on native platform
  useEffect(() => {
    if (isNativePlatform()) {
      updaterService.getCurrentAppInfo().then(info => {
        if (info.versionName) setCurrentAppVersion(info.versionName)
      })
      updaterService.checkForUpdate().then(res => {
        if (res.hasUpdate && res.remoteInfo) {
          setUpdateInfo(res.remoteInfo)
        }
      })
    }
  }, [])

  const handleCheckForUpdates = async () => {
    setToast('Checking for updates...')
    try {
      const res = await updaterService.checkForUpdate()
      if (res.hasUpdate && res.remoteInfo) {
        setUpdateInfo(res.remoteInfo)
      } else {
        setToast(`THOGAI is up to date (v${res.latestVersion || res.currentVersion})`)
      }
    } catch {
      setToast('Failed to check for updates. Check internet connection.')
    }
  }

  // Theme synchronization (runs immediately before any render)
  useEffect(() => {
    document.documentElement.dataset.theme = data.settings.theme;
    const lightThemes: ThemeId[] = ['liquid', 'cream']
    document.documentElement.style.colorScheme = lightThemes.includes(data.settings.theme) ? 'light' : 'dark';
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      const metaColors: Partial<Record<ThemeId, string>> = {
        navy: '#0c0c13',
        liquid: '#faf8fd',
        cream: '#fdf2e0',
        midnight: '#01241a',
        cyan: '#12141d'
      }
      metaThemeColor.setAttribute('content', metaColors[data.settings.theme] ?? '#0c0c13');
    }
  }, [data.settings.theme])

  // Session & Cloud Sync Lifecycle
  useEffect(() => {
    // 1. Sync State Subscription
    const unsubSync = cloudSync.subscribe((s, t) => {
      setSyncState(s)
      setLastSyncedAt(t)
    })

    // 2. Auth State Subscription
    const authSub = authService.onAuthStateChange(async (event, session, user) => {
      if (event === 'PASSWORD_RECOVERY') {
        setAuthInitialMode('reset_password')
        setShowAuth(true)
      } else if ((event === 'SIGNED_IN' || event === 'USER_UPDATED') && user) {
        if (typeof window !== 'undefined' && (window.location.hash || window.location.search.includes('code='))) {
          window.history.replaceState(null, '', window.location.pathname)
        }
        setCurrentUser(user)
        cloudSync.setUser(user)
        setShowAuth(false)
        setIsLocked(false)
        sessionStorage.removeItem('thogai_unlocked')
        const cached = await idbStorage.loadUserData(user.id)
        if (cached) {
          setData(cached)
        }
        const baseData: FinanceData = cached || {
          transactions: [],
          budgets: [],
          settings: { ...defaultSettings, name: user.name || '', appLock: false, appLockPin: '', biometricLock: false }
        }
        let fresh = await cloudSync.pull(user, baseData)
        // Preserve local device PIN and app lock settings (never wipe them on cloud pull!)
        const localPin = cached?.settings?.appLockPin || storage.read().settings.appLockPin || ''
        const localAppLock = Boolean((cached?.settings?.appLock ?? storage.read().settings.appLock) && localPin)
        const localBiometric = Boolean(cached?.settings?.biometricLock ?? storage.read().settings.biometricLock)
        fresh = {
          ...fresh,
          settings: {
            ...fresh.settings,
            appLock: localAppLock,
            appLockPin: localPin,
            biometricLock: localBiometric,
            name: fresh.settings.name || user.name || ''
          }
        }
        setData(fresh)
        storage.write(fresh)
        await idbStorage.saveUserData(user.id, fresh)
        const count = await cloudSync.checkGuestDataForMigration(user.id)
        if (count > 0) setMigrationTxCount(count)

        // Load reconciliation history
        idbStorage.getReconciliationHistory(user.id).then(setReconciliationHistory).catch(() => { })
        cloudSync.fetchReconciliationHistory(user).then((cloudH) => {
          if (cloudH && cloudH.length > 0) setReconciliationHistory(cloudH)
        }).catch(() => { })

        // Check if first-time onboarding should be presented
        if (!fresh.settings.onboardingCompleted && fresh.transactions.length === 0) {
          setModal({ mode: 'onboarding' })
        }
      } else if (event === 'SIGNED_OUT') {
        setCurrentUser(null)
        cloudSync.setUser(null)
        setReconciliationHistory([])
        if (isSupabaseConfigured()) {
          setShowAuth(true)
        }
      }
    })

    // 3. App Startup & Session Restoration
    const initApp = async () => {
      try {
        const { user } = await authService.getSession()
        if (user) {
          setCurrentUser(user)
          cloudSync.setUser(user)
          const cached = await idbStorage.loadUserData(user.id)
          if (cached) setData(cached)
          const baseData: FinanceData = cached || {
            transactions: [],
            budgets: [],
            settings: { ...defaultSettings, name: user.name || '' }
          }
          let fresh = await cloudSync.pull(user, baseData)
          // Preserve local device PIN and app lock settings (never wipe on app startup/update!)
          const initPin = cached?.settings?.appLockPin || storage.read().settings.appLockPin || ''
          const initAppLock = Boolean((cached?.settings?.appLock ?? storage.read().settings.appLock) && initPin)
          const initBiometric = Boolean(cached?.settings?.biometricLock ?? storage.read().settings.biometricLock)
          fresh = {
            ...fresh,
            settings: {
              ...fresh.settings,
              appLock: initAppLock,
              appLockPin: initPin,
              biometricLock: initBiometric,
              name: fresh.settings.name || user.name || ''
            }
          }
          setData(fresh)
          storage.write(fresh)
          await idbStorage.saveUserData(user.id, fresh)
          const count = await cloudSync.checkGuestDataForMigration(user.id)
          if (count > 0) setMigrationTxCount(count)

          idbStorage.getReconciliationHistory(user.id).then(setReconciliationHistory).catch(() => { })
          cloudSync.fetchReconciliationHistory(user).then((cloudH) => {
            if (cloudH && cloudH.length > 0) setReconciliationHistory(cloudH)
          }).catch(() => { })

          if (!fresh.settings.onboardingCompleted && fresh.transactions.length === 0) {
            setModal({ mode: 'onboarding' })
          }
        } else {
          if (isSupabaseConfigured()) {
            setShowAuth(true)
          } else {
            // Local / Offline Mode: load guest IndexedDB
            const guestCached = await idbStorage.loadUserData(null)
            if (guestCached) setData(guestCached)
            idbStorage.getReconciliationHistory(null).then(setReconciliationHistory).catch(() => { })
          }
        }
      } catch (err) {
        console.error('Session restoration error:', err)
      } finally {
        setIsRestoringSession(false)
      }
    }
    initApp()

    return () => {
      unsubSync()
      authSub.unsubscribe()
    }
  }, [])

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2800); return () => clearTimeout(t) }, [toast]);

  const save = (next: FinanceData) => {
    setData(next)
    storage.write(next)
    idbStorage.saveUserData(currentUser ? currentUser.id : null, next)
  }

  const setSettings = (patch: Partial<Settings>) => {
    const updated = { ...data.settings, ...patch }
    const next = { ...data, settings: updated }
    save(next)
    cloudSync.syncSettings(updated, currentUser)
  }

  const changePage = (next: Page, dir?: number) => {
    if (next === page) return
    if (dir !== undefined) {
      setPageDirection(dir)
    } else {
      const curIdx = navOrder.indexOf(page)
      const nextIdx = navOrder.indexOf(next)
      setPageDirection(nextIdx >= curIdx ? 1 : -1)
    }
    setPage(next)
  }


  const open = (type: TransactionType = 'expense', category?: string, draft?: Transaction) =>
    setModal({ mode: 'transaction', type, category, draft })
  const openAi = () => setModal({ mode: 'ai' })
  const openMoneyOwed = () => setModal({ mode: 'money_owed' })

  // Mark a split share as absorbed into personal expense
  const markAsMyExpense = (txId: string, splitId: string, amountToConvert: number) => {
    const tx = data.transactions.find(t => t.id === txId)
    if (!tx) return
    const splits = tx.splits
    if (!Array.isArray(splits)) return
    const updatedSplits = splits.map(s =>
      s.id === splitId
        ? { ...s, convertedToMyExpense: (s.convertedToMyExpense || 0) + amountToConvert }
        : s
    )
    const updated = { ...tx, splits: updatedSplits, updatedAt: new Date().toISOString() }
    const next = { ...data, transactions: data.transactions.map(t => t.id === txId ? updated : t) }
    save(next)
    cloudSync.syncTransaction('UPDATE', updated, currentUser)
    setToast(`Marked ${formatMoney(amountToConvert, data.settings.currency)} as personal expense`)
  }

  // Record repayment income inline without opening transaction form
  const inlineRecordRepayment = (details: {
    person: string; amount: number; splitId?: string; originatingTxId?: string; account?: string
  }) => {
    const now = new Date().toISOString()
    const targetAccount = details.account ||
      (details.originatingTxId ? data.transactions.find(t => t.id === details.originatingTxId)?.account : undefined) ||
      data.settings.defaultAccount ||
      'Cash'

    const repaymentTx: Transaction = {
      id: newId(),
      type: 'income',
      category: 'Friend Repayment',
      amount: details.amount,
      description: `Repayment from ${details.person}`,
      date: now.slice(0, 10),
      account: targetAccount,
      notes: '',
      recurring: false,
      createdAt: now,
      updatedAt: now,
      repaymentFor: { person: details.person, splitId: details.splitId, originatingTxId: details.originatingTxId },
    }
    const next = { ...data, transactions: [repaymentTx, ...data.transactions] }
    save(next)
    cloudSync.syncTransaction('CREATE', repaymentTx, currentUser)
    setToast(`${formatMoney(details.amount, data.settings.currency)} from ${details.person} recorded`)
  }

  // Open repayment in full transaction form with auto-fill
  const openRepaymentForm = (details: {
    person: string; amount: number; splitId?: string; originatingTxId?: string; account?: string
  }) => {
    const now = new Date().toISOString()
    const targetAccount = details.account ||
      (details.originatingTxId ? data.transactions.find(t => t.id === details.originatingTxId)?.account : undefined) ||
      data.settings.defaultAccount ||
      'Cash'

    setModal({
      mode: 'transaction',
      type: 'income',
      category: 'Friend Repayment',
      repaymentFor: {
        person: details.person,
        amount: details.amount,
        splitId: details.splitId,
        originatingTxId: details.originatingTxId
      },
      draft: {
        id: newId(),
        type: 'income',
        category: 'Friend Repayment',
        amount: details.amount,
        description: `Repayment from ${details.person}`,
        date: now.slice(0, 10),
        account: targetAccount,
        notes: '',
        recurring: false,
        createdAt: now,
        updatedAt: now,
        repaymentFor: {
          person: details.person,
          splitId: details.splitId,
          originatingTxId: details.originatingTxId
        }
      }
    })
  }

  const lockApp = () => {
    sessionStorage.removeItem('thogai_unlocked')
    setIsLocked(true)
    setToast('App locked')
  }

  const saveTransaction = (tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>, id?: string) => {
    const now = new Date().toISOString()
    const cleanId = (typeof id === 'string' && id.trim().length > 0) ? id.trim() : undefined
    const isNew = !cleanId
    const targetId = cleanId ?? newId()
    const transaction: Transaction = {
      ...tx,
      id: targetId,
      createdAt: cleanId ? data.transactions.find((x) => x.id === cleanId)?.createdAt ?? now : now,
      updatedAt: now
    }
    const nextTransactions = cleanId
      ? data.transactions.map((t) => (t.id === cleanId ? transaction : t))
      : [transaction, ...data.transactions]

    const next = { ...data, transactions: nextTransactions }
    save(next)
    cloudSync.syncTransaction(isNew ? 'CREATE' : 'UPDATE', transaction, currentUser)
    setModal(null)
    setToast(cleanId ? 'Transaction updated' : 'Transaction added')
  }



  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null)
  const askConfirm = (opts: Omit<ConfirmDialogState, 'onCancel'> & { onCancel?: () => void }) => {
    setConfirmDialog({
      ...opts,
      onConfirm: async () => {
        setConfirmDialog(null)
        await opts.onConfirm()
      },
      onCancel: () => {
        setConfirmDialog(null)
        opts.onCancel?.()
      }
    })
  }

  const deleteTransaction = (id: string) => {
    const tx = data.transactions.find((t) => t.id === id)
    if (!tx) return
    askConfirm({
      title: 'Delete transaction?',
      message: 'This transaction will be permanently removed from your ledger. This action cannot be undone.',
      confirmText: 'Delete',
      cancelText: 'Cancel',
      danger: true,
      icon: 'trash',
      onConfirm: () => {
        const next = { ...data, transactions: data.transactions.filter((t) => t.id !== id) }
        save(next)
        cloudSync.syncTransaction('DELETE', tx, currentUser)
        setToast('Transaction deleted')
      }
    })
  }

  const saveBudget = (category: string, limit: number, id?: string) => {
    const now = new Date().toISOString()
    const isNew = !id
    const b: Budget = {
      id: id ?? newId(),
      category,
      limit,
      period: 'monthly',
      createdAt: id ? data.budgets.find((x) => x.id === id)?.createdAt ?? now : now,
      updatedAt: now
    }
    const nextBudgets = id ? data.budgets.map((x) => (x.id === id ? b : x)) : [...data.budgets, b]
    const next = { ...data, budgets: nextBudgets }
    save(next)
    cloudSync.syncBudget(isNew ? 'CREATE' : 'UPDATE', b, currentUser)
    setModal(null)
    setToast(id ? 'Budget updated' : 'Budget added')
  }

  const handleManualSync = async () => {
    if (!currentUser) {
      if (isSupabaseConfigured()) {
        setShowAuth(true)
      } else {
        setToast('Your data is saved securely on this device.')
      }
      return
    }
    setToast('Syncing with cloud...')
    const fresh = await cloudSync.pull(currentUser, data)
    setData(fresh)
    setToast('Cloud synchronization complete')
  }

  const handleLogout = () => {
    askConfirm({
      title: 'Log out?',
      message: 'Your data is safely synced to your account. You can sign back in anytime to access it.',
      confirmText: 'Log Out',
      cancelText: 'Cancel',
      danger: true,
      icon: 'logout',
      onConfirm: async () => {
        try {
          await authService.signOut()
          setCurrentUser(null)
          cloudSync.setUser(null)
          setData(storage.read())
          setShowAuth(true)
          setToast('Logged out successfully')
        } catch {
          setToast("Couldn't log out right now. Please try again.")
        }
      }
    })
  }

  const handleImportGuestData = async () => {
    if (!currentUser) return
    try {
      const imported = await cloudSync.migrateGuestData(currentUser)
      setMigrationTxCount(0)
      setToast(`Imported ${imported} transactions to your cloud account`)
      const fresh = await cloudSync.pull(currentUser, data)
      setData(fresh)
    } catch {
      setToast('Failed to import data')
    }
  }

  const handleSkipMigration = async () => {
    if (currentUser) {
      await idbStorage.markDataMigrated(currentUser.id)
    }
    setMigrationTxCount(0)
  }

  // 1. Splash loading state (clean THOGAI brand experience)
  if (isRestoringSession) {
    return (
      <div className="thogai-splash">
        <img
          src={getThemeLogo(data.settings.theme)}
          alt="THOGAI"
          className="thogai-splash-logo"
        />
        <div className="thogai-splash-title">THOGAI</div>
        <div className="thogai-splash-subtitle">Know your money.</div>
        <div className="thogai-splash-spinner" />
      </div>
    )
  }

  // 2. Auth Screen
  if (showAuth && isSupabaseConfigured()) {
    return (
      <AuthScreen
        currentTheme={data.settings.theme}
        onThemeChange={(t) => setSettings({ theme: t })}
        onSuccess={async (user) => {
          setCurrentUser(user)
          cloudSync.setUser(user)
          setIsRestoringSession(true)
          setIsLocked(false)
          sessionStorage.removeItem('thogai_unlocked')
          try {
            const cached = await idbStorage.loadUserData(user.id)
            const baseData: FinanceData = cached || {
              transactions: [],
              budgets: [],
              settings: { ...defaultSettings, name: user.name || '', appLock: false, appLockPin: '', biometricLock: false }
            }
            let fresh = await cloudSync.pull(user, baseData)
            fresh = {
              ...fresh,
              settings: {
                ...fresh.settings,
                appLock: false,
                appLockPin: '',
                biometricLock: false,
                name: fresh.settings.name || user.name || ''
              }
            }
            setData(fresh)
            storage.write(fresh)
            await idbStorage.saveUserData(user.id, fresh)
            setShowAuth(false)
            setToast(`Welcome back, ${user.name || 'User'}! Synced from cloud`)
          } catch {
            setShowAuth(false)
            setToast(`Welcome back, ${user.name || 'User'}!`)
          } finally {
            setIsRestoringSession(false)
          }
        }}
        onContinueOffline={() => {
          setShowAuth(false)
          setToast('Continuing in Local Mode')
        }}
        initialMode={authInitialMode}
      />
    )
  }

  const s = snapshot(data.transactions, data.settings, undefined, data.budgets)

  const syncLabel = !currentUser
    ? 'Stored securely on this device'
    : syncState === 'syncing'
      ? 'Syncing...'
      : syncState === 'offline'
        ? 'Offline'
        : syncState === 'error'
          ? 'Sync issue'
          : 'Cloud synced · Secure'

  const SyncIcon = !currentUser
    ? HardDrive
    : syncState === 'syncing'
      ? RefreshCw
      : syncState === 'offline' || syncState === 'error'
        ? CloudOff
        : ShieldCheck

  return (
    <div className="app-shell">
      <AnimatePresence>
        {isLocked && (
          <LockScreen
            settings={data.settings}
            currentUser={currentUser}
            onUnlock={() => {
              sessionStorage.setItem('thogai_unlocked', 'true')
              setIsLocked(false)
            }}
            onResetLock={() => {
              setSettings({ appLock: false, appLockPin: '' })
              sessionStorage.setItem('thogai_unlocked', 'true')
              setIsLocked(false)
              setToast('App Lock PIN has been reset')
            }}
          />
        )}
      </AnimatePresence>

      <aside className="side-nav">
        <Brand theme={data.settings.theme} />
        <nav>
          {nav.map((item) => {
            const I = item.icon
            return (
              <button
                key={item.id}
                onClick={() => changePage(item.id, 0)}
                className={page === item.id ? 'active' : ''}
              >
                <I size={19} />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>
        <div className="side-note" title={currentUser ? `Sync status: ${syncLabel}` : 'Data is stored securely on this device'}>
          <SyncIcon size={17} className={syncState === 'syncing' ? 'spin' : ''} />
          <span>{syncLabel}</span>
        </div>
        {!isNativePlatform() && (
          <a
            href="/THOGAI.apk"
            download="THOGAI.apk"
            className="side-download-btn"
            title="Download THOGAI Android App (.apk)"
          >
            <Download size={16} />
            <span>Download Android App</span>
          </a>
        )}
      </aside>

      <main>
        <header className="topbar">
          <Brand small theme={data.settings.theme} />
          <div className="desktop-title">{nav.find((x) => x.id === page)?.label}</div>
          <div className="top-actions">
            {!isNativePlatform() && (
              <a
                href="/THOGAI.apk"
                download="THOGAI.apk"
                className="app-download-btn"
                title="Download THOGAI Android App (.apk)"
              >
                <Download size={14} />
                <span>Get App</span>
              </a>
            )}
            <SyncPill state={syncState} onClick={handleManualSync} lastSynced={lastSyncedAt} />
            <IconButton label="Add transaction" onClick={() => open()}>
              <Plus size={19} />
            </IconButton>
            <motion.button
              whileTap={buttonTap}
              className="ai-topbar-btn"
              onClick={openAi}
              aria-label="AI Advisor"
              title="AI Advisor"
            >
              <Sparkles size={16} />
              <span>AI</span>
            </motion.button>
            {(data.settings.appLock || data.settings.biometricLock) && (
              <IconButton label="Lock App" onClick={lockApp}>
                <LockKeyhole size={19} />
              </IconButton>
            )}
            <div style={{ position: 'relative' }}>
              <IconButton label="Notifications" onClick={() => setShowNotifications(true)}>
                <Bell size={19} />
              </IconButton>
              {unreadNotifCount > 0 && (
                <span className="notif-badge">{unreadNotifCount > 9 ? '9+' : unreadNotifCount}</span>
              )}
            </div>
            <IconButton label="Open settings" onClick={() => changePage('config', 1)} className="mobile-hide">
              <Settings2 size={19} />
            </IconButton>
          </div>
        </header>

        <AnimatePresence mode="popLayout" custom={pageDirection}>
          <motion.div
            key={page}
            custom={pageDirection}
            variants={reduced ? reducedMotionVariants : pageVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="page"
            style={{ willChange: 'transform, opacity' }}
          >
            {page === 'home' && (
              <HomePage
                data={data}
                snapshot={s}
                setPage={changePage}
                open={open}
                openAi={openAi}
                setSettings={setSettings}
              />
            )}
            {page === 'ledger' && (
              <Ledger
                transactions={data.transactions}
                currency={data.settings.currency}
                categories={data.settings.categories || defaultExpenseCategories}
                open={open}
                remove={deleteTransaction}
                onReconcile={() => setModal({ mode: 'reconcile' })}
                onOpenMoneyOwed={openMoneyOwed}
              />
            )}
            {page === 'budget' && (
              <BudgetPage
                data={data}
                setModal={setModal}
                save={save}
                toast={setToast}
                askConfirm={askConfirm}
              />
            )}
            {page === 'accounts' && (
              <AccountsPage
                data={data}
                setSettings={setSettings}
                open={open}
                toast={setToast}
                askConfirm={askConfirm}
              />
            )}
            {page === 'stats' && <StatsPage data={data} setPage={setPage} />}
            {page === 'config' && (
              <ConfigPage
                data={data}
                setSettings={setSettings}
                save={save}
                toast={setToast}
                setModal={setModal}
                setIsLocked={setIsLocked}
                currentUser={currentUser}
                syncState={syncState}
                lastSyncedAt={lastSyncedAt}
                onManualSync={handleManualSync}
                onLogout={handleLogout}
                onShowAuth={() => setShowAuth(true)}
                askConfirm={askConfirm}
                appVersion={currentAppVersion}
                onCheckUpdate={handleCheckForUpdates}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <nav className="bottom-nav">
        {nav.map((item) => {
          const I = item.icon
          const isActive = page === item.id
          return (
            <motion.button
              key={item.id}
              whileTap={buttonTap}
              onClick={() => changePage(item.id, 0)}
              className={isActive ? 'active' : ''}
            >
              <I size={20} />
              <span>{item.label}</span>
            </motion.button>
          )
        })}
      </nav>

      <motion.button
        whileTap={primaryButtonTap}
        whileHover={{ scale: 1.06, transition: { type: 'spring', stiffness: 380, damping: 30 } }}
        className="floating-add"
        onClick={() => open()}
        aria-label="Add transaction"
      >
        <Plus size={24} />
      </motion.button>

      <AnimatePresence>
        {modal?.mode === 'transaction' && (
          <TransactionModal
            initial={modal.draft}
            type={modal.type}
            category={modal.category}
            currency={data.settings.currency}
            categories={data.settings.categories || defaultExpenseCategories}
            incomeCategories={data.settings.incomeCategories || defaultIncomeCategories}
            accounts={data.settings.accounts || defaultAccounts}
            defaultAccount={data.settings.defaultAccount || 'Cash'}
            allTransactions={data.transactions}
            repaymentFor={modal.repaymentFor}
            close={() => setModal(null)}
            submit={saveTransaction}
          />
        )}

        {modal?.mode === 'budget' && (
          <BudgetModal
            initial={modal.draft}
            currency={data.settings.currency}
            categories={data.settings.categories || defaultExpenseCategories}
            close={() => setModal(null)}
            submit={saveBudget}
            onDelete={(id, cat) => {
              askConfirm({
                title: 'Delete category budget?',
                message: `Are you sure you want to remove the monthly target for "${cat}"? Transactions will not be deleted.`,
                confirmText: 'Delete',
                cancelText: 'Cancel',
                danger: true,
                icon: 'trash',
                onConfirm: () => {
                  const nextBudgets = data.budgets.filter((b) => b.id !== id)
                  save({ ...data, budgets: nextBudgets })
                  cloudSync.syncBudget('DELETE', { id, category: cat, limit: 0, period: 'monthly', createdAt: '', updatedAt: new Date().toISOString() }, currentUser)
                  setToast('Category budget deleted')
                }
              })
            }}
          />
        )}
        {modal?.mode === 'ai' && <AiModal data={data} close={() => setModal(null)} />}
        {modal?.mode === 'money_owed' && (
          <MoneyOwedModal
            transactions={data.transactions}
            currency={data.settings.currency}
            close={() => setModal(null)}
            onRecordRepayment={inlineRecordRepayment}
            onMarkAsMyExpense={markAsMyExpense}
            onOpenRepaymentForm={openRepaymentForm}
          />
        )}
        {showNotifications && (
          <NotificationsModal
            close={() => {
              setShowNotifications(false)
              setUnreadNotifCount(notificationService.getStoredNotifications().filter(n => !n.read).length)
            }}
            onRecordPayment={(p) => {
              const now = new Date().toISOString()
              open('expense', undefined, {
                id: newId(),
                date: now.slice(0, 10),
                category: data.settings.defaultCategory || 'Food & Dining',
                amount: p.amount,
                type: 'expense',
                account: data.settings.defaultAccount || 'Cash',
                notes: p.merchant ? `Payment to ${p.merchant}` : '',
                description: p.merchant ? `Payment to ${p.merchant}` : '',
                recurring: false,
                createdAt: now,
                updatedAt: now
              })
            }}
            onOpenBudget={() => changePage('budget', 1)}
            onOpenDues={() => setModal({ mode: 'money_owed' })}
          />
        )}
        {updateInfo && (
          <UpdateModal
            info={updateInfo}
            currentVersion={currentAppVersion}
            close={() => setUpdateInfo(null)}
          />
        )}
        {modal?.mode === 'pin_setup' && (
          <PinSetupModal
            close={() => setModal(null)}
            onSave={(pin) => {
              setSettings({ appLock: true, appLockPin: security.hashPin(pin) })
              setModal(null)
              setToast(modal.nextAction === 'changePin' ? 'PIN updated' : 'App Lock PIN configured')
            }}
          />
        )}
        {modal?.mode === 'categories' && (
          <CategoriesModal
            categories={data.settings.categories || defaultExpenseCategories}
            incomeCategories={data.settings.incomeCategories || defaultIncomeCategories}
            defaultCategory={data.settings.defaultCategory}
            onUpdateExpense={(cats, def) => {
              const patch: Partial<Settings> = { categories: cats }
              if (def) patch.defaultCategory = def
              setSettings(patch)
            }}
            onUpdateIncome={(cats) => {
              setSettings({ incomeCategories: cats })
            }}
            toast={setToast}
            askConfirm={askConfirm}
            close={() => setModal(null)}
          />
        )}
        {modal?.mode === 'accounts' && (
          <AccountsModal
            accounts={data.settings.accounts || defaultAccounts}
            defaultAccount={data.settings.defaultAccount || 'Cash'}
            onUpdate={(accs, def) => {
              const patch: Partial<Settings> = { accounts: accs }
              if (def) patch.defaultAccount = def
              setSettings(patch)
            }}
            toast={setToast}
            askConfirm={askConfirm}
            close={() => setModal(null)}
          />
        )}
        {modal?.mode === 'privacy' && <PrivacyModal close={() => setModal(null)} />}
        {modal?.mode === 'terms' && <TermsModal close={() => setModal(null)} />}
        {modal?.mode === 'reconcile' && (
          <ReconciliationModal
            accounts={data.settings.accounts || defaultAccounts}
            defaultAccount={data.settings.defaultAccount || 'Cash'}
            transactions={data.transactions}
            currency={data.settings.currency}
            close={() => setModal(null)}
            onAddTransaction={(draft) => {
              setModal({ mode: 'transaction', draft: draft as Transaction })
            }}
            onEditTransaction={(tx) => {
              setModal({ mode: 'transaction', draft: tx })
            }}
            onDeleteTransaction={(id) => {
              deleteTransaction(id)
            }}
            onOpenHistory={() => {
              setModal({ mode: 'reconciliation_history' })
            }}
            onSaveRecord={async (record) => {
              await idbStorage.saveReconciliationRecord(currentUser ? currentUser.id : null, record)
              if (currentUser) {
                await cloudSync.syncReconciliationRecord(record, currentUser).catch(() => { })
              }
              setReconciliationHistory((prev) => [record, ...prev.filter((r) => r.id !== record.id)])
            }}
            toast={setToast}
            askConfirm={askConfirm}
          />
        )}
        {modal?.mode === 'reconciliation_history' && (
          <ReconciliationHistoryModal
            history={reconciliationHistory}
            currency={data.settings.currency}
            close={() => setModal(null)}
          />
        )}
        {modal?.mode === 'onboarding' && (
          <OnboardingModal
            currentSettings={data.settings}
            close={() => setModal(null)}
            onComplete={async ({ settings: patch, initialTransactions }) => {
              let nextData: FinanceData = {
                ...data,
                settings: { ...data.settings, ...patch, onboardingCompleted: true }
              }
              if (initialTransactions && initialTransactions.length > 0) {
                nextData = {
                  ...nextData,
                  transactions: [...initialTransactions, ...nextData.transactions]
                }
              }
              save(nextData)
              // Sync settings to cloud immediately so startingBalance, currency etc.
              // are available when the user logs in on another device
              if (currentUser) {
                cloudSync.syncSettings(nextData.settings, currentUser).catch(() => {})
              }
              if (patch.name && currentUser) {
                authService.updateProfile(patch.name).catch(() => { })
              }
              setToast('Welcome to THOGAI')
            }}
          />
        )}
        {migrationTxCount > 0 && (
          <MigrationModal
            count={migrationTxCount}
            onImport={handleImportGuestData}
            onSkip={handleSkipMigration}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmDialog && <ConfirmModal {...confirmDialog} />}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            className="toast"
            initial={{ opacity: 0, y: 16, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { ...snapSpring, opacity: { duration: 0.12 } } }}
            exit={{ opacity: 0, y: 10, scale: 0.96, transition: { duration: 0.16, ease: [0.4, 0, 0.6, 1] } }}
          >
            <Check size={16} />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function HomePage({ data, snapshot: s, setPage, open, openAi, setSettings }: { data: FinanceData; snapshot: ReturnType<typeof snapshot>; setPage: (p: Page, dir?: number) => void; open: (t?: TransactionType, c?: string) => void; openAi: () => void; setSettings: (p: Partial<Settings>) => void }) { const h = new Date().getHours(); const greeting = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; const f = (n: number) => formatMoney(n, data.settings.currency); const has = data.transactions.length > 0 || data.settings.monthlyBudget > 0 || data.budgets.length > 0; const recent = [...data.transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4); const state = budgetState(s.expenses, s.budget); const insight = s.budget ? s.expenses > s.budget ? 'Your spending is over your monthly budget.' : s.budgetRemaining > 0 ? `You have ${f(s.budgetRemaining)} left in this month’s budget.` : 'You have reached this month’s budget.' : s.expenses ? 'Every expense is now part of your financial picture.' : 'Add your first transaction to see an honest overview.'; return <>{!has ? <Empty onAction={(x) => x === 'budget' ? setPage('budget', 1) : open(x)} /> : <div className="home-layout"><section className="hero-area"><div className="greeting"><p>{greeting}{data.settings.name ? `, ${data.settings.name}` : ''}</p><h1>Let’s make today count.</h1></div><div className="insight insight-clickable" onClick={openAi} role="button" tabIndex={0} title="Tap to ask THOGAI AI"><div className="insight-icon"><TrendingUp size={18} /></div><p>{insight}</p><span className="ai-badge"><Sparkles size={11} /> Ask AI</span></div><motion.section className="balance-card" initial={{ opacity: 0, scale: .98, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={iosSpring}><div className="balance-top"><span>Remaining balance</span><IconButton label={data.settings.hideBalance ? 'Show balance' : 'Hide balance'} onClick={() => setSettings({ hideBalance: !data.settings.hideBalance })}>{data.settings.hideBalance ? <EyeOff size={18} /> : <Eye size={18} />}</IconButton></div><h2>{data.settings.hideBalance ? '••••••' : f(s.balance)}</h2><div className="balance-foot"><span><span className="dot"></span>Available this month</span><span>{s.income ? `${Math.round((s.balance / s.income) * 100)}% retained` : ''}</span></div></motion.section></section><motion.section className="summary-grid" variants={homeSectionContainer} initial="initial" animate="animate"><Metric label="Income" value={f(s.income)} detail="Money in" icon={<ArrowDownLeft size={18} />} tone="positive" /><Metric label="Expenses" value={f(s.expenses)} detail="Money spent" icon={<ArrowUpRight size={18} />} tone="negative" /><Metric label="Previous dues" value={f(s.dues)} detail="Separate from expenses" icon={<Landmark size={18} />} tone="neutral" /><Metric label="Paid out" value={f(s.paidOut)} detail="Expenses + dues" icon={<CircleDollarSign size={18} />} tone="neutral" /></motion.section><section className="section-block budget-overview"><div className="section-title"><div><p className="eyebrow">Monthly plan</p><h2>Budget overview</h2></div><button className="text-button" onClick={() => setPage('budget', 1)}>Manage <ChevronRight size={15} /></button></div>{s.budget ? <><div className="budget-main"><div><strong>{f(s.expenses)} <span>of {f(s.budget)}</span></strong><p>{f(s.budgetRemaining)} remaining</p></div><b className={`percentage ${state}`}>{Math.round(s.budgetUsed)}% used</b></div><Progress value={s.budgetUsed} state={state} /></> : <div className="inline-empty"><p>Give every rupee a job with a monthly budget.</p><button className="button compact" onClick={() => setPage('budget', 1)}>Set budget</button></div>}</section><section className="section-block"><div className="section-title"><div><p className="eyebrow">Spend smarter</p><h2>Quick expense</h2></div><span className="muted">One tap to start</span></div><div className="quick-grid">{['Food & Dining', 'Groceries', 'Transport', 'Fuel', 'Snacks'].map(c => { const I = categoryIcons[c] ?? ReceiptText; return <button key={c} onClick={() => open('expense', c)}><span><I size={20} /></span>{c}</button> })}</div></section><section className="section-block recent"><div className="section-title"><div><p className="eyebrow">Your activity</p><h2>Recent transactions</h2></div><button className="text-button" onClick={() => setPage('ledger', 1)}>See all <ChevronRight size={15} /></button></div>{recent.length ? <motion.div className="transactions mini" variants={listContainerVariants} initial="initial" animate="animate">{recent.map(t => <TransactionRow key={t.id} tx={t} currency={data.settings.currency} />)}</motion.div> : <p className="muted pad">No transactions yet.</p>}</section></div>}</> }
function Metric({ label, value, detail, icon, tone }: { label: string; value: string; detail: string; icon: React.ReactNode; tone: string }) { return <motion.div className="metric" variants={homeSectionItem}><span className={`metric-icon ${tone}`}>{icon}</span><div><p>{label}</p><strong>{value}</strong><small>{detail}</small></div></motion.div> }

function Ledger({
  transactions,
  currency,
  categories: cats,
  open,
  remove,
  onReconcile,
  onOpenMoneyOwed,
}: {
  transactions: Transaction[]
  currency: string
  categories: string[]
  open: (t?: TransactionType, c?: string, d?: Transaction) => void
  remove: (id: string) => void
  onReconcile: () => void
  onOpenMoneyOwed?: () => void
}) {
  const [query, setQuery] = useState('')
  const [type, setType] = useState<'all' | TransactionType>('all')
  const [category, setCategory] = useState('all')



  // Date filter state: 'all' | 'today' | 'yesterday' | 'specific' | 'range' | 'YYYY-MM'
  const [dateFilter, setDateFilter] = useState('all')
  const [specificDate, setSpecificDate] = useState<string>(() => today())
  const [rangeStart, setRangeStart] = useState<string>(() => {
    const d = new Date()
    d.setDate(1)
    return d.toISOString().slice(0, 10)
  })
  const [rangeEnd, setRangeEnd] = useState<string>(() => today())

  const todayStr = useMemo(() => today(), [])
  const yesterdayStr = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() - 1)
    return d.toISOString().slice(0, 10)
  }, [])

  const months = useMemo(
    () => [...new Set(transactions.map((t) => t.date.slice(0, 7)))].sort().reverse(),
    [transactions]
  )

  const dateFilterOptions = useMemo(() => {
    return [
      { value: 'all', label: 'All dates' },
      { value: 'today', label: 'Today' },
      { value: 'yesterday', label: 'Yesterday' },
      { value: 'specific', label: 'Specific date...' },
      { value: 'range', label: 'Date range...' },
      ...months.map((m) => ({
        value: m,
        label: new Date(`${m}-01T12:00:00`).toLocaleDateString(undefined, {
          month: 'long',
          year: 'numeric'
        })
      }))
    ]
  }, [months])

  const filtered = useMemo(() => {
    return transactions
      .filter((t) => {
        if (type !== 'all' && t.type !== type) return false
        if (category !== 'all' && t.category !== category) return false

        // Date filtering
        if (dateFilter === 'today') {
          if (t.date !== todayStr) return false
        } else if (dateFilter === 'yesterday') {
          if (t.date !== yesterdayStr) return false
        } else if (dateFilter === 'specific') {
          if (t.date !== specificDate) return false
        } else if (dateFilter === 'range') {
          if (t.date < rangeStart || t.date > rangeEnd) return false
        } else if (dateFilter !== 'all') {
          if (t.date.slice(0, 7) !== dateFilter) return false
        }

        if (query.trim()) {
          const matchText = `${t.category} ${t.account || ''} ${t.description} ${t.notes}`.toLowerCase()
          if (!matchText.includes(query.toLowerCase())) return false
        }

        return true
      })
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [transactions, query, type, category, dateFilter, specificDate, rangeStart, rangeEnd, todayStr, yesterdayStr])

  const groups = groupByDate(filtered)
  const monthGroups = groupByMonth(filtered)
  // Use month-grouped sticky-header view when filter spans multiple days
  const useMonthView = !['today', 'yesterday', 'specific'].includes(dateFilter)
  const receivables = getOutstandingReceivables(transactions)
  const totalReceivable = receivables.reduce((s, r) => s + r.totalOwed, 0)

  return (
    <div className="ledger-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Money movement</p>
          <h1>Ledger</h1>
          <p>Every inflow, expense and outstanding due.</p>
        </div>
        <div className="heading-actions desktop-heading-actions">
          <button
            type="button"
            className="button secondary desktop-reconcile"
            onClick={onReconcile}
            title="Reconcile with bank statement"
          >
            <Scale size={16} /> Reconcile
          </button>
          <button
            type="button"
            className="button primary desktop-add"
            onClick={() => open()}
          >
            <Plus size={17} /> Add transaction
          </button>
        </div>
      </div>

      {/* Mobile-only secondary Reconcile action row right under header description */}
      <div className="mobile-ledger-reconcile">
        <button
          type="button"
          className="button secondary mobile-reconcile-btn"
          onClick={onReconcile}
          title="Reconcile with bank statement"
        >
          <Scale size={15} /> Reconcile
        </button>
      </div>

      {/* Ledger tools */}
      {/* Money Owed Banner */}
      {totalReceivable > 0 && onOpenMoneyOwed && (
        <div className="money-owed-banner">
          <div className="money-owed-banner-left">
            <Users size={18} />
            <div>
              <strong>Money owed to you</strong>
              <span>{formatMoney(totalReceivable, currency)} · {receivables.length} {receivables.length === 1 ? 'person' : 'people'}</span>
            </div>
          </div>
          <button type="button" className="button compact secondary" onClick={onOpenMoneyOwed}>
            View details
          </button>
        </div>
      )}

      <div className="ledger-tools">
        <label className="search">
          <Search size={18} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ledger by text, note or account"
          />
        </label>
        <div className="filters">
          <div className="filters-row-primary">
            <ThemedSelect
              ariaLabel="Transaction type"
              value={type}
              onChange={(v) => setType(v as typeof type)}
              options={[
                { value: 'all', label: 'All types' },
                { value: 'income', label: 'Income', icon: <ArrowDownLeft size={14} /> },
                { value: 'expense', label: 'Expenses', icon: <ArrowUpRight size={14} /> },
                { value: 'due', label: 'Dues', icon: <Landmark size={14} /> }
              ]}
              compact
            />
            <ThemedSelect
              ariaLabel="Category filter"
              value={category}
              onChange={(v) => setCategory(v)}
              options={[
                { value: 'all', label: 'All categories' },
                ...cats.map((c) => {
                  const I = categoryIcons[c] || ReceiptText
                  return { value: c, label: c, icon: <I size={14} /> }
                })
              ]}
              compact
              searchable
              searchPlaceholder="Filter category..."
            />
          </div>
          <div className="filters-row-date">
            <ThemedDateFilter
              dateFilter={dateFilter}
              onDateFilterChange={setDateFilter}
              specificDate={specificDate}
              onSpecificDateChange={setSpecificDate}
              rangeStart={rangeStart}
              rangeEnd={rangeEnd}
              onRangeChange={(start, end) => {
                setRangeStart(start)
                setRangeEnd(end)
              }}
              months={months}
            />
          </div>
        </div>
      </div>

      {filtered.length ? (
        <div className="ledger-list">
          {useMonthView ? (
            monthGroups.map(({ month, label, transactions: monthTxs }) => {
              const monthIncome = monthTxs.filter(t => t.type === 'income').reduce((s, t) => s + t.amount, 0)
              const monthExpense = monthTxs.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
              const monthNet = monthIncome - monthExpense
              const dayGroups = groupByDate(monthTxs)
              return (
                <div key={month} className="month-group">
                  <div className="month-sticky-header">
                    <div className="month-sticky-label">{label}</div>
                    <div className="month-sticky-stats">
                      <span className="month-stat positive">+{formatMoney(monthIncome, currency)}</span>
                      <span className="month-stat negative">−{formatMoney(monthExpense, currency)}</span>
                      <span className={`month-stat net ${monthNet >= 0 ? 'positive' : 'negative'}`}>
                        {monthNet >= 0 ? '+' : '−'}{formatMoney(Math.abs(monthNet), currency)}
                      </span>
                    </div>
                  </div>
                  {Object.entries(dayGroups).map(([date, items]) => (
                    <section key={date} className="day-group">
                      <h3 className="day-label">{labelDate(date)}</h3>
                      <motion.div className="transactions" variants={listContainerVariants} initial="initial" animate="animate">
                        {items.map((t) => (
                          <TransactionRow
                            key={t.id}
                            tx={t}
                            currency={currency}
                            onClick={() => open(t.type, t.category, t)}
                            actions={
                              <>
                                <IconButton label="Edit transaction" onClick={(e) => { e.stopPropagation(); open(t.type, t.category, t) }}><Pencil size={16} /></IconButton>
                                <IconButton label="Delete transaction" onClick={(e) => { e.stopPropagation(); remove(t.id) }}><Trash2 size={16} /></IconButton>
                              </>
                            }
                          />
                        ))}
                      </motion.div>
                    </section>
                  ))}
                </div>
              )
            })
          ) : (
            Object.entries(groups).map(([date, items]) => (
              <section key={date}>
                <h3>{labelDate(date)}</h3>
                <motion.div className="transactions" variants={listContainerVariants} initial="initial" animate="animate">
                  {items.map((t) => (
                    <TransactionRow
                      key={t.id}
                      tx={t}
                      currency={currency}
                      onClick={() => open(t.type, t.category, t)}
                      actions={
                        <>
                          <IconButton label="Edit transaction" onClick={(e) => { e.stopPropagation(); open(t.type, t.category, t) }}><Pencil size={16} /></IconButton>
                          <IconButton label="Delete transaction" onClick={(e) => { e.stopPropagation(); remove(t.id) }}><Trash2 size={16} /></IconButton>
                        </>
                      }
                    />
                  ))}
                </motion.div>
              </section>
            ))
          )}
        </div>
      ) : (
        <div className="no-results">
          <Filter size={24} />
          <h2>No matching entries</h2>
          <p>Try changing your filters or add a new transaction.</p>
        </div>
      )}
    </div>
  )
}

function TransactionRow({
  tx,
  currency,
  actions,
  onClick
}: {
  tx: Transaction
  currency: string
  actions?: React.ReactNode
  onClick?: () => void
}) {
  const I = tx.type === 'income' ? ArrowDownLeft : tx.type === 'due' ? Landmark : categoryIcons[tx.category] ?? ReceiptText
  const hasPersonalShare = tx.personalShare !== undefined && tx.personalShare < tx.amount
  const isRepayment = tx.type === 'income' && tx.category === 'Friend Repayment'
  // v4 split model display
  const isSplitExpense = tx.type === 'expense' && tx.paidFor === 'others' && Array.isArray(tx.splits) && tx.splits.length > 0
  const splitPeople = isSplitExpense ? tx.splits!.filter(s => s.person.trim()).map(s => s.person.trim()) : []
  const myShareAmt = isSplitExpense ? (tx.myShare ?? 0) : null
  // repayment from person
  const repaymentPerson = isRepayment && tx.repaymentFor?.person ? tx.repaymentFor.person : null

  return (
    <motion.article
      className="transaction"
      onClick={onClick}
      style={{ cursor: onClick ? 'pointer' : undefined }}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      variants={listItemVariants}
      whileTap={onClick ? { scale: 0.988, transition: { type: 'spring', stiffness: 500, damping: 32 } } : undefined}
    >
      <span className={`transaction-icon ${tx.type}`}>
        <I size={18} />
      </span>
      <div className="transaction-main">
        <strong>{tx.description || tx.category}</strong>
        <span>
          {tx.category}
          {tx.account ? ` · ${tx.account}` : ''}
          {isRepayment && repaymentPerson ? ` · from ${repaymentPerson}` : isRepayment ? ' · Repayment' : ''}
          {isSplitExpense && splitPeople.length > 0 && (
            <span style={{ display: 'block', fontSize: 10, color: 'var(--muted)', marginTop: 1 }}>
              Shared with {splitPeople.join(', ')}
            </span>
          )}
          {hasPersonalShare && (
            <span style={{ display: 'block', fontSize: 10, color: 'var(--muted)', marginTop: 1 }}>
              Your share: {formatMoney(tx.personalShare!, currency)}
            </span>
          )}
          {tx.recurring ? ' · Recurring' : ''}
          {tx.notes ? ` · ${tx.notes}` : ''}
        </span>
      </div>
      <div className={`transaction-value ${tx.type}`}>
        <strong>
          {tx.type === 'income' ? '+' : '−'} {formatMoney(tx.amount, currency)}
        </strong>
        {isSplitExpense && myShareAmt !== null ? (
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>
            Personal: {formatMoney(myShareAmt, currency)}
          </span>
        ) : hasPersonalShare ? (
          <span style={{ fontSize: 11, color: 'var(--muted)' }}>
            {formatMoney(tx.personalShare!, currency)} yours
          </span>
        ) : isRepayment ? (
          <span>Repayment</span>
        ) : (
          <span>{tx.type === 'due' ? 'Due paid' : tx.type}</span>
        )}
      </div>
      {actions && (
        <div className="row-actions" onClick={(e) => e.stopPropagation()}>
          {actions}
        </div>
      )}
    </motion.article>
  )
}


// ─── Accounts Page ────────────────────────────────────────────────────────────
function AccountsPage({
  data,
  setSettings,
  open,
  toast,
  askConfirm
}: {
  data: FinanceData
  setSettings: (p: Partial<Settings>) => void
  open: (t?: TransactionType, c?: string) => void
  toast: (s: string) => void
  askConfirm: (opts: Omit<ConfirmDialogState, 'onCancel'> & { onCancel?: () => void }) => void
}) {
  const { settings, transactions } = data
  const f = (n: number) => formatMoney(n, settings.currency)
  const accountBalances = getAccountBalances(transactions, settings)
  const totalBalance = accountBalances.reduce((s, a) => s + a.balance, 0)

  const [editingAccount, setEditingAccount] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const [newAccName, setNewAccName] = useState('')
  const [showAddAcc, setShowAddAcc] = useState(false)

  const startEdit = (acc: string, currentBalance: number) => {
    setEditingAccount(acc)
    setEditValue(String(currentBalance === 0 ? '' : currentBalance))
  }

  const commitEdit = (acc: string) => {
    const val = parseFloat(editValue)
    const newBalance = Number.isFinite(val) ? val : 0
    const updated = { ...settings.accountBalances, [acc]: newBalance }
    setSettings({ accountBalances: updated, startingBalance: Object.values(updated).reduce((s, v) => s + v, 0) })
    setEditingAccount(null)
    toast(`${acc} balance updated`)
  }

  const addAccount = () => {
    const name = newAccName.trim()
    if (!name) return
    if (settings.accounts.some(a => a.toLowerCase() === name.toLowerCase())) {
      toast('Account already exists')
      return
    }
    const newAccounts = [...settings.accounts, name]
    const newBalances = { ...settings.accountBalances, [name]: 0 }
    setSettings({ accounts: newAccounts, accountBalances: newBalances })
    setNewAccName('')
    setShowAddAcc(false)
    toast(`${name} added`)
  }

  const removeAccount = (acc: string) => {
    if (settings.accounts.length <= 1) { toast('At least one account is required'); return }
    askConfirm({
      title: `Remove "${acc}"?`,
      message: `Transactions tagged to "${acc}" won't be deleted — just re-tag them if needed.`,
      confirmText: 'Remove',
      danger: true,
      icon: 'trash',
      onConfirm: () => {
        const newAccounts = settings.accounts.filter(a => a !== acc)
        const newBalances = { ...settings.accountBalances }
        delete newBalances[acc]
        const newDef = settings.defaultAccount === acc ? newAccounts[0] : settings.defaultAccount
        setSettings({ accounts: newAccounts, accountBalances: newBalances, defaultAccount: newDef })
        toast(`${acc} removed`)
      }
    })
  }

  const setDefault = (acc: string) => {
    setSettings({ defaultAccount: acc })
    toast(`${acc} set as default`)
  }

  return (
    <div className="accounts-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Your wallets</p>
          <h1>Accounts</h1>
          <p>Track each bank, cash, or wallet separately.</p>
        </div>
        <div className="heading-actions desktop-heading-actions">
          <button className="button primary desktop-add" onClick={() => { setShowAddAcc(true); setNewAccName('') }}>
            <Plus size={17} /> Add account
          </button>
        </div>
      </div>

      {/* Total balance hero */}
      <motion.section className="accounts-total-card" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={iosSpring}>
        <div className="accounts-total-label">Total balance across all accounts</div>
        <div className="accounts-total-value">{f(totalBalance)}</div>
        <div className="accounts-total-sub">{settings.accounts.length} account{settings.accounts.length !== 1 ? 's' : ''}</div>
      </motion.section>

      {/* Per-account cards */}
      <motion.div className="accounts-list" variants={listContainerVariants} initial="initial" animate="animate">
        {accountBalances.map(({ account, startingBalance, balance }) => {
          const I = accountIcons[account] || WalletCards
          const isDefault = settings.defaultAccount === account
          const isEditing = editingAccount === account
          return (
            <motion.div
              key={account}
              className={`account-card ${isDefault ? 'is-default' : ''}`}
              variants={listItemVariants}
            >
              <div className="account-card-top">
                <span className="account-card-icon"><I size={20} /></span>
                <div className="account-card-info">
                  <div className="account-card-name">
                    {account}
                    {isDefault && <span className="account-default-badge">Default</span>}
                  </div>
                  <div className="account-card-sub">
                    {startingBalance !== 0 ? `Opening ₹${startingBalance.toLocaleString('en-IN')} · ` : ''}
                    {transactions.filter(t => (t.account || settings.defaultAccount) === account).length} transactions
                  </div>
                </div>
                <div className={`account-card-balance ${balance < 0 ? 'negative' : 'positive'}`}>
                  {f(balance)}
                </div>
              </div>

              {isEditing ? (
                <div className="account-card-edit">
                  <label>Opening balance</label>
                  <div className="account-edit-row">
                    <input
                      type="number"
                      inputMode="decimal"
                      className="setting-input amount"
                      value={editValue}
                      onChange={e => setEditValue(e.target.value)}
                      placeholder="0"
                      autoFocus
                      onKeyDown={e => { if (e.key === 'Enter') commitEdit(account); if (e.key === 'Escape') setEditingAccount(null) }}
                    />
                    <button className="button compact primary" onClick={() => commitEdit(account)}>Save</button>
                    <button className="button compact ghost" onClick={() => setEditingAccount(null)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <div className="account-card-actions">
                  <button className="button compact ghost" onClick={() => startEdit(account, startingBalance)}>
                    <Pencil size={13} /> Set opening balance
                  </button>
                  {!isDefault && (
                    <button className="button compact ghost" onClick={() => setDefault(account)}>
                      <Check size={13} /> Set default
                    </button>
                  )}
                  {!isDefault && (
                    <button className="button compact ghost danger-ghost" onClick={() => removeAccount(account)}>
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          )
        })}
      </motion.div>

      {/* Add account inline form */}
      {showAddAcc && (
        <motion.div
          className="account-add-form"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 4 }}
        >
          <input
            value={newAccName}
            onChange={e => setNewAccName(e.target.value)}
            placeholder="Account name (e.g. Indian Bank, KVB, Paytm...)"
            autoFocus
            onKeyDown={e => { if (e.key === 'Enter') addAccount(); if (e.key === 'Escape') setShowAddAcc(false) }}
          />
          <div className="account-add-actions">
            <button className="button compact primary" onClick={addAccount} disabled={!newAccName.trim()}>
              <Plus size={15} /> Add
            </button>
            <button className="button compact ghost" onClick={() => setShowAddAcc(false)}>Cancel</button>
          </div>
        </motion.div>
      )}

      {/* Mobile add button */}
      <div className="mobile-add-row">
        <button className="button secondary" onClick={() => { setShowAddAcc(true); setNewAccName('') }}>
          <Plus size={16} /> Add account
        </button>
      </div>
    </div>
  )
}

function BudgetPage({
  data,
  setModal,
  save,
  toast,
  askConfirm
}: {
  data: FinanceData
  setModal: (m: ModalState) => void
  save: (d: FinanceData) => void
  toast?: (s: string) => void
  askConfirm: (opts: Omit<ConfirmDialogState, 'onCancel'> & { onCancel?: () => void }) => void
}) {
  const f = (n: number) => formatMoney(n, data.settings.currency)
  const budgets = data.budgets
  const totalCategoryBudget = budgets.reduce((acc, b) => acc + (b.limit || 0), 0)
  const effectiveMonthlyBudget = data.settings.monthlyBudget > 0 ? data.settings.monthlyBudget : totalCategoryBudget
  const totalSpent = snapshot(data.transactions, data.settings, undefined, data.budgets).expenses
  const setOverall = (raw: string) => {
    const amount = Math.max(0, Number(raw) || 0)
    save({ ...data, settings: { ...data.settings, monthlyBudget: amount } })
  }
  const remove = (id: string, category: string) => {
    askConfirm({
      title: 'Delete category budget?',
      message: `Are you sure you want to remove the monthly target for "${category}"? Transactions will not be deleted.`,
      confirmText: 'Delete',
      cancelText: 'Cancel',
      danger: true,
      icon: 'trash',
      onConfirm: () => {
        save({ ...data, budgets: data.budgets.filter((b) => b.id !== id) })
        toast?.('Category budget deleted')
      }
    })
  }
  const reset = () => {
    askConfirm({
      title: 'Reset all category budgets?',
      message: 'This will remove all category spending targets. Your transactions will not be affected.',
      confirmText: 'Reset all',
      cancelText: 'Cancel',
      danger: true,
      icon: 'reset',
      onConfirm: () => {
        save({ ...data, budgets: [] })
        toast?.('All category budgets reset')
      }
    })
  }
  return (
    <div className="budget-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Plan with intent</p>
          <h1>Budget</h1>
          <p>Set limits and see how every category is doing.</p>
        </div>
        <button className="button primary desktop-add" onClick={() => setModal({ mode: 'budget' })}>
          <Plus size={17} /> Add category
        </button>
      </div>
      <section className="overall-budget">
        <div>
          <span className="eyebrow">Monthly overall budget</span>
          <h2>{f(effectiveMonthlyBudget)}</h2>
          <p>
            {f(totalSpent)} spent this month
            {data.settings.monthlyBudget <= 0 && totalCategoryBudget > 0
              ? ` · Sum of ${budgets.length} category ${budgets.length === 1 ? 'budget' : 'budgets'}`
              : ''}
          </p>
        </div>
        <label>
          <span>Set monthly limit</span>
          <input
            type="number"
            min="0"
            inputMode="decimal"
            value={data.settings.monthlyBudget || ''}
            onChange={(e) => setOverall(e.target.value)}
            placeholder={totalCategoryBudget > 0 ? String(totalCategoryBudget) : '0'}
          />
        </label>
      </section>
      <section className="section-block category-budget">
        <div className="section-title">
          <div>
            <p className="eyebrow">By category</p>
            <h2>Category budgets</h2>
          </div>
          {budgets.length > 0 && (
            <button className="text-button danger-text" onClick={reset}>
              <RotateCcw size={14} /> Reset
            </button>
          )}
        </div>
        {budgets.length ? (
          <motion.div
            className="budget-list"
            variants={listContainerVariants}
            initial="initial"
            animate="animate"
          >
            {budgets.map((b) => {
              const spent = categorySpend(data.transactions, b.category)
              const pct = b.limit ? (spent / b.limit) * 100 : 0
              const state = budgetState(spent, b.limit)
              const I = categoryIcons[b.category] ?? ReceiptText
              return (
                <motion.article className="budget-item" key={b.id} variants={budgetItemVariants}>
                  <span className="budget-icon">
                    <I size={18} />
                  </span>
                  <div
                    className="budget-content"
                    onClick={() => setModal({ mode: 'budget', draft: b })}
                    style={{ cursor: 'pointer' }}
                    title="Tap to edit budget"
                  >
                    <div>
                      <strong>{b.category}</strong>
                      <span className={state}>{f(Math.max(0, b.limit - spent))} remaining</span>
                    </div>
                    <p>
                      {f(spent)} <span>/ {f(b.limit)}</span>
                      <b className={state}>{Math.round(pct)}%</b>
                    </p>
                    <Progress value={pct} state={state} />
                  </div>
                  <div className="budget-actions">
                    <IconButton
                      label={`Edit ${b.category} budget`}
                      onClick={() => setModal({ mode: 'budget', draft: b })}
                    >
                      <Pencil size={16} />
                    </IconButton>
                    <IconButton
                      label={`Delete ${b.category} budget`}
                      onClick={() => remove(b.id, b.category)}
                    >
                      <Trash2 size={16} />
                    </IconButton>
                  </div>
                </motion.article>
              )
            })}
          </motion.div>
        ) : (
          <div className="inline-empty tall">
            <WalletCards size={24} />
            <p>Set limits for the places you spend most.</p>
            <button className="button compact" onClick={() => setModal({ mode: 'budget' })}>
              Add a category budget
            </button>
            {!data.transactions.length && (
              <button
                className="text-button"
                onClick={() =>
                  save({
                    ...data,
                    budgets: seedBudgets(['Food & Dining', 'Groceries', 'Transport', 'Shopping'])
                  })
                }
              >
                Use suggested categories
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  )
}

function AnimatedDonut({ pct, label, sublabel }: { pct: number; label: string; sublabel: string }) {
  // SVG-based donut — animatable via strokeDashoffset (GPU composited)
  const R = 44
  const circ = 2 * Math.PI * R
  const [displayed, setDisplayed] = useState(0)

  useEffect(() => {
    // small delay so it animates on mount
    const id = requestAnimationFrame(() => setDisplayed(Math.min(100, Math.max(0, pct))))
    return () => cancelAnimationFrame(id)
  }, [pct])

  return (
    <div className="donut-wrap">
      <div style={{ position: 'relative', width: 108, height: 108, flexShrink: 0 }}>
        <svg width="108" height="108" viewBox="0 0 108 108" style={{ transform: 'rotate(-90deg)' }}>
          {/* Track */}
          <circle cx="54" cy="54" r={R} fill="none" stroke="var(--surface-soft)" strokeWidth="13" />
          {/* Fill */}
          <motion.circle
            cx="54" cy="54" r={R}
            fill="none"
            stroke={pct >= 100 ? 'var(--negative)' : pct >= 80 ? 'var(--warning)' : 'var(--accent)'}
            strokeWidth="13"
            strokeLinecap="round"
            strokeDasharray={circ}
            initial={{ strokeDashoffset: circ }}
            animate={{ strokeDashoffset: circ - (displayed / 100) * circ }}
            transition={{ type: 'spring', stiffness: 120, damping: 24, mass: 1.2 }}
            style={{ willChange: 'stroke-dashoffset' }}
          />
        </svg>
        <div style={{
          position: 'absolute', inset: 0,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        }}>
          <motion.b
            key={Math.round(pct)}
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            style={{ fontSize: 19, lineHeight: 1 }}
          >
            {Math.round(pct)}%
          </motion.b>
          <span style={{ fontSize: 11, color: 'var(--muted)', marginTop: 2 }}>used</span>
        </div>
      </div>
      <div>
        <strong style={{ fontSize: 15 }}>{label}</strong>
        <p style={{ fontSize: 11, color: 'var(--muted)', margin: '2px 0 0' }}>{sublabel}</p>
      </div>
    </div>
  )
}

function StatsPage({ data, setPage }: { data: FinanceData; setPage?: (p: Page, dir?: number) => void }) {
  const f = (n: number) => formatMoney(n, data.settings.currency)
  const [selected, setSelected] = useState(monthKey())
  const [monthDir, setMonthDir] = useState(1)
  const reduced = useReducedMotion()

  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 5 + i); return monthKey(d)
  })
  const monthLabel = (key: string) => new Date(key + '-01T12:00:00').toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
  const monthShort = (key: string) => new Date(key + '-01T12:00:00').toLocaleDateString(undefined, { month: 'short' })

  const monthStats = (key: string) => {
    const txs = data.transactions.filter(t => t.date.slice(0, 7) === key)
    const income = txs.filter(t => t.type === 'income').reduce((n, t) => n + getEarnedIncomeAmount(t), 0)
    const expenses = txs.filter(t => t.type === 'expense').reduce((n, t) => n + getPersonalExpenseAmount(t), 0)
    const cashOut = txs.filter(t => t.type === 'expense').reduce((n, t) => n + getCashFlowAmount(t), 0)
    const hasData = txs.length > 0
    const net = income - expenses
    const savingsRate = income > 0 ? Math.max(0, Math.min(100, (net / income) * 100)) : 0
    return { income, expenses, cashOut, net, savingsRate, hasData }
  }

  const sel = monthStats(selected)
  const totalCategoryBudget = data.budgets.reduce((acc, b) => acc + (b.limit || 0), 0)
  const budgetForSelected = data.settings.monthlyBudget > 0 ? data.settings.monthlyBudget : totalCategoryBudget
  const budgetUsedPct = budgetForSelected > 0 ? Math.min(100, (sel.expenses / budgetForSelected) * 100) : 0
  const budgetRemaining = budgetForSelected > 0 ? Math.max(0, budgetForSelected - sel.expenses) : 0

  // Category bars: % of total personal expenses (not relative to highest bar)
  const cats = data.settings.categories || categories
  const spending = cats
    .map(c => ({ name: c, value: categorySpend(data.transactions, c, selected) }))
    .filter(x => x.value > 0)
    .sort((a, b) => b.value - a.value)
  const totalExpenses = sel.expenses > 0 ? sel.expenses : spending.reduce((n, x) => n + x.value, 0)

  const trendData = months.map(m => monthStats(m))
  const barMax = Math.max(...trendData.map(d => Math.max(d.income, d.expenses)), 1)

  const receivables: Array<{ person: string; totalOwed: number; items: Array<{ person: string; date: string; description: string; remainingAmount: number; repaidAmount: number; originalAmount: number }> }> = []
  const totalReceivable = 0

  const handleMonthSelect = (m: string) => {
    const oldIdx = months.indexOf(selected); const newIdx = months.indexOf(m)
    setMonthDir(newIdx >= oldIdx ? 1 : -1); setSelected(m)
  }

  const gridVar = (reduced ? undefined : { initial: {}, animate: { transition: { staggerChildren: 0.07, delayChildren: 0.04 } } }) as import('framer-motion').Variants | undefined
  const cardVar = (reduced ? undefined : { initial: { opacity: 0, y: 14, scale: 0.97 }, animate: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring' as const, stiffness: 380, damping: 32, mass: 0.85 } } }) as import('framer-motion').Variants | undefined
  const catRowVar = (reduced ? undefined : { initial: { opacity: 0, x: -8 }, animate: { opacity: 1, x: 0, transition: { type: 'spring' as const, stiffness: 360, damping: 30 } } }) as import('framer-motion').Variants | undefined
  const catGridVar = (reduced ? undefined : { initial: {}, animate: { transition: { staggerChildren: 0.045, delayChildren: 0.08 } } }) as import('framer-motion').Variants | undefined
  const mkChange = reduced ? reducedMotionVariants : monthChangeVariants

  return (
    <div className="stats-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Make it visible</p>
          <h1>Stats</h1>
          <p>Patterns that help you make calmer decisions.</p>
        </div>
        <div style={{ minWidth: 160 }}>
          <ThemedSelect ariaLabel="Select month" value={selected} onChange={v => handleMonthSelect(v)} options={months.map(m => ({ value: m, label: monthLabel(m), icon: <CalendarDays size={14} /> }))} compact />
        </div>
      </div>

      <AnimatePresence mode="wait" custom={monthDir} initial={false}>
        <motion.section key={`summary-${selected}`} custom={monthDir} variants={mkChange} initial="initial" animate="animate" exit="exit" className="stats-summary" style={{ willChange: 'transform, opacity' }}>
          <Metric label="Earned" value={f(sel.income)} detail={monthLabel(selected)} icon={<ArrowDownLeft size={18} />} tone="positive" />
          <Metric label="Spent" value={f(sel.expenses)} detail="Personal spending" icon={<ArrowUpRight size={18} />} tone="negative" />
          <Metric label="Saved" value={sel.net >= 0 ? `+${f(sel.net)}` : f(sel.net)} detail={`${Math.round(sel.savingsRate)}% savings rate`} icon={<WalletCards size={18} />} tone={sel.net >= 0 ? 'positive' : 'negative'} />
        </motion.section>
      </AnimatePresence>

      <motion.div className="chart-grid" variants={gridVar} initial="initial" animate="animate">

        {/* Cash flow */}
        <motion.section className="chart-card" variants={cardVar}>
          <div className="chart-head">
            <div>
              <p className="eyebrow">Cash flow</p>
              <AnimatePresence mode="wait" custom={monthDir} initial={false}><motion.h2 key={`cf-${selected}`} custom={monthDir} variants={mkChange} initial="initial" animate="animate" exit="exit">{monthLabel(selected)}</motion.h2></AnimatePresence>
            </div>
            <BarChart3 size={20} />
          </div>
          <AnimatePresence mode="wait" custom={monthDir} initial={false}>
            <motion.div key={`cfbars-${selected}`} custom={monthDir} variants={mkChange} initial="initial" animate="animate" exit="exit" className="compare-bars" style={{ willChange: 'transform, opacity' }}>
              <Bar label="Earned" value={sel.income} max={Math.max(sel.income, sel.expenses, 1)} tone="positive" />
              <Bar label="Spent" value={sel.expenses} max={Math.max(sel.income, sel.expenses, 1)} tone="negative" />
              {sel.cashOut > sel.expenses + 0.01 && <Bar label="Paid out" value={sel.cashOut} max={Math.max(sel.income, sel.cashOut, 1)} tone="neutral" />}
              <div className="compare-row" style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                <span style={{ fontWeight: 600 }}>Net</span>
                <div className="compare-track" style={{ background: 'transparent' }} />
                <b style={{ color: sel.net >= 0 ? 'var(--positive)' : 'var(--negative)', fontSize: 13 }}>{sel.net >= 0 ? '+' : ''}{f(sel.net)}</b>
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.section>

        {/* Budget donut */}
        <motion.section className="chart-card" variants={cardVar}>
          <div className="chart-head">
            <div>
              <p className="eyebrow">Budget used</p>
              <AnimatePresence mode="wait" custom={monthDir} initial={false}><motion.h2 key={`bu-${selected}`} custom={monthDir} variants={mkChange} initial="initial" animate="animate" exit="exit">{monthLabel(selected)}</motion.h2></AnimatePresence>
            </div>
            <PieChart size={20} />
          </div>
          {budgetForSelected > 0 ? (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={`donut-${selected}`} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.2 } }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
                <AnimatedDonut pct={budgetUsedPct} label={f(budgetRemaining)} sublabel={`left of ${f(budgetForSelected)}`} />
                {budgetUsedPct >= 100 && <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--negative)', marginTop: 8 }}>Over budget by {f(sel.expenses - budgetForSelected)}</p>}
              </motion.div>
            </AnimatePresence>
          ) : (
            <div className="chart-empty">
              <p style={{ margin: 0, fontSize: 13 }}>Set a monthly budget to track utilization here.</p>
              {setPage && <button type="button" className="text-button" onClick={() => setPage('budget', 1)} style={{ marginTop: 8 }}>Go to Budget <ChevronRight size={14} /></button>}
            </div>
          )}
        </motion.section>

        {/* 6-month grouped bars */}
        <motion.section className="chart-card wide" variants={cardVar}>
          <div className="chart-head">
            <div><p className="eyebrow">6-month overview</p><h2>Income vs spending</h2></div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 11, color: 'var(--muted)' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: 'var(--positive)' }} />Earned</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: 'var(--negative)' }} />Spent</span>
            </div>
          </div>
          <div className="monthly-bars" style={{ height: 170, marginTop: 12 }}>
            {months.map((m, mi) => {
              const ms = trendData[mi]
              const incH = ms.hasData ? (ms.income / barMax) * 100 : 0
              const expH = ms.hasData ? (ms.expenses / barMax) * 100 : 0
              const isSel = m === selected
              return (
                <motion.div key={m} animate={{ opacity: isSel ? 1 : 0.65 }} transition={{ duration: 0.18 }} whileTap={{ scale: 0.94, transition: { type: 'spring', stiffness: 500, damping: 30 } }} onClick={() => handleMonthSelect(m)} style={{ cursor: 'pointer' }} title={ms.hasData ? `${monthLabel(m)}: Earned ${f(ms.income)}, Spent ${f(ms.expenses)}` : `${monthLabel(m)}: No data`}>
                  <div className="bar-track" style={{ display: 'flex', gap: 2, alignItems: 'flex-end', padding: '0 2px', ...(isSel ? { outline: '2px solid var(--accent)', outlineOffset: 2, borderRadius: 7 } : {}) }}>
                    {ms.hasData ? (
                      <>
                        <motion.span initial={{ height: 0 }} animate={{ height: `${incH}%` }} transition={{ type: 'spring', stiffness: 160, damping: 26, mass: 1.1 }} style={{ flex: 1, background: 'var(--positive)', borderRadius: '4px 4px 0 0', willChange: 'height', minHeight: 2 }} />
                        <motion.span initial={{ height: 0 }} animate={{ height: `${expH}%` }} transition={{ type: 'spring', stiffness: 160, damping: 26, mass: 1.1, delay: 0.05 }} style={{ flex: 1, background: 'var(--negative)', borderRadius: '4px 4px 0 0', willChange: 'height', minHeight: 2 }} />
                      </>
                    ) : <span style={{ flex: 1, height: '6%', opacity: 0.3 }} />}
                  </div>
                  <small style={isSel ? { color: 'var(--accent)', fontWeight: 700 } : {}}>{monthShort(m)}</small>
                </motion.div>
              )
            })}
          </div>
          <AnimatePresence mode="wait" custom={monthDir} initial={false}>
            <motion.div key={`trend-sel-${selected}`} custom={monthDir} variants={mkChange} initial="initial" animate="animate" exit="exit" style={{ display: 'flex', gap: 16, marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
              <div style={{ flex: 1 }}><p style={{ margin: 0, fontSize: 11, color: 'var(--muted)' }}>Earned</p><strong style={{ color: 'var(--positive)' }}>{f(sel.income)}</strong></div>
              <div style={{ flex: 1 }}><p style={{ margin: 0, fontSize: 11, color: 'var(--muted)' }}>Spent</p><strong style={{ color: 'var(--negative)' }}>{f(sel.expenses)}</strong></div>
              <div style={{ flex: 1 }}><p style={{ margin: 0, fontSize: 11, color: 'var(--muted)' }}>Savings rate</p><strong style={{ color: sel.savingsRate > 0 ? 'var(--positive)' : 'var(--muted)' }}>{Math.round(sel.savingsRate)}%</strong></div>
            </motion.div>
          </AnimatePresence>
        </motion.section>

        {/* Category spending — % of total expenses */}
        <motion.section className="chart-card wide" variants={cardVar}>
          <div className="chart-head">
            <div><p className="eyebrow">Where it went</p><h2>Spending by category</h2></div>
            <AnimatePresence mode="wait" custom={monthDir} initial={false}>
              <motion.span key={`cat-total-${selected}`} custom={monthDir} variants={mkChange} initial="initial" animate="animate" exit="exit" className="muted" style={{ fontSize: 12, flexShrink: 0 }}>
                {spending.length > 0 ? f(totalExpenses) : '—'}
              </motion.span>
            </AnimatePresence>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            {spending.length > 0 ? (
              <motion.div key={`cat-${selected}`} variants={catGridVar} initial="initial" animate="animate" exit={{ opacity: 0, transition: { duration: 0.1 } }} className="category-chart">
                {spending.map((x, i) => {
                  const pctOfTotal = totalExpenses > 0 ? (x.value / totalExpenses) * 100 : 0
                  return (
                    <motion.div key={x.name} variants={catRowVar}>
                      <div>
                        <span><i style={{ background: `var(--chart-${i % 5})` }} />{x.name}</span>
                        <b>{f(x.value)}<span style={{ fontWeight: 400, color: 'var(--muted)', marginLeft: 6, fontSize: 11 }}>{pctOfTotal.toFixed(1)}%</span></b>
                      </div>
                      <div className="progress" style={{ height: 6, marginTop: 3 }}>
                        <motion.span className="progress-fill normal" style={{ background: `var(--chart-${i % 5})`, willChange: 'width' }} initial={{ width: 0 }} animate={{ width: `${pctOfTotal}%` }} transition={{ type: 'spring', stiffness: 160, damping: 26, mass: 1.1, delay: i * 0.04 }} />
                      </div>
                    </motion.div>
                  )
                })}
              </motion.div>
            ) : (
              <motion.div key="cat-empty" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { duration: 0.2 } }} exit={{ opacity: 0, transition: { duration: 0.1 } }} className="chart-empty">
                {sel.hasData ? 'No expense categories recorded this month.' : 'No transactions in this month.'}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.section>

        {/* Outstanding receivables */}
        {totalReceivable > 0 && (
          <motion.section className="chart-card wide" variants={cardVar}>
            <div className="chart-head">
              <div><p className="eyebrow">Money owed to you</p><h2>Outstanding balance</h2></div>
              <b style={{ color: 'var(--positive)', fontFamily: 'var(--font)', fontSize: 18 }}>{f(totalReceivable)}</b>
            </div>
            <div style={{ marginTop: 16, display: 'grid', gap: 10 }}>
              {receivables.map((r, i) => (
                <motion.div key={r.person} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0, transition: { type: 'spring', stiffness: 360, damping: 30, delay: i * 0.04 } }} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', background: 'var(--surface-soft)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--surface-strong)', display: 'grid', placeItems: 'center', fontSize: 13, fontWeight: 700, color: 'var(--accent)' }}>{r.person.charAt(0).toUpperCase()}</div>
                    <div><strong style={{ fontSize: 14 }}>{r.person}</strong><p style={{ margin: 0, fontSize: 11, color: 'var(--muted)' }}>{r.items.length} item{r.items.length !== 1 ? 's' : ''}</p></div>
                  </div>
                  <div style={{ textAlign: 'right' }}><strong style={{ color: 'var(--positive)', fontSize: 15 }}>{f(r.totalOwed)}</strong><p style={{ margin: 0, fontSize: 11, color: 'var(--muted)' }}>pending</p></div>
                </motion.div>
              ))}
            </div>
          </motion.section>
        )}

      </motion.div>
    </div>
  )
}

function Bar({ label, value, max, tone }: { label: string; value: number; max: number; tone: string }) { return <div className="compare-row"><span>{label}</span><div className="compare-track"><motion.i className={tone} initial={{ width: 0 }} animate={{ width: `${value / max * 100}%` }} transition={{ type: 'spring', stiffness: 160, damping: 26, mass: 1.1 }} style={{ willChange: 'width' }} /></div><b>{value ? formatMoney(value) : '—'}</b></div> }

function ConfigPage({
  data,
  setSettings,
  save,
  toast,
  setModal,
  setIsLocked,
  currentUser,
  syncState,
  lastSyncedAt,
  onManualSync,
  onLogout,
  onShowAuth,
  askConfirm,
  appVersion,
  onCheckUpdate
}: {
  data: FinanceData
  setSettings: (p: Partial<Settings>) => void
  save: (d: FinanceData) => void
  toast: (s: string) => void
  setModal: (m: ModalState) => void
  setIsLocked: (b: boolean) => void
  currentUser: AuthUser | null
  syncState: SyncState
  lastSyncedAt?: Date | null
  onManualSync: () => void
  onLogout: () => void
  onShowAuth: () => void
  askConfirm: (opts: Omit<ConfirmDialogState, 'onCancel'> & { onCancel?: () => void }) => void
  appVersion?: string
  onCheckUpdate?: () => void
}) {
  const input = useRef<HTMLInputElement>(null);
  const [listenerEnabled, setListenerEnabled] = useState<boolean>(true);

  useEffect(() => {
    if (isNativePlatform()) {
      notificationService.isListenerEnabled().then(setListenerEnabled);
    }
  }, []);

  const activeExpenseCategories = data.settings.categories || defaultExpenseCategories;
  const activeIncomeCategories = data.settings.incomeCategories || defaultIncomeCategories;
  const activeAccounts = data.settings.accounts || defaultAccounts;

  const exportData = () => { const blob = new Blob([storage.export(data)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `thogai-backup-${today()}.json`; a.click(); URL.revokeObjectURL(a.href); toast('Your data was exported') };
  const importData = (file?: File) => { if (!file) return; const reader = new FileReader(); reader.onload = () => { try { save(storage.import(String(reader.result))); toast('Backup imported successfully') } catch (e) { toast(e instanceof Error ? e.message : 'Import failed') } }; reader.readAsText(file) };
  const clear = () => {
    const isSignedIn = Boolean(currentUser)
    askConfirm({
      title: 'Clear all data?',
      message: isSignedIn
        ? 'This will permanently delete all your transactions, budgets, and settings from this device AND your cloud account. This cannot be undone.'
        : 'This will permanently remove all transactions, budgets, and settings from this device. This action cannot be undone.',
      confirmText: 'Clear data',
      cancelText: 'Cancel',
      danger: true,
      icon: 'trash',
      onConfirm: async () => {
        // 1. Wipe cloud first (while we still have the user reference)
        if (currentUser) {
          try {
            await cloudSync.deleteAllUserData(currentUser)
          } catch {
            // Non-fatal: wipe local regardless
          }
          await idbStorage.clearUserData(currentUser.id)
        }
        // 2. Wipe local storage and IDB guest slot
        storage.clear()
        idbStorage.clearUserData(null)
        // 3. Reset in-memory state
        save({ transactions: [], budgets: [], settings: defaultSettings })
        toast('All data cleared')
      }
    })
  }
  const setDefaultAcc = (acc: string) => { setSettings({ defaultAccount: acc }); toast(`Default account set to ${acc}`) };

  return (
    <div className="config-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">MAKE IT YOURS</p>
          <h1>Settings</h1>
          <p>Preferences, accounts, categories, privacy and AI controls.</p>
        </div>
      </div>

      <ConfigSection title="Account & Cloud Sync">
        {currentUser ? (
          <div className="account-card">
            <div className="account-card-header">
              <div className="account-avatar">
                {currentUser.name ? currentUser.name.charAt(0).toUpperCase() : <User size={20} />}
              </div>
              <div className="account-details">
                <strong>{currentUser.name || 'THOGAI User'}</strong>
                <span>{currentUser.email}</span>
              </div>
              <SyncPill state={syncState} onClick={onManualSync} lastSynced={lastSyncedAt} />
            </div>

            <div className="account-sync-details">
              <span>Sync status</span>
              <strong>
                {syncState === 'syncing'
                  ? 'Syncing...'
                  : syncState === 'synced'
                    ? 'Synced'
                    : syncState === 'offline'
                      ? 'Offline'
                      : syncState === 'error'
                        ? 'Sync issue'
                        : 'Synced'}
              </strong>
              {lastSyncedAt && (
                <span style={{ marginLeft: 'auto', fontSize: 11.5, color: 'var(--muted)', fontWeight: 500 }}>
                  Last synced: {lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              )}
            </div>

            <div className="account-card-actions">
              <motion.button
                whileTap={buttonTap}
                type="button"
                className="button compact ghost"
                onClick={onManualSync}
                disabled={syncState === 'syncing'}
              >
                <RefreshCw size={14} className={syncState === 'syncing' ? 'spin' : ''} />
                <span>Sync Now</span>
              </motion.button>
              <motion.button
                whileTap={buttonTap}
                type="button"
                className="button compact danger"
                onClick={onLogout}
              >
                <span>Log Out</span>
              </motion.button>
            </div>
          </div>
        ) : (
          <div className="account-card local">
            <div className="account-card-header">
              <div className="account-avatar local">
                <HardDrive size={20} />
              </div>
              <div className="account-details">
                <strong>Personal Account</strong>
                <span>
                  {isSupabaseConfigured()
                    ? 'Signed out · Data is stored safely on this device'
                    : 'Local Mode · Financial records are saved on this device'}
                </span>
              </div>
            </div>
            {isSupabaseConfigured() && (
              <div className="account-card-actions">
                <motion.button
                  whileTap={buttonTap}
                  type="button"
                  className="button compact primary"
                  onClick={onShowAuth}
                >
                  <User size={14} />
                  <span>Log In / Sign Up</span>
                </motion.button>
              </div>
            )}
          </div>
        )}
      </ConfigSection>

      <ConfigSection title="Profile">
        <SettingRow icon={<CircleDollarSign size={18} />} title="Your name" detail="Personalize your greeting">
          <input
            className="setting-input"
            value={data.settings.name}
            onChange={e => setSettings({ name: e.target.value })}
            onBlur={e => {
              const name = e.target.value.trim()
              if (currentUser && name) {
                authService.updateProfile(name).catch(() => { })
              }
            }}
            placeholder="Add name"
          />
        </SettingRow>
        <SettingRow icon={<WalletCards size={18} />} title="Currency" detail="Used throughout THOGAI">
          <div style={{ minWidth: 160, maxWidth: 190 }}>
            <ThemedSelect compact value={data.settings.currency} onChange={v => setSettings({ currency: v })} options={currencies.map(c => ({ value: c.code, label: `${c.symbol} — ${c.name}` }))} />
          </div>
        </SettingRow>
        <button className="data-action" onClick={() => setModal({ mode: 'onboarding' })}>
          <Sparkles size={18} />
          <span>
            <strong>Run setup walkthrough</strong>
            <small>Review currency, accounts, and feature introduction</small>
          </span>
          <ChevronRight size={17} />
        </button>
      </ConfigSection>

      <ConfigSection title="Finance Defaults">
        <SettingRow icon={<Landmark size={18} />} title="Starting balance" detail="Your balance before tracked activity">
          <input className="setting-input amount" type="number" inputMode="decimal" value={data.settings.startingBalance || ''} onChange={e => setSettings({ startingBalance: safe(Number(e.target.value)) })} placeholder="0" />
        </SettingRow>
        <SettingRow icon={<ReceiptText size={18} />} title="Default category" detail="Preselected for new expenses">
          <div style={{ minWidth: 140, maxWidth: 175 }}>
            <ThemedSelect compact value={data.settings.defaultCategory} onChange={v => setSettings({ defaultCategory: v })} options={activeExpenseCategories.map(c => { const I = categoryIcons[c] || ReceiptText; return { value: c, label: c, icon: <I size={14} /> } })} />
          </div>
        </SettingRow>
        <SettingRow icon={<WalletCards size={18} />} title="Default account" detail="Preselected spend type">
          <div style={{ minWidth: 140, maxWidth: 175 }}>
            <ThemedSelect compact value={data.settings.defaultAccount || 'Cash'} onChange={v => setDefaultAcc(v)} options={activeAccounts.map(a => { const I = accountIcons[a] || WalletCards; return { value: a, label: a, icon: <I size={14} /> } })} />
          </div>
        </SettingRow>
      </ConfigSection>

      <ConfigSection title="Categories & Accounts">
        <button type="button" className="data-action" onClick={() => setModal({ mode: 'categories' })}>
          <ReceiptText size={18} />
          <span>
            <strong>Edit categories</strong>
            <small>{activeExpenseCategories.length} expense · {activeIncomeCategories.length} income</small>
          </span>
          <ChevronRight size={17} />
        </button>
        <button type="button" className="data-action" onClick={() => setModal({ mode: 'accounts' })}>
          <WalletCards size={18} />
          <span>
            <strong>Accounts & payment methods</strong>
            <small>{activeAccounts.length} accounts · Default: {data.settings.defaultAccount || 'Cash'}</small>
          </span>
          <ChevronRight size={17} />
        </button>
      </ConfigSection>

      <ConfigSection title="Preferences">
        <div className="mb-4">
          <label className="text-xs font-semibold text-muted uppercase tracking-wider block mb-2">Theme & appearance</label>
          <div className="theme-scroller">
            {themes.map(t => (
              <button key={t.id} className={`theme-card ${t.id} ${data.settings.theme === t.id ? 'selected' : ''}`} onClick={() => setSettings({ theme: t.id })}>
                <img src={getThemeLogo(t.id)} alt={t.name} className="theme-card-thumb" />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <strong>{t.name}</strong>
                  <small>{t.copy}</small>
                </div>
                {data.settings.theme === t.id && <b><Check size={13} /></b>}
              </button>
            ))}
          </div>
          {/* Default theme row */}
          <div className="default-theme-row">
            <span className="default-theme-label">
              <strong>Keep this theme on every login</strong>
              <small>{data.settings.defaultTheme ? `Pinned: ${themes.find(t => t.id === data.settings.defaultTheme)?.name ?? data.settings.defaultTheme}` : 'Theme may change when syncing from cloud'}</small>
            </span>
            <button
              className={`button compact ${data.settings.defaultTheme ? 'primary' : 'secondary'}`}
              onClick={() => {
                const pinned = data.settings.defaultTheme
                const newPin = pinned ? null : data.settings.theme
                setDefaultTheme(newPin)
                setSettings({ defaultTheme: newPin })
                toast(newPin ? `${themes.find(t => t.id === newPin)?.name} set as default theme` : 'Default theme cleared')
              }}
            >
              {data.settings.defaultTheme ? <><Check size={13} /> Pinned</> : 'Pin as default'}
            </button>
          </div>
        </div>

        <div className="mb-4 pt-3 border-t border-border-subtle">
          <label className="text-xs font-semibold text-muted uppercase tracking-wider block mb-2">Security</label>
          <ToggleRow title="App lock" detail={data.settings.appLockPin ? "Require 4-digit PIN on app open" : "Set up 4-digit PIN lock"} on={data.settings.appLock} set={(v) => { if (v) { if (data.settings.appLockPin) { setSettings({ appLock: true }); toast('App Lock enabled') } else { setModal({ mode: 'pin_setup', nextAction: 'appLock' }) } } else { setSettings({ appLock: false }); toast('App Lock disabled') } }} />
          <ToggleRow
            title="Biometric lock"
            detail="Unlock with Fingerprint, Face ID or Biometrics"
            on={data.settings.biometricLock}
            set={async (v) => {
              if (v) {
                const available = await security.isBiometricAvailable();
                if (!available) {
                  toast('Biometric authentication is not supported or not enrolled on this device');
                  return;
                }
                if (!data.settings.appLockPin) {
                  toast('Please set an App PIN first as backup');
                  setModal({ mode: 'pin_setup', nextAction: 'biometricLock' });
                  return;
                }
                const reg = await security.registerBiometric();
                if (reg) {
                  setSettings({ biometricLock: true });
                  toast('Biometric lock enabled');
                } else {
                  toast('Biometric authentication was cancelled');
                }
              } else {
                setSettings({ biometricLock: false });
                toast('Biometric lock disabled');
              }
            }}
          />
          {data.settings.appLockPin && <SettingRow icon={<KeyRound size={18} />} title="Change PIN" detail="Update your 4-digit security code"><button className="button compact ghost" onClick={() => setModal({ mode: 'pin_setup', nextAction: 'changePin' })}>Change PIN</button></SettingRow>}
          {(data.settings.appLock || data.settings.biometricLock) && <button className="data-action" onClick={() => { sessionStorage.removeItem('thogai_unlocked'); setIsLocked(true) }}><LockKeyhole size={18} /><span><strong>Lock App Now</strong><small>Return to secure lock screen immediately</small></span><ChevronRight size={17} /></button>}
        </div>

        <div className="mb-4 pt-3 border-t border-border-subtle">
          <label className="text-xs font-semibold text-muted uppercase tracking-wider block mb-2">AI Advisor</label>
          <button className="data-action" onClick={() => setModal({ mode: 'ai' })}><Bot size={18} /><span><strong>Open AI Advisor</strong><small>Ask questions about your spending, budget & savings</small></span><ChevronRight size={17} /></button>
        </div>

        <div className="mb-4 pt-3 border-t border-border-subtle">
          <label className="text-xs font-semibold text-muted uppercase tracking-wider block mb-2">Notifications</label>
          <ToggleRow
            title="Daily expense reminder"
            detail="Evening prompt to record today's spending"
            on={data.settings.notifications.dailyReminder ?? true}
            set={v => setSettings({ notifications: { ...data.settings.notifications, dailyReminder: v } })}
          />
          {(data.settings.notifications.dailyReminder ?? true) && (
            <div className="daily-time-row">
              <div>
                <strong style={{ fontSize: 13, display: 'block' }}>Reminder time</strong>
                <small style={{ fontSize: 11, color: 'var(--muted)' }}>When to trigger your daily review</small>
              </div>
              <input
                type="time"
                className="daily-time-input"
                value={data.settings.notifications.dailyReminderTime || '20:30'}
                onChange={e => setSettings({ notifications: { ...data.settings.notifications, dailyReminderTime: e.target.value } })}
              />
            </div>
          )}
          {isNativePlatform() && (
            <div style={{ marginTop: 8 }}>
              <ToggleRow
                title="Auto-detect UPI & Card Payments"
                detail="Intercept payment debits from GPay, PhonePe, Paytm & SMS"
                on={data.settings.notifications.paymentDetection ?? true}
                set={v => setSettings({ notifications: { ...data.settings.notifications, paymentDetection: v } })}
              />
              <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <button
                  type="button"
                  className={listenerEnabled ? "text-button" : "button primary compact"}
                  onClick={async () => {
                    await notificationService.requestListenerAccess()
                    setTimeout(() => notificationService.isListenerEnabled().then(setListenerEnabled), 1500)
                  }}
                  style={listenerEnabled ? { fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 } : { fontSize: 12, minHeight: 32, padding: '0 12px', width: 'fit-content' }}
                >
                  {listenerEnabled ? (
                    <>
                      <CheckCircle2 size={13} style={{ color: 'var(--success, #10b981)' }} />
                      <span style={{ color: 'var(--muted)' }}>Android Notification Access: <strong>Enabled</strong></span>
                    </>
                  ) : (
                    <>
                      <AlertCircle size={14} /> Enable Android Notification Access
                    </>
                  )}
                </button>
                {!listenerEnabled && (
                  <p style={{ margin: '4px 0 0', fontSize: 11, color: 'var(--muted)', lineHeight: 1.4 }}>
                    Note for Android 13+: If the toggle is greyed out in settings, go to Phone Settings → Apps → THOGAI → tap the 3 dots in the top right → tap "Allow restricted settings".
                  </p>
                )}
              </div>
            </div>
          )}
          <ToggleRow title="Budget alerts" detail="When you approach or exceed a limit" on={data.settings.notifications.budget} set={v => setSettings({ notifications: { ...data.settings.notifications, budget: v } })} />
          <ToggleRow title="Due reminders" detail="Keep outstanding payments visible" on={data.settings.notifications.dues} set={v => setSettings({ notifications: { ...data.settings.notifications, dues: v } })} />
          <ToggleRow title="Monthly summaries" detail="A fresh financial recap" on={data.settings.notifications.summary} set={v => setSettings({ notifications: { ...data.settings.notifications, summary: v } })} />
        </div>

        <div className="mb-4 pt-3 border-t border-border-subtle">
          <label className="text-xs font-semibold text-muted uppercase tracking-wider block mb-2">Reconciliation</label>
          <button className="data-action" onClick={() => setModal({ mode: 'reconcile' })}>
            <Scale size={18} />
            <span>
              <strong>Reconcile bank statements</strong>
              <small>Match PDF, CSV or Excel statements against THOGAI</small>
            </span>
            <ChevronRight size={17} />
          </button>
          <button className="data-action" onClick={() => setModal({ mode: 'reconciliation_history' })}>
            <History size={18} />
            <span>
              <strong>Reconciliation history</strong>
              <small>Review past reconciled statement snapshots</small>
            </span>
            <ChevronRight size={17} />
          </button>
        </div>

        <div className="pt-3 border-t border-border-subtle">
          <label className="text-xs font-semibold text-muted uppercase tracking-wider block mb-2">Data & Backup</label>
          <button className="data-action" onClick={exportData}><Download size={18} /><span><strong>Export data</strong><small>Save a complete THOGAI backup</small></span><ChevronRight size={17} /></button>
          <button className="data-action" onClick={() => input.current?.click()}><FileUp size={18} /><span><strong>Import data</strong><small>Restore from a THOGAI backup</small></span><ChevronRight size={17} /></button>
          <input ref={input} hidden type="file" accept="application/json" onChange={e => importData(e.target.files?.[0])} />
          <button className="data-action delete" onClick={clear}><Trash2 size={18} /><span><strong>Clear local data</strong><small>Remove all transactions and settings</small></span><ChevronRight size={17} /></button>
        </div>
      </ConfigSection>

      <ConfigSection title="About">
        <div className="about-card">
          <Brand theme={data.settings.theme} />
          <div className="about-meta">
            <span className="about-version">Version {appVersion || '1.1.0'}</span>
            <span className="about-sep">·</span>
            <span>Your financial data stays private & secure.</span>
          </div>
          <div className="about-links">
            <button type="button" className="about-link-btn" onClick={() => setModal({ mode: 'privacy' })}>
              Privacy Policy
            </button>
            <span className="about-sep">•</span>
            <button type="button" className="about-link-btn" onClick={() => setModal({ mode: 'terms' })}>
              Terms of Service
            </button>
          </div>
          {isNativePlatform() ? (
            <div style={{ marginTop: 14, width: '100%' }}>
              <button
                type="button"
                className="button secondary"
                onClick={onCheckUpdate}
                style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
              >
                <RefreshCw size={15} /> Check for updates
              </button>
            </div>
          ) : (
            <div style={{ marginTop: 14, width: '100%' }}>
              <a
                href="/THOGAI.apk"
                download="THOGAI.apk"
                className="button primary"
                style={{ width: '100%', textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                title="Download THOGAI Android APK"
              >
                <Download size={16} /> Download Android App (.apk)
              </a>
            </div>
          )}
        </div>
      </ConfigSection>
    </div>
  );
}
function ConfigSection({ title, children }: { title: string; children: React.ReactNode }) { return <section className="config-section"><p className="eyebrow">{title}</p><div className="settings-group">{children}</div></section> }
function SettingRow({ icon, title, detail, children }: { icon: React.ReactNode; title: string; detail: string; children: React.ReactNode }) { return <div className="setting-row"><span className="setting-icon">{icon}</span><div><strong>{title}</strong><small>{detail}</small></div>{children}</div> }
function ToggleRow({ title, detail, on, set }: { title: string; detail: string; on: boolean; set: (v: boolean) => void }) { return <div className="toggle-row"><div><strong>{title}</strong><small>{detail}</small></div><button className={`toggle ${on ? 'on' : ''}`} onClick={() => set(!on)} aria-label={`Toggle ${title}`} aria-pressed={on}><i /></button></div> }

function TransactionModal({
  initial,
  type = 'expense',
  category,
  currency,
  categories: expenseCats,
  incomeCategories: incomeCats = defaultIncomeCategories,
  accounts,
  defaultAccount,
  allTransactions = [],
  repaymentFor,
  close,
  submit
}: {
  initial?: Transaction
  type?: TransactionType
  category?: string
  currency: string
  categories: string[]
  incomeCategories?: string[]
  accounts: string[]
  defaultAccount: string
  allTransactions?: Transaction[]
  repaymentFor?: {
    person: string
    amount?: number
    splitId?: string
    originatingTxId?: string
  }
  close: () => void
  submit: (t: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>, id?: string) => void
}) {
  const initialType = initial?.type ?? (repaymentFor ? 'income' : type)
  const availableCats = initialType === 'income' ? incomeCats : expenseCats
  const initialCategory =
    initial?.category ??
    (repaymentFor
      ? 'Friend Repayment'
      : category ?? (availableCats[0] || 'Other'))

  const [form, setForm] = useState({
    type: initialType,
    amount: initial?.amount ? String(initial.amount) : repaymentFor?.amount ? String(repaymentFor.amount) : '',
    category: initialCategory,
    account: initial?.account ?? defaultAccount ?? (accounts[0] || 'Cash'),
    description: initial?.description ?? (repaymentFor?.person ? `Repayment from ${repaymentFor.person}` : ''),
    date: initial?.date ?? today(),
    notes: initial?.notes ?? '',
    recurring: initial?.recurring ?? false
  })

  // v4 split model
  const [paidFor, setPaidFor] = useState<'myself' | 'others'>(() =>
    (initial as any)?.paidFor === 'others' ? 'others' : 'myself'
  )
  const [splits, setSplits] = useState<Array<{ id: string; person: string; amount: number; convertedToMyExpense?: number }>>(() => {
    const existing = (initial as any)?.splits
    if (Array.isArray(existing) && existing.length > 0) return existing.map((s: any) => ({ ...s }))
    return [{ id: newId(), person: '', amount: 0 }]
  })

  // Repayment state — for income repayment prefill only
  const [repPerson, setRepPerson] = useState<string>(
    repaymentFor?.person ?? ''
  )

  const [error, setError] = useState('')

  // AI Assist State
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiScanning, setAiScanning] = useState(false)
  const [aiNotice, setAiNotice] = useState('')
  const [isListening, setIsListening] = useState(false)
  const receiptInputRef = useRef<HTMLInputElement>(null)
  const speechRecognitionRef = useRef<any>(null)

  const hasSpeechSupport = typeof window !== 'undefined' && Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)

  const applyParsedData = (data: ParsedTransactionAi, sourceLabel: string) => {
    setForm(prev => {
      const nextType = data.type || prev.type
      const available = nextType === 'income' ? incomeCats : expenseCats
      let matchedCat = prev.category
      if (data.category) {
        matchedCat = available.find(c => c.toLowerCase() === data.category!.toLowerCase()) ||
          available.find(c => c.toLowerCase().includes(data.category!.toLowerCase())) ||
          data.category
      }
      let matchedAcc = prev.account
      if (data.account) {
        matchedAcc = accounts.find(a => a.toLowerCase() === data.account!.toLowerCase()) ||
          accounts.find(a => a.toLowerCase().includes(data.account!.toLowerCase())) ||
          data.account
      }
      return {
        ...prev,
        type: nextType,
        amount: data.amount ? String(data.amount) : prev.amount,
        description: data.description || prev.description,
        category: matchedCat,
        account: matchedAcc,
        date: data.date || prev.date,
        notes: data.notes ? (prev.notes ? `${prev.notes}\n${data.notes}` : data.notes) : prev.notes
      }
    })
    setAiNotice(`✨ Auto-filled from ${sourceLabel}!`)
    setTimeout(() => setAiNotice(''), 4500)
  }

  const handleAiNaturalLanguageFill = async () => {
    if (!aiPrompt.trim() || aiScanning) return
    setAiScanning(true)
    setAiNotice('AI analyzing statement...')
    try {
      const parsed = await parseNaturalLanguageExpense(aiPrompt, currentCats, accounts)
      applyParsedData(parsed, 'statement')
      setAiPrompt('')
    } catch {
      setAiNotice('Could not parse statement. Please enter manually.')
      setTimeout(() => setAiNotice(''), 4000)
    } finally {
      setAiScanning(false)
    }
  }

  const toggleSpeechRecognition = () => {
    if (!hasSpeechSupport) return
    if (isListening) {
      speechRecognitionRef.current?.stop?.()
      setIsListening(false)
      return
    }
    try {
      const SpeechClass = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      const rec = new SpeechClass()
      rec.continuous = false
      rec.interimResults = false
      rec.lang = 'en-IN'
      rec.onstart = () => setIsListening(true)
      rec.onresult = (evt: any) => {
        const transcript = evt?.results?.[0]?.[0]?.transcript
        if (transcript) {
          setAiPrompt(transcript)
          setIsListening(false)
          setAiScanning(true)
          setAiNotice('AI analyzing voice...')
          parseNaturalLanguageExpense(transcript, currentCats, accounts)
            .then(parsed => applyParsedData(parsed, 'voice'))
            .catch(() => setAiNotice('Could not parse voice statement.'))
            .finally(() => setAiScanning(false))
        }
      }
      rec.onerror = () => setIsListening(false)
      rec.onend = () => setIsListening(false)
      speechRecognitionRef.current = rec
      rec.start()
    } catch {
      setIsListening(false)
    }
  }

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setAiScanning(true)
    setAiNotice('Analyzing receipt with Gemini Vision...')
    try {
      const reader = new FileReader()
      reader.onload = async (ev) => {
        const rawDataUrl = ev.target?.result as string
        if (!rawDataUrl) {
          setAiScanning(false)
          setAiNotice('Failed to read image.')
          return
        }

        const img = new Image()
        img.src = rawDataUrl
        img.onload = async () => {
          try {
            const canvas = document.createElement('canvas')
            const maxDim = 1200
            let { width, height } = img
            if (width > maxDim || height > maxDim) {
              if (width > height) {
                height = Math.round((height * maxDim) / width)
                width = maxDim
              } else {
                width = Math.round((width * maxDim) / height)
                height = maxDim
              }
            }
            canvas.width = width
            canvas.height = height
            const ctx2d = canvas.getContext('2d')
            ctx2d?.drawImage(img, 0, 0, width, height)
            const compressed = canvas.toDataURL('image/jpeg', 0.85)

            const parsed = await parseReceiptImage(compressed, 'image/jpeg', currentCats, accounts)
            applyParsedData(parsed, 'receipt')
          } catch (err: any) {
            setAiNotice(err?.message || 'Could not parse receipt. Please enter manually.')
            setTimeout(() => setAiNotice(''), 4500)
          } finally {
            setAiScanning(false)
            if (receiptInputRef.current) receiptInputRef.current.value = ''
          }
        }
        img.onerror = () => {
          setAiScanning(false)
          setAiNotice('Unable to load image file.')
        }
      }
      reader.readAsDataURL(file)
    } catch {
      setAiScanning(false)
      setAiNotice('Error reading file.')
    }
  }

  // knownPeople from existing split transactions + notes
  const knownPeople = useMemo(() => {
    const names = new Set<string>()
    allTransactions.forEach((t) => {
      const spl = (t as any).splits as Array<{ person: string }> | undefined
      if (Array.isArray(spl)) spl.forEach(s => s.person && names.add(s.person.trim()))
      if (t.notes) {
        t.notes.split(/[\s,]+/).filter(w => w.length > 1 && /^[A-Z]/.test(w)).forEach(w => names.add(w))
      }
    })
    return Array.from(names).sort()
  }, [allTransactions])

  const totalAmt = Number(form.amount) || 0
  const currencySymbol = currencies.find((c) => c.code === currency)?.symbol ?? '₹'
  const sumFriends = splits.reduce((acc, s) => acc + (Number(s.amount) || 0), 0)
  const derivedMyShare = Math.max(0, totalAmt - sumFriends)
  const isSplitOverAllocated = sumFriends > totalAmt + 0.01

  const handleTypeChange = (t: TransactionType) => {
    const nextCats = t === 'income' ? incomeCats : expenseCats
    setForm((p) => ({
      ...p,
      type: t,
      category: nextCats.includes(p.category) ? p.category : (nextCats[0] || 'Other')
    }))
    if (t !== 'expense') {
      setPaidFor('myself')
      setSplits([{ id: newId(), person: '', amount: 0 }])
    }
  }

  const change = (key: string, value: string | boolean) => setForm((p) => ({ ...p, [key]: value }))






  const save = () => {
    const amount = Number(form.amount)
    if (!Number.isFinite(amount) || amount <= 0) return setError('Enter an amount greater than zero.')
    if (!form.category) return setError('Choose a category.')

    // Validate splits if paying for others
    if (form.type === 'expense' && paidFor === 'others') {
      const validSplits = splits.filter(s => s.person.trim())
      if (validSplits.length === 0) return setError('Add at least one friend name.')
      if (isSplitOverAllocated) return setError(`Friends' total (${currencySymbol}${sumFriends.toFixed(2)}) exceeds the transaction amount.`)
    }

    if (form.type === 'income' && form.category === 'Friend Repayment') {
      if (!repPerson.trim()) return setError('Please specify who made the repayment.')
      submit({
        ...form, amount,
        repaymentFor: {
          person: repPerson.trim(),
          splitId: repaymentFor?.splitId,
          originatingTxId: repaymentFor?.originatingTxId
        }
      } as any, initial?.id)
      return
    }

    if (form.type === 'expense' && paidFor === 'others') {
      const cleanSplits = splits
        .filter(s => s.person.trim())
        .map(s => ({ id: s.id, person: s.person.trim(), amount: Number(s.amount) || 0, convertedToMyExpense: s.convertedToMyExpense }))
      submit({
        ...form, amount,
        paidFor: 'others',
        myShare: derivedMyShare,
        splits: cleanSplits
      } as any, initial?.id)
    } else {
      submit({ ...form, amount } as any, initial?.id)
    }
  }

  const currentCats = form.type === 'income' ? incomeCats : expenseCats

  return (
    <Modal close={close} title={initial ? 'Edit transaction' : 'Add transaction'}>
      <div className="type-tabs">
        {(['income', 'expense', 'due'] as TransactionType[]).map((t) => (
          <motion.button
            key={t}
            className={form.type === t ? 'active' : ''}
            onClick={() => handleTypeChange(t)}
            whileTap={{ scale: 0.95, transition: { type: 'spring', stiffness: 600, damping: 24 } }}
          >
            {t === 'income' ? (
              <ArrowDownLeft size={16} />
            ) : t === 'expense' ? (
              <ArrowUpRight size={16} />
            ) : (
              <Landmark size={16} />
            )}{' '}
            {t}
          </motion.button>
        ))}
      </div>

      {/* AI Smart Fill & Receipt Scanner */}
      <div className="ai-assist-box">
        <div className="ai-assist-header">
          <div className="ai-assist-title">
            <Sparkles size={13} />
            <span>AI Smart Fill</span>
          </div>
          <div className="ai-assist-actions">
            <input
              type="file"
              ref={receiptInputRef}
              accept="image/*"
              capture="environment"
              style={{ display: 'none' }}
              onChange={handleReceiptUpload}
            />
            <button
              type="button"
              className="ai-assist-btn"
              onClick={() => receiptInputRef.current?.click()}
              disabled={aiScanning}
              title="Scan receipt with Gemini Vision"
            >
              <Camera size={13} />
              <span>Scan Receipt</span>
            </button>
          </div>
        </div>

        <div className="ai-assist-input-row">
          <div className="ai-assist-input-wrap">
            <input
              type="text"
              placeholder='e.g. "Dinner 350 Sri Ayyappa with Indian Bank"'
              value={aiPrompt}
              onChange={e => setAiPrompt(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAiNaturalLanguageFill(); } }}
              disabled={aiScanning}
            />
            {hasSpeechSupport && (
              <button
                type="button"
                className={`ai-mic-btn ${isListening ? 'listening' : ''}`}
                onClick={toggleSpeechRecognition}
                title={isListening ? 'Listening...' : 'Voice input'}
              >
                {isListening ? <MicOff size={13} /> : <Mic size={13} />}
              </button>
            )}
          </div>
          <button
            type="button"
            className="button compact primary ai-fill-btn"
            onClick={handleAiNaturalLanguageFill}
            disabled={aiScanning || !aiPrompt.trim()}
          >
            {aiScanning ? <Sparkles size={13} className="spin" /> : <Wand2 size={13} />}
            <span>{aiScanning ? 'Filling...' : 'Fill'}</span>
          </button>
        </div>
        {aiNotice && <p className="ai-assist-notice">{aiNotice}</p>}
      </div>

      <label className="amount-field">
        <span>Amount</span>
        <div>
          <b>{currencySymbol}</b>
          <input
            autoFocus
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={form.amount}
            onChange={(e) => {
              change('amount', e.target.value)
            }}
            placeholder="0"
          />
        </div>
      </label>

      {/* v4 Split builder — who did you pay for? */}
      {form.type === 'expense' && (
        <div className="form-group">
          <div className="personal-share-toggle" onClick={() => {
            const next = paidFor === 'myself' ? 'others' : 'myself'
            setPaidFor(next)
            if (next === 'myself') setSplits([{ id: newId(), person: '', amount: 0 }])
          }}>
            <div className="personal-share-toggle-left">
              <div className="personal-share-icon">
                <Users size={15} />
              </div>
              <div>
                <span className="personal-share-toggle-label">Paid for others too?</span>
                <small className="personal-share-toggle-hint">
                  {paidFor === 'others'
                    ? 'Your budget only counts your derived share below'
                    : 'Tap to split — enter each friend\'s amount'}
                </small>
              </div>
            </div>
            <div className={`toggle ${paidFor === 'others' ? 'on' : ''}`}><i /></div>
          </div>

          {paidFor === 'others' && (
            <motion.div
              className="split-builder-section"
              variants={splitPanelVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              style={{ transformOrigin: 'top center', overflow: 'hidden' }}
            >
              {/* Status pill */}
              <div className={`split-status ${isSplitOverAllocated ? 'error' : Math.abs(derivedMyShare) < 0.01 ? 'allocated' : 'unallocated'}`}>
                {isSplitOverAllocated
                  ? `Over by ${currencySymbol}${(sumFriends - totalAmt).toFixed(2)}`
                  : Math.abs(derivedMyShare) < 0.01
                    ? 'Fully allocated'
                    : `${currencySymbol}${derivedMyShare.toFixed(2)} is your share`}
              </div>

              {/* Friend rows */}
              {splits.map((s, i) => (
                <div key={s.id} className="split-person-row">
                  <input
                    type="text"
                    list="datalist-known-people"
                    placeholder={`Friend ${i + 1} name`}
                    value={s.person}
                    onChange={e => setSplits(prev => prev.map((x, j) => j === i ? { ...x, person: e.target.value } : x))}
                  />
                  <div className="input-with-currency" style={{ flex: '0 0 110px' }}>
                    <span className="input-prefix">{currencySymbol}</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0"
                      placeholder="0"
                      value={s.amount || ''}
                      onChange={e => setSplits(prev => prev.map((x, j) => j === i ? { ...x, amount: Number(e.target.value) || 0 } : x))}
                    />
                  </div>
                  {splits.length > 1 && (
                    <button
                      type="button"
                      className="split-remove-btn"
                      onClick={() => setSplits(prev => prev.filter((_, j) => j !== i))}
                      aria-label="Remove"
                    >×</button>
                  )}
                </div>
              ))}

              {/* Add another person */}
              <button
                type="button"
                className="button ghost"
                style={{ fontSize: 13, minHeight: 34, padding: '0 12px' }}
                onClick={() => setSplits(prev => [...prev, { id: newId(), person: '', amount: 0 }])}
              >
                + Add another person
              </button>

              {/* Derived my-share display */}
              {totalAmt > 0 && (
                <div className="split-my-share-display">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>Your share (auto)</span>
                    <strong style={{ fontSize: 15, color: isSplitOverAllocated ? 'var(--negative)' : 'var(--accent)' }}>
                      {currencySymbol}{derivedMyShare.toFixed(2)}
                    </strong>
                  </div>
                  <div className="split-my-share-bar">
                    <motion.div
                      className="split-my-share-fill"
                      animate={{ width: `${Math.min(100, totalAmt > 0 ? (derivedMyShare / totalAmt) * 100 : 0)}%` }}
                      transition={{ type: 'spring', stiffness: 200, damping: 28 }}
                    />
                  </div>
                  <p style={{ fontSize: 11, color: 'var(--muted)', marginTop: 5, marginBottom: 0 }}>
                    Total {currencySymbol}{totalAmt.toFixed(2)} · friends {currencySymbol}{sumFriends.toFixed(2)} · your share = {currencySymbol}{derivedMyShare.toFixed(2)}
                  </p>
                </div>
              )}
            </motion.div>
          )}
        </div>
      )}

      {/* Friend Repayment details (for income) */}
      {form.type === 'income' && form.category === 'Friend Repayment' && (
        <div className="split-builder-section mb-3">
          <div className="split-builder-header">
            <strong>Repayment Details</strong>
            <span className="text-accent font-semibold"></span>
          </div>
          <label>
            Repaid by
            <input
              list="datalist-known-people"
              placeholder="Person name (e.g. Arun)"
              value={repPerson}
              onChange={(e) => setRepPerson(e.target.value)}
              required
            />
          </label>
          <div className="text-2xs text-muted">
            Friend repayments credit your account balance and reduce outstanding debt without being counted as earned income.
          </div>
        </div>
      )}

      <datalist id="datalist-known-people">
        {knownPeople.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      <div className="form-grid">
        <label>
          Category
          <ThemedSelect
            searchable
            searchPlaceholder="Type to filter categories..."
            value={form.category}
            onChange={(v) => change('category', v)}
            options={currentCats.map((c) => {
              const I = categoryIcons[c] || ReceiptText
              return { value: c, label: c, icon: <I size={14} /> }
            })}
          />
        </label>
        <label>
          Date
          <ThemedDatePicker
            align="right"
            value={form.date}
            onChange={(v) => change('date', v)}
          />
        </label>
      </div>

      <div className="form-grid">
        <label>
          Account / Spend Type
          <ThemedSelect
            searchable
            searchPlaceholder="Type to filter accounts..."
            value={form.account}
            onChange={(v) => change('account', v)}
            options={accounts.map((a) => {
              const I = accountIcons[a] || WalletCards
              return { value: a, label: a, icon: <I size={14} /> }
            })}
          />
        </label>
        <label>
          Description
          <input
            value={form.description}
            onChange={(e) => change('description', e.target.value)}
            placeholder={form.type === 'income' ? 'e.g. Salary' : 'e.g. Lunch with friends'}
          />
        </label>
      </div>

      <label>
        Notes <span className="optional">optional</span>
        <textarea
          value={form.notes}
          onChange={(e) => change('notes', e.target.value)}
          placeholder="Add a note"
          rows={2}
        />
      </label>

      <label className="recurring">
        <input
          type="checkbox"
          checked={form.recurring}
          onChange={(e) => change('recurring', e.target.checked)}
        />
        <span>
          <strong>Repeats regularly</strong>
          <small>Mark this for easy recognition in your ledger.</small>
        </span>
      </label>

      {error && <p className="form-error">{error}</p>}

      <div className="modal-actions">
        <button className="button ghost" onClick={close}>
          Cancel
        </button>
        <button className="button primary" onClick={save}>
          {initial ? 'Save changes' : 'Add transaction'}
        </button>
      </div>
    </Modal>
  )
}
function BudgetModal({
  initial,
  currency,
  categories: cats,
  close,
  submit,
  onDelete
}: {
  initial?: Budget
  currency: string
  categories: string[]
  close: () => void
  submit: (category: string, limit: number, id?: string) => void
  onDelete?: (id: string, category: string) => void
}) {
  const [category, setCategory] = useState(initial?.category ?? cats[0] ?? 'Food');
  const [limit, setLimit] = useState(initial?.limit ? String(initial.limit) : '');
  const [error, setError] = useState('');
  const save = () => {
    const n = Number(limit);
    if (!Number.isFinite(n) || n <= 0) return setError('Enter a monthly limit greater than zero.');
    submit(category, n, initial?.id);
  };
  return (
    <Modal close={close} title={initial ? 'Edit category budget' : 'Add category budget'}>
      <p className="modal-intro">A budget uses your actual expense entries to show what’s left.</p>
      <label>
        Category
        <ThemedSelect
          searchable
          searchPlaceholder="Type to filter categories..."
          value={category}
          onChange={v => setCategory(v)}
          options={cats.map(c => { const I = categoryIcons[c] || ReceiptText; return { value: c, label: c, icon: <I size={14} /> } })}
        />
      </label>
      <label className="amount-field">
        <span>Monthly limit</span>
        <div>
          <b>{currencies.find(c => c.code === currency)?.symbol ?? '₹'}</b>
          <input autoFocus type="number" inputMode="decimal" min="0" value={limit} onChange={e => setLimit(e.target.value)} placeholder="0" />
        </div>
      </label>
      {error && <p className="form-error">{error}</p>}
      <div className="modal-actions" style={{ display: 'flex', justifyContent: initial && onDelete ? 'space-between' : 'flex-end', alignItems: 'center' }}>
        {initial && onDelete && (
          <button
            type="button"
            className="button danger compact"
            onClick={() => {
              onDelete(initial.id, initial.category)
              close()
            }}
          >
            <Trash2 size={15} /> Delete
          </button>
        )}
        <div style={{ display: 'flex', gap: 9 }}>
          <button className="button ghost" onClick={close}>Cancel</button>
          <button className="button primary" onClick={save}>{initial ? 'Save budget' : 'Add budget'}</button>
        </div>
      </div>
    </Modal>
  );
}
function Modal({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  const reduced = useReducedMotion()
  const isMobile = typeof window !== 'undefined' && window.innerWidth <= 768
  const modalVariants = isMobile ? mobileSheetVariants : desktopModalVariants

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [close])

  return (
    <motion.div
      className="modal-layer"
      variants={backdropVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <motion.div
        className="modal"
        variants={reduced ? reducedMotionVariants : modalVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="modal-head">
          <h2>{title}</h2>
          <IconButton label="Close dialog" onClick={close}>
            <X size={19} />
          </IconButton>
        </div>
        {children}
      </motion.div>
    </motion.div>
  )
}

function LockScreen({
  settings,
  onUnlock,
  onResetLock,
  currentUser
}: {
  settings: Settings
  onUnlock: () => void
  onResetLock?: () => void
  currentUser?: AuthUser | null
}) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(false)
  const [checkingBio, setCheckingBio] = useState(false)
  const [showForgot, setShowForgot] = useState(false)
  const [recoveryPassword, setRecoveryPassword] = useState('')
  const [recoveryError, setRecoveryError] = useState('')
  const [isRecovering, setIsRecovering] = useState(false)

  const triggerBiometrics = async () => {
    if (!settings.biometricLock) return
    setCheckingBio(true)
    setError('')
    try {
      const ok = await security.verifyBiometric()
      if (ok) onUnlock()
    } catch {
    } finally {
      setCheckingBio(false)
    }
  }

  useEffect(() => {
    if (settings.biometricLock) triggerBiometrics()
  }, [])

  const press = (num: string) => {
    if (pin.length >= 4) return
    const next = pin + num
    setPin(next)
    setError('')
    if (next.length === 4) {
      if (!settings.appLockPin || security.verifyPin(next, settings.appLockPin)) {
        setTimeout(() => onUnlock(), 120)
      } else {
        setShake(true)
        setError('Incorrect PIN')
        setTimeout(() => {
          setShake(false)
          setPin('')
        }, 500)
      }
    }
  }

  const backspace = () => {
    setPin(p => p.slice(0, -1))
    setError('')
  }

  // Keyboard support — useRef avoids stale closure when listener is registered once
  const pressRef = useRef(press)
  pressRef.current = press
  const backspaceRef = useRef(backspace)
  backspaceRef.current = backspace

  useEffect(() => {
    if (showForgot) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault()
        pressRef.current(e.key)
      } else if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault()
        backspaceRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showForgot])

  const handlePasswordRecovery = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentUser?.email || !recoveryPassword.trim()) return
    setIsRecovering(true)
    setRecoveryError('')
    try {
      await authService.signIn(currentUser.email, recoveryPassword)
      if (onResetLock) onResetLock()
      else onUnlock()
    } catch (err: any) {
      setRecoveryError(err.message || 'Incorrect password. Please try again.')
    } finally {
      setIsRecovering(false)
    }
  }

  const handleDirectReset = () => {
    if (onResetLock) onResetLock()
    else onUnlock()
  }

  return (
    <motion.div
      className="lock-screen"
      variants={lockScreenVariants}
      initial="initial"
      animate="animate"
      exit="exit"
    >
      <div className={`lock-box ${shake ? 'shake' : ''}`}>
        <img
          src={getThemeLogo(settings.theme)}
          alt="THOGAI"
          className="lock-brand-logo"
        />

        {showForgot ? (
          <div className="lock-recovery">
            <h1 className="lock-title">Reset App Lock</h1>
            {currentUser?.email ? (
              <>
                <p className="lock-subtitle">
                  Enter your password for <strong>{currentUser.email}</strong> to verify your account and reset your PIN.
                </p>
                <form onSubmit={handlePasswordRecovery} className="lock-recovery-form">
                  <input
                    type="password"
                    className="setting-input"
                    placeholder="Account password"
                    value={recoveryPassword}
                    onChange={e => {
                      setRecoveryPassword(e.target.value)
                      setRecoveryError('')
                    }}
                    autoFocus
                    required
                  />
                  {recoveryError && <p className="form-error">{recoveryError}</p>}
                  <div className="lock-recovery-actions">
                    <button
                      type="button"
                      className="button ghost"
                      onClick={() => {
                        setShowForgot(false)
                        setRecoveryPassword('')
                        setRecoveryError('')
                      }}
                    >
                      Back to PIN
                    </button>
                    <button
                      type="submit"
                      className="button primary"
                      disabled={isRecovering || !recoveryPassword}
                    >
                      {isRecovering ? 'Verifying...' : 'Reset PIN & Unlock'}
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <>
                <p className="lock-subtitle">
                  Forgot your 4-digit PIN? Confirm to reset your App Lock security settings and regain immediate access.
                </p>
                <div className="lock-recovery-actions">
                  <button
                    type="button"
                    className="button ghost"
                    onClick={() => setShowForgot(false)}
                  >
                    Back to PIN
                  </button>
                  <button
                    type="button"
                    className="button primary danger"
                    onClick={handleDirectReset}
                  >
                    Reset PIN & Unlock
                  </button>
                </div>
              </>
            )}
          </div>
        ) : (
          <>
            <h1 className="lock-title">THOGAI Locked</h1>
            <p className="lock-subtitle">
              {settings.biometricLock ? 'Enter PIN or verify biometrics' : 'Enter 4-digit PIN to continue'}
            </p>
            <div className="pin-dots">
              {[0, 1, 2, 3].map(i => (
                <motion.div
                  key={i}
                  className={`pin-dot ${i < pin.length ? 'filled' : ''}`}
                  animate={i < pin.length ? { scale: [1, 1.3, 1], transition: { type: 'spring', stiffness: 600, damping: 18, mass: 0.5 } } : { scale: 1 }}
                  style={{ willChange: 'transform' }}
                />
              ))}
            </div>
            {error && <p className="form-error" style={{ marginBottom: 16 }}>{error}</p>}
            <div className="keypad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(k => (
                <motion.button
                  key={k}
                  type="button"
                  className="key-btn"
                  whileTap={{ scale: 0.88, transition: { type: 'spring', stiffness: 600, damping: 22 } }}
                  onClick={() => press(k)}
                >
                  {k}
                </motion.button>
              ))}
              {settings.biometricLock ? (
                <motion.button
                  type="button"
                  className="key-btn action"
                  whileTap={{ scale: 0.88, transition: { type: 'spring', stiffness: 600, damping: 22 } }}
                  onClick={triggerBiometrics}
                  title="Unlock with biometrics"
                  disabled={checkingBio}
                >
                  <Fingerprint size={26} />
                </motion.button>
              ) : (
                <motion.button
                  type="button"
                  className="key-btn action"
                  whileTap={{ scale: 0.88, transition: { type: 'spring', stiffness: 600, damping: 22 } }}
                  onClick={() => setPin('')}
                >
                  Clear
                </motion.button>
              )}
              <motion.button
                type="button"
                className="key-btn"
                whileTap={{ scale: 0.88, transition: { type: 'spring', stiffness: 600, damping: 22 } }}
                onClick={() => press('0')}
              >
                0
              </motion.button>
              <motion.button
                type="button"
                className="key-btn action"
                whileTap={{ scale: 0.88, transition: { type: 'spring', stiffness: 600, damping: 22 } }}
                onClick={backspace}
                title="Backspace"
              >
                <Delete size={20} />
              </motion.button>
            </div>
            <button
              type="button"
              className="lock-forgot-btn"
              onClick={() => setShowForgot(true)}
            >
              Forgot PIN?
            </button>
          </>
        )}
      </div>
    </motion.div>
  )
}

function PinSetupModal({ close, onSave }: { close: () => void; onSave: (pin: string) => void }) {
  const [step, setStep] = useState<'create' | 'confirm'>('create'); const [pin, setPin] = useState(''); const [firstPin, setFirstPin] = useState(''); const [error, setError] = useState(''); const [shake, setShake] = useState(false);
  const press = (num: string) => { if (pin.length >= 4) return; const next = pin + num; setPin(next); setError(''); if (next.length === 4) { if (step === 'create') { setTimeout(() => { setFirstPin(next); setPin(''); setStep('confirm') }, 180) } else { if (next === firstPin) { setTimeout(() => onSave(next), 180) } else { setShake(true); setError('PINs did not match. Try again.'); setTimeout(() => { setShake(false); setPin(''); setFirstPin(''); setStep('create') }, 600) } } } };
  const backspace = () => { setPin(p => p.slice(0, -1)); setError('') };
  // Keyboard: digit keys, Backspace, Escape — useRef avoids stale closure
  const pressRef2 = useRef(press); pressRef2.current = press;
  const backspaceRef2 = useRef(backspace); backspaceRef2.current = backspace;
  const closeRef = useRef(close); closeRef.current = close;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); pressRef2.current(e.key) }
      else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); backspaceRef2.current() }
      else if (e.key === 'Escape') { e.preventDefault(); closeRef.current() }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <Modal close={close} title={step === 'create' ? 'Set 4-digit PIN' : 'Confirm 4-digit PIN'}><div className={`lock-box ${shake ? 'shake' : ''}`} style={{ margin: '8px auto' }}><p className="modal-intro" style={{ textAlign: 'center', marginBottom: 18 }}>{step === 'create' ? 'Choose a 4-digit PIN to secure your financial records.' : 'Re-enter the same 4-digit PIN to confirm.'}</p><div className="pin-dots">{[0, 1, 2, 3].map(i => <motion.div key={i} className={`pin-dot ${i < pin.length ? 'filled' : ''}`} animate={i < pin.length ? { scale: [1, 1.3, 1], transition: { type: 'spring', stiffness: 600, damping: 18, mass: 0.5 } } : { scale: 1 }} style={{ willChange: 'transform' }} />)}</div>{error && <p className="form-error" style={{ marginBottom: 14 }}>{error}</p>}<div className="keypad">{['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(k => <motion.button key={k} type="button" className="key-btn" whileTap={{ scale: 0.88, transition: { type: 'spring', stiffness: 600, damping: 22 } }} onClick={() => press(k)}>{k}</motion.button>)}<motion.button type="button" className="key-btn action" whileTap={{ scale: 0.88, transition: { type: 'spring', stiffness: 600, damping: 22 } }} onClick={() => setPin('')}>Clear</motion.button><motion.button type="button" className="key-btn" whileTap={{ scale: 0.88, transition: { type: 'spring', stiffness: 600, damping: 22 } }} onClick={() => press('0')}>0</motion.button><motion.button type="button" className="key-btn action" whileTap={{ scale: 0.88, transition: { type: 'spring', stiffness: 600, damping: 22 } }} onClick={backspace} title="Backspace"><Delete size={20} /></motion.button></div></div></Modal>
}

function AiModal({ data, close }: { data: FinanceData; close: () => void }) {
  const ctx = useMemo(() => buildFinancialContext(data.transactions, data.budgets, data.settings), [data]);
  const [messages, setMessages] = useState<{ sender: 'user' | 'bot'; text: string; isOffline?: boolean }[]>(() => [{ sender: 'bot', text: generateLocalAiResponse('overview', ctx) }]);
  const [input, setInput] = useState(''); const [loading, setLoading] = useState(false); const chatBottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => { chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, loading]);
  const send = async (queryText?: string) => {
    const textToSend = (queryText || input).trim(); if (!textToSend || loading) return;
    setInput('');
    const newMessages = [...messages, { sender: 'user' as const, text: textToSend }];
    setMessages(newMessages);
    setLoading(true);
    try {
      const historyTurns: ConversationTurn[] = newMessages.map(m => ({
        role: m.sender === 'user' ? 'user' : 'model',
        text: m.text
      }));
      const result = await queryAiAdvisor(textToSend, historyTurns, ctx);
      setMessages(prev => [...prev, { sender: 'bot', text: result.text, isOffline: result.isOffline }]);
    } catch {
      const fallback = generateLocalAiResponse(textToSend, ctx) || 'Unable to get advice right now. Please try again.';
      setMessages(prev => [...prev, { sender: 'bot', text: fallback, isOffline: true }]);
    } finally {
      setLoading(false);
    }
  };
  const quickActions = [
    { label: "Today's Spending", prompt: 'What is my spending today?' },
    { label: 'Burn Rate & Forecast', prompt: 'Analyze my burn rate and forecast end of month' },
    { label: '50/30/20 Budget', prompt: 'Generate 50/30/20 Budget' },
    { label: 'Spending Trends', prompt: 'Analyze Spending Trends' },
    { label: 'Savings Goal', prompt: 'Simulate Savings Goal' },
    { label: 'Debt Strategy', prompt: 'Debt Payoff Strategy' }
  ];
  return <Modal close={close} title="AI Advisor"><div className="ai-modal"><div className="ai-chips">{quickActions.map(q => <button key={q.label} type="button" className="ai-chip" onClick={() => send(q.prompt)}><Sparkles size={11} style={{ display: 'inline', marginRight: 4 }} />{q.label}</button>)}</div><div className="ai-chat"><AnimatePresence initial={false}>{messages.map((m, i) => <motion.div key={i} className={`ai-msg ${m.sender}`} variants={messageVariants} initial="initial" animate="animate" style={{ willChange: 'transform,opacity' }}>{m.sender === 'user' ? m.text : <SafeMarkdown content={m.text} />}</motion.div>)}{loading && <motion.div className="ai-msg bot" variants={messageVariants} initial="initial" animate="animate" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><Sparkles size={15} /><span>Thinking...</span></motion.div>}</AnimatePresence><div ref={chatBottomRef} /></div><form className="ai-composer" onSubmit={e => { e.preventDefault(); send() }}><input value={input} onChange={e => setInput(e.target.value)} placeholder="Ask AI Advisor about your spending, budget, or savings..." disabled={loading} /><button type="submit" className="button primary" disabled={loading || !input.trim()}><Send size={16} /></button></form></div></Modal>
}

function PrivacyModal({ close }: { close: () => void }) {
  return (
    <Modal title="Privacy & Security" close={close}>
      <div className="legal-content">
        <p className="modal-intro">
          THOGAI is designed to keep your financial life private, secure, and entirely under your control.
        </p>
        <div className="legal-section">
          <h4>Private & Encrypted Storage</h4>
          <p>Your financial transactions, budgets, accounts, and categories are saved on your device. When cloud sync is active, your records are synchronized through secure, encrypted connections to your private vault.</p>
        </div>
        <div className="legal-section">
          <h4>No Ad Tracking & No Data Selling</h4>
          <p>We do not track you for ads, nor do we sell, rent, or trade your personal financial data with any third parties.</p>
        </div>
        <div className="legal-section">
          <h4>AI Advisor Privacy</h4>
          <p>Financial inquiries sent to the AI Advisor are processed securely and privately solely to analyze your spending and provide actionable budgeting advice.</p>
        </div>
        <div className="legal-section">
          <h4>Full Data Portability</h4>
          <p>You have full ownership of your data. You can export a complete backup or clear your data at any time from Settings.</p>
        </div>
        <div className="modal-actions" style={{ marginTop: 20 }}>
          <button type="button" className="button primary compact" onClick={close} style={{ width: '100%' }}>
            Done
          </button>
        </div>
      </div>
    </Modal>
  )
}

function TermsModal({ close }: { close: () => void }) {
  return (
    <Modal title="Terms of Service" close={close}>
      <div className="legal-content">
        <p className="modal-intro">
          Terms of using THOGAI for personal financial tracking and budgeting.
        </p>
        <div className="legal-section">
          <h4>Personal Finance Management</h4>
          <p>THOGAI is a personal tool designed to help you track expenses, budget with intent, and understand your financial patterns.</p>
        </div>
        <div className="legal-section">
          <h4>Informational Insights</h4>
          <p>Recommendations provided by the AI Advisor, budget calculations, and monthly projections are for educational and personal budgeting assistance only, and do not constitute certified financial or tax advice.</p>
        </div>
        <div className="legal-section">
          <h4>Account Security</h4>
          <p>You are responsible for keeping your device PIN, login credentials, and biometric security settings up to date to safeguard access to your financial records.</p>
        </div>
        <div className="modal-actions" style={{ marginTop: 20 }}>
          <button type="button" className="button primary compact" onClick={close} style={{ width: '100%' }}>
            Done
          </button>
        </div>
      </div>
    </Modal>
  )
}

function CategoriesModal({
  categories: expenseCats,
  incomeCategories: incomeCats,
  defaultCategory,
  onUpdateExpense,
  onUpdateIncome,
  toast,
  askConfirm,
  close
}: {
  categories: string[]
  incomeCategories: string[]
  defaultCategory: string
  onUpdateExpense: (cats: string[], def?: string) => void
  onUpdateIncome: (cats: string[]) => void
  toast: (s: string) => void
  askConfirm: (opts: Omit<ConfirmDialogState, 'onCancel'> & { onCancel?: () => void }) => void
  close: () => void
}) {
  const [activeTab, setActiveTab] = useState<'expense' | 'income'>('expense')
  const [newCat, setNewCat] = useState('')
  const [crossListWarning, setCrossListWarning] = useState('')

  const cats = activeTab === 'expense' ? expenseCats : incomeCats
  const oppositeCats = activeTab === 'expense' ? incomeCats : expenseCats

  const addCategory = () => {
    const trimmed = newCat.trim()
    if (!trimmed) return

    const norm = (s: string) => s.trim().toLowerCase()

    // Hard block: already in same list
    if (cats.some((c) => norm(c) === norm(trimmed))) {
      toast(`"${trimmed}" already exists in ${activeTab} categories`)
      return
    }

    // Soft warn: exists in opposite list
    const existsInOpposite = oppositeCats.find((c) => norm(c) === norm(trimmed))
    if (existsInOpposite && !crossListWarning) {
      setCrossListWarning(
        `"${existsInOpposite}" already exists as a ${activeTab === 'expense' ? 'Income' : 'Expense'} category. Add it here too?`
      )
      return
    }

    // Proceed
    setCrossListWarning('')
    if (activeTab === 'expense') {
      onUpdateExpense([...expenseCats, trimmed])
    } else {
      onUpdateIncome([...incomeCats, trimmed])
    }
    setNewCat('')
    toast(`${activeTab === 'expense' ? 'Expense' : 'Income'} category "${trimmed}" added`)
  }

  const removeCategory = (catToRemove: string) => {
    if (cats.length <= 1) {
      toast('At least one category is required')
      return
    }
    if (activeTab === 'expense') {
      const next = expenseCats.filter((c) => c !== catToRemove)
      const nextDef = defaultCategory === catToRemove ? next[0] : undefined
      onUpdateExpense(next, nextDef)
    } else {
      const next = incomeCats.filter((c) => c !== catToRemove)
      onUpdateIncome(next)
    }
    toast(`Category "${catToRemove}" removed`)
  }

  const resetCategories = () => {
    if (activeTab === 'expense') {
      askConfirm({
        title: 'Reset expense categories to defaults?',
        message:
          'This will restore all 23 default spending categories. Any custom category tags you added will be replaced.',
        confirmText: 'Reset to defaults',
        cancelText: 'Cancel',
        danger: true,
        icon: 'reset',
        onConfirm: () => {
          onUpdateExpense(defaultExpenseCategories, defaultExpenseCategories[0])
          toast('Expense categories restored to defaults (23 categories)')
        }
      })
    } else {
      askConfirm({
        title: 'Reset income categories to defaults?',
        message:
          'This will restore all 11 default income categories. Any custom income category tags you added will be replaced.',
        confirmText: 'Reset to defaults',
        cancelText: 'Cancel',
        danger: true,
        icon: 'reset',
        onConfirm: () => {
          onUpdateIncome(defaultIncomeCategories)
          toast('Income categories restored to defaults (11 categories)')
        }
      })
    }
  }

  return (
    <Modal title="Edit Categories" close={close}>
      <div className="type-tabs" style={{ marginBottom: 14 }}>
        <button
          type="button"
          className={activeTab === 'expense' ? 'active' : ''}
          onClick={() => {
            setActiveTab('expense')
            setNewCat('')
          }}
        >
          <ArrowUpRight size={15} /> Expense ({expenseCats.length})
        </button>
        <button
          type="button"
          className={activeTab === 'income' ? 'active' : ''}
          onClick={() => {
            setActiveTab('income')
            setNewCat('')
          }}
        >
          <ArrowDownLeft size={15} /> Income ({incomeCats.length})
        </button>
      </div>

      <p className="modal-intro">
        {activeTab === 'expense'
          ? 'Customize categories used to tag expenses and set budget limits.'
          : 'Customize categories used to track income inflows and earnings.'}
      </p>
      <div className="config-pill-grid modal-pill-grid">
        {cats.map((cat) => {
          const I = categoryIcons[cat] || ReceiptText
          return (
            <span key={cat} className="config-pill">
              <I size={14} style={{ color: 'var(--accent)' }} />
              <span>{cat}</span>
              {cats.length > 1 && (
                <button
                  type="button"
                  className="config-pill-del"
                  onClick={() => removeCategory(cat)}
                  aria-label={`Remove ${cat}`}
                  title={`Remove ${cat}`}
                >
                  <X size={12} />
                </button>
              )}
            </span>
          )
        })}
      </div>
      <form
        className="config-inline-form modal-inline-form"
        onSubmit={(e) => {
          e.preventDefault()
          addCategory()
        }}
      >
        <input
          value={newCat}
          onChange={(e) => { setNewCat(e.target.value); setCrossListWarning('') }}
          placeholder={
            activeTab === 'expense'
              ? 'Add expense category (e.g. Fuel, Groceries)...'
              : 'Add income category (e.g. Freelance, Dividend)...'
          }
        />
        <button
          type="submit"
          className="button compact primary"
          disabled={!newCat.trim()}
        >
          <Plus size={15} /> Add
        </button>
      </form>
      {crossListWarning && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 2px', fontSize: 12.5, color: 'var(--warning)' }}>
          <ShieldAlert size={14} style={{ flex: 'none' }} />
          <span style={{ flex: 1 }}>{crossListWarning}</span>
          <button
            type="button"
            className="button compact ghost"
            style={{ fontSize: 12, minHeight: 30 }}
            onClick={addCategory}
          >
            Add anyway
          </button>
          <button
            type="button"
            className="text-button"
            style={{ fontSize: 12 }}
            onClick={() => setCrossListWarning('')}
          >
            Cancel
          </button>
        </div>
      )}
      <div
        className="modal-actions"
        style={{
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: 16
        }}
      >
        <button type="button" className="text-button" onClick={resetCategories}>
          <RotateCcw size={13} /> Reset to defaults
        </button>
        <button type="button" className="button primary compact" onClick={close}>
          Done
        </button>
      </div>
    </Modal>
  )
}

function AccountsModal({
  accounts: accs,
  defaultAccount,
  onUpdate,
  toast,
  askConfirm,
  close
}: {
  accounts: string[]
  defaultAccount: string
  onUpdate: (accs: string[], def?: string) => void
  toast: (s: string) => void
  askConfirm: (opts: Omit<ConfirmDialogState, 'onCancel'> & { onCancel?: () => void }) => void
  close: () => void
}) {
  const [newAcc, setNewAcc] = useState('')

  const addAccount = () => {
    const trimmed = newAcc.trim()
    if (!trimmed) return
    if (accs.some((a) => a.toLowerCase() === trimmed.toLowerCase())) {
      toast('Account already exists')
      return
    }
    onUpdate([...accs, trimmed])
    setNewAcc('')
    toast(`Account "${trimmed}" added`)
  }

  const removeAccount = (accToRemove: string) => {
    if (accs.length <= 1) {
      toast('At least one account is required')
      return
    }
    const next = accs.filter((a) => a !== accToRemove)
    const nextDef = defaultAccount === accToRemove ? next[0] : undefined
    onUpdate(next, nextDef)
    toast(`Account "${accToRemove}" removed`)
  }

  const setDefaultAcc = (acc: string) => {
    onUpdate(accs, acc)
    toast(`Default account set to ${acc}`)
  }

  const resetAccounts = () => {
    askConfirm({
      title: 'Reset accounts to defaults?',
      message:
        'This will restore all 9 default accounts (Cash, SBI, HDFC, ICICI, Axis, UPI, Indian Bank, Wallet, Credit Card).',
      confirmText: 'Reset to defaults',
      cancelText: 'Cancel',
      danger: true,
      icon: 'reset',
      onConfirm: () => {
        onUpdate(defaultAccounts, 'Cash')
        toast('Accounts restored to defaults')
      }
    })
  }

  return (
    <Modal title="Accounts & Spend Types" close={close}>
      <p className="modal-intro">
        Manage payment methods and accounts (e.g. Cash, Indian Bank, UPI).
      </p>
      <div className="config-pill-grid modal-pill-grid">
        {accs.map(acc => {
          const isDef = defaultAccount === acc;
          const I = accountIcons[acc] || WalletCards;
          return (
            <span key={acc} className={`config-pill ${isDef ? 'is-default' : ''}`}>
              <I size={14} style={{ color: isDef ? 'var(--accent)' : 'var(--muted)' }} />
              <span>{acc}</span>
              {isDef ? (
                <span className="config-default-badge">Default</span>
              ) : (
                <button type="button" className="config-pill-default-btn" onClick={() => setDefaultAcc(acc)} title="Make this the default account">
                  Set Default
                </button>
              )}
              {accs.length > 1 && !isDef && (
                <button type="button" className="config-pill-del" onClick={() => removeAccount(acc)} aria-label={`Remove ${acc}`} title={`Remove ${acc}`}>
                  <X size={12} />
                </button>
              )}
            </span>
          );
        })}
      </div>
      <form className="config-inline-form modal-inline-form" onSubmit={e => { e.preventDefault(); addAccount(); }} style={{ padding: '12px 0' }}>
        <input value={newAcc} onChange={e => setNewAcc(e.target.value)} placeholder="Add new account (e.g. Indian Bank, HDFC, Paytm)..." />
        <button type="submit" className="button compact primary" disabled={!newAcc.trim()}><Plus size={15} /> Add</button>
      </form>
      <div className="modal-actions" style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
        <button type="button" className="text-button" onClick={resetAccounts}><RotateCcw size={13} /> Reset to defaults</button>
        <button type="button" className="button primary compact" onClick={close}>Done</button>
      </div>
    </Modal>
  );
}



function MigrationModal({ count, onImport, onSkip }: { count: number; onImport: () => void; onSkip: () => void }) {
  return (
    <Modal title="Import Device Data" close={onSkip}>
      <div className="migration-modal-content">
        <div style={{ textAlign: 'center', marginBottom: 16 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              background: 'var(--accent-tint)',
              color: 'var(--accent)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 12px auto'
            }}
          >
            <Cloud size={26} />
          </div>
          <h3 style={{ fontSize: 18, margin: '0 0 6px 0', color: 'var(--text)' }}>
            Existing Local Data Detected
          </h3>
          <p style={{ margin: 0, color: 'var(--muted)', fontSize: 14, lineHeight: 1.5 }}>
            We found <strong>{count}</strong> existing transaction{count > 1 ? 's' : ''} stored locally on this device. Would you like to merge and upload them to your cloud account?
          </p>
        </div>
        <div className="modal-actions" style={{ marginTop: 24, gap: 12 }}>
          <button type="button" className="button ghost" onClick={onSkip}>
            Keep Local Only
          </button>
          <button type="button" className="button primary" onClick={onImport}>
            <Cloud size={16} /> Merge to Cloud Account
          </button>
        </div>
      </div>
    </Modal>
  )
}

export default App

