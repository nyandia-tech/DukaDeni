import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DukaProvider } from './DukaProvider'
import { translate } from '../i18n'

const API_BASE = import.meta.env.VITE_API_BASE_URL || `${window.location.protocol}//${window.location.hostname}:8000`
const STORE_PREFIX = 'dukadeni-ledger:'
const LANGUAGE_KEY = 'dukadeni-language'
const AUTH_SESSION_KEY = 'dukadeni-auth-session'

function getStoredLanguage() {
  try {
    return localStorage.getItem(LANGUAGE_KEY) === 'SW' ? 'SW' : 'EN'
  } catch (error) {
    console.error('Could not read the saved DukaDeni language.', error)
    return 'EN'
  }
}

function getStoredLedger(phone) {
  try {
    const stored = localStorage.getItem(`${STORE_PREFIX}${phone}`)
    if (!stored) return null
    const ledger = JSON.parse(stored)
    if (!Array.isArray(ledger.customers) || !Array.isArray(ledger.payments) || !Array.isArray(ledger.sales)) {
      throw new Error('Saved shop records have an unexpected format.')
    }
    return ledger
  } catch (error) {
    console.error('Could not read saved DukaDeni records.', error)
    return null
  }
}

function authErrorText(data, fallback) {
  if (data?.errors && typeof data.errors === 'object') {
    return Object.values(data.errors).flat().join(' ')
  }
  return data?.error || fallback
}

async function requestJson(path, method = 'GET', body) {
  const headers = {}
  if (body !== undefined) {
    let token = document.cookie.split('; ').find((cookie) => cookie.startsWith('csrftoken='))?.split('=').slice(1).join('=')
    if (!token) {
      const csrfResponse = await fetch(`${API_BASE}/api/auth/session/`, { credentials: 'include' })
      if (!csrfResponse.ok) throw new Error('Could not connect to the shop server. Please try again.')
      token = document.cookie.split('; ').find((cookie) => cookie.startsWith('csrftoken='))?.split('=').slice(1).join('=')
    }
    headers['Content-Type'] = 'application/json'
    if (token) headers['X-CSRFToken'] = decodeURIComponent(token)
  }
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: 'include',
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
  const data = await response.json()
  if (!response.ok) throw new Error(authErrorText(data, 'The request could not be completed.'))
  return data
}

const getJson = (path) => requestJson(path)
const postJson = (path, body) => requestJson(path, 'POST', body)
const putJson = (path, body) => requestJson(path, 'PUT', body)

export function DukaAppState({ children }) {
  const [user, setUser] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [authError, setAuthError] = useState('')
  const [mutationError, setMutationError] = useState('')
  const [page, setPage] = useState('welcome')
  const [language, setLanguageState] = useState(getStoredLanguage)
  const [customers, setCustomers] = useState([])
  const [payments, setPayments] = useState([])
  const [sales, setSales] = useState([])
  const [selectedCustomerId, setSelectedCustomerId] = useState(null)
  const [paymentReturnPage, setPaymentReturnPage] = useState('customerProfile')
  const [paymentState, setPaymentState] = useState({ stage: 'form', amount: '', error: '' })
  const [toast, setToast] = useState('')
  const toastTimer = useRef(null)

  const setLanguage = useCallback((nextLanguage) => {
    const next = nextLanguage === 'SW' ? 'SW' : 'EN'
    setLanguageState(next)
    try {
      localStorage.setItem(LANGUAGE_KEY, next)
    } catch (error) {
      console.error('Could not save the DukaDeni language preference.', error)
      window.dispatchEvent(new CustomEvent('dukadeni-storage-error', { detail: 'Your language choice could not be saved.' }))
    }
  }, [])

  const t = useCallback((message, values) => translate(language, message, values), [language])

  const notify = useCallback((message) => {
    setToast(translate(language, message))
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 2800)
  }, [language])

  const applyLedger = useCallback((ledger) => {
    setCustomers(ledger?.customers ?? [])
    setPayments(ledger?.payments ?? [])
    setSales(ledger?.sales ?? [])
  }, [])

  const refreshLedger = useCallback(async () => {
    const ledger = await getJson('/api/ledger/')
    applyLedger(ledger)
    return ledger
  }, [applyLedger])

  const loadLedger = useCallback(async (profile) => {
    let ledger = await getJson('/api/ledger/')
    const savedLedger = getStoredLedger(profile.phone)
    if (!ledger.customers.length && savedLedger?.customers.length) {
      const result = await postJson('/api/ledger/import/', { ledger: savedLedger })
      ledger = result.ledger
      if (ledger.payments.some((payment) => payment.status === 'unknown')) {
        notify('Older demo payment entries are unverified. Please review their recorded balances.')
      }
    } else if (ledger.customers.length && savedLedger?.customers.length) {
      notify('Older browser records were kept locally because this shop already has server records.')
    }
    applyLedger(ledger)
  }, [applyLedger, notify])

  const acceptUser = useCallback(async (profile) => {
    await loadLedger(profile)
    setUser(profile)
    setPage('home')
    setAuthError('')
  }, [loadLedger])

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(() => {
        try {
          return sessionStorage.getItem(AUTH_SESSION_KEY) === 'true'
        } catch (error) {
          console.error('Could not read the saved DukaDeni sign-in.', error)
          throw new Error('Could not access the saved sign-in for this tab. Please enable session storage and try again.', { cause: error })
        }
      })
      .then((hasSavedAuthSession) => {
        if (!hasSavedAuthSession) return null
        return fetch(`${API_BASE}/api/auth/session/`, { credentials: 'include' })
          .then(async (response) => {
            if (!response.ok) throw new Error('The shop server could not check your sign-in.')
            return response.json()
          })
      })
      .then(async (data) => {
        if (!active) return
        if (data?.authenticated) {
          await acceptUser(data.user)
        } else if (data) {
          sessionStorage.removeItem(AUTH_SESSION_KEY)
        }
        if (active) setAuthReady(true)
      })
      .catch((error) => {
        if (!active) return
        setAuthError(error.message || 'Could not connect to the shop server. Start Django and try again.')
        setAuthReady(true)
      })
    return () => { active = false }
  }, [acceptUser])

  useEffect(() => () => window.clearTimeout(toastTimer.current), [])

  useEffect(() => {
    document.documentElement.lang = language === 'SW' ? 'sw' : 'en'
  }, [language])

  const visibleCustomers = customers

  const selectedCustomer = useMemo(
    () => visibleCustomers.find((customer) => customer.id === selectedCustomerId) || visibleCustomers[0] || null,
    [visibleCustomers, selectedCustomerId],
  )

  const signIn = useCallback(async (credentials) => {
    setAuthError('')
    const data = await postJson('/api/auth/login/', credentials)
    sessionStorage.setItem(AUTH_SESSION_KEY, 'true')
    await acceptUser(data.user)
    return data
  }, [acceptUser])

  const register = useCallback(async (details) => {
    setAuthError('')
    const data = await postJson('/api/auth/register/', details)
    sessionStorage.setItem(AUTH_SESSION_KEY, 'true')
    await acceptUser(data.user)
    return data
  }, [acceptUser])

  const signOut = useCallback(async () => {
    setMutationError('')
    let signOutError = null
    try {
      await postJson('/api/auth/logout/', {})
    } catch (error) {
      signOutError = error
    }
    try {
      sessionStorage.removeItem(AUTH_SESSION_KEY)
    } catch (error) {
      console.error('Could not clear the saved DukaDeni sign-in.', error)
      if (!signOutError) signOutError = new Error('Could not clear the saved sign-in for this tab.')
    }
    setUser(null)
    setPage('welcome')
    applyLedger(null)
    setSelectedCustomerId(null)
    setPaymentState({ stage: 'form', amount: '', error: '' })
    setAuthError('')
    if (signOutError) throw signOutError
    notify('You have signed out.')
  }, [applyLedger, notify])

  const saveShopSettings = useCallback(async (details) => {
    setMutationError('')
    try {
      const data = await postJson('/api/auth/shop/', details)
      setUser(data.user)
      notify('Shop details saved.')
    } catch (error) {
      setMutationError(error.message)
      throw error
    }
  }, [notify])

  const sendMpesaRequest = useCallback(({ phone, amount, customerId, idempotencyKey }) => {
    return postJson('/api/mpesa/pay/', {
      phone,
      amount: Number(amount),
      customerId,
      idempotencyKey,
    })
  }, [])

  const getMpesaPaymentStatus = useCallback((paymentId) => (
    getJson(`/api/mpesa/status/${paymentId}/`)
  ), [])

  const sendReminders = useCallback((items) => postJson('/api/reminders/send/', { items }), [])

  const saveCustomer = useCallback(async (details) => {
    const existing = details.id ? customers.find((customer) => customer.id === details.id) : null
    setMutationError('')
    try {
      const payload = {
        name: details.name.trim(),
        phone: details.phone,
        notes: details.notes || '',
      }
      const result = existing
        ? await putJson(`/api/customers/${existing.id}/`, payload)
        : await postJson('/api/customers/', payload)
      const customer = result.customer
      if (existing) {
        setCustomers((items) => items.map((item) => item.id === existing.id ? customer : item))
        notify('Customer details updated.')
      } else {
        setCustomers((items) => [customer, ...items])
        setSelectedCustomerId(customer.id)
        notify('Customer added.')
      }
      return customer.id
    } catch (error) {
      setMutationError(error.message)
      throw error
    }
  }, [customers, notify])

  const selectCustomer = useCallback((customerId, targetPage = 'customerProfile') => {
    setSelectedCustomerId(customerId)
    setPage(targetPage)
  }, [])

  const saveSale = useCallback(async ({ customerId, items, amount, dueDate }) => {
    setMutationError('')
    try {
      const result = await postJson('/api/sales/', { customerId, items, amount: Number(amount), dueDate })
      setSales((itemsList) => [result.sale, ...itemsList])
      setCustomers((itemsList) => itemsList.map((customer) => customer.id === customerId ? result.customer : customer))
      notify('Credit sale saved.')
      setPage('customerProfile')
    } catch (error) {
      setMutationError(error.message)
      throw error
    }
  }, [notify])

  const openPayment = useCallback((customer, returnPage = 'customerProfile') => {
    if (!customer) return
    setSelectedCustomerId(customer.id)
    setPaymentReturnPage(returnPage)
    setPaymentState({
      stage: 'form',
      amount: String(customer.balance),
      phone: customer.phone || '',
      idempotencyKey: window.crypto.randomUUID(),
      error: '',
    })
    setPage('requestPayment')
  }, [])

  const value = {
    user, authReady, authError, setAuthError, mutationError, setMutationError,
    page, setPage, language, setLanguage, t, customers: visibleCustomers, payments, sales,
    selectedCustomer, selectedCustomerId, setSelectedCustomerId, selectCustomer, saveCustomer, saveSale,
    paymentState, setPaymentState, paymentReturnPage, openPayment, sendMpesaRequest,
    getMpesaPaymentStatus, refreshLedger, sendReminders,
    signIn, register, signOut, saveShopSettings, notify, toast,
  }
  return <DukaProvider value={value}>{children}</DukaProvider>
}
