import { useEffect, useMemo, useState } from 'react'
import { Avatar, Button, EmptyState, Icon, PageHeading } from '../components/DukaUI'
import { formatMoney } from '../utils/formatMoney'
import { getPaymentsInPeriod } from '../utils/ledgerStats'
import { useDuka } from '../context/useDuka'

export default function PaymentsHistoryPage() {
  const { payments, customers, refreshLedger, setMutationError, setPage, selectCustomer, t } = useDuka()
  const [period, setPeriod] = useState('week')
  const filtered = useMemo(() => getPaymentsInPeriod(payments, period), [payments, period])
  const collected = filtered
    .filter((payment) => !payment.status || payment.status === 'confirmed')
    .reduce((sum, payment) => sum + payment.amount, 0)
  const hasPendingRequests = payments.some((payment) => ['initiating', 'pending'].includes(payment.status))

  useEffect(() => {
    let active = true
    refreshLedger().catch((error) => {
      if (active) setMutationError(error.message)
    })
    return () => { active = false }
  }, [refreshLedger, setMutationError])

  useEffect(() => {
    if (!hasPendingRequests) return undefined
    let active = true
    let timer
    const poll = async () => {
      try {
        await refreshLedger()
      } catch (error) {
        if (active) setMutationError(error.message)
      } finally {
        if (active) timer = window.setTimeout(poll, 5000)
      }
    }
    timer = window.setTimeout(poll, 5000)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [hasPendingRequests, refreshLedger, setMutationError])

  return <>
    <PageHeading eyebrow="MONEY RECEIVED" title="Payments" description="Only confirmed repayments reduce customer balances." action={<Button variant="outline" onClick={() => setPage('reports')}><Icon name="chart" size={17} />{t('View reports')}</Button>} />
    <section className="payments-overview"><div><span className="payments-overview-icon"><Icon name="wallet" size={21} /></span><span><small>{t(period === 'today' ? 'COLLECTED TODAY' : period === 'week' ? 'COLLECTED THIS WEEK' : 'COLLECTED THIS MONTH')}</small><strong>{formatMoney(collected)}</strong></span></div><div className="period-tabs" aria-label={t('Filter payments')}>{[{ key: 'today', label: 'Today' }, { key: 'week', label: 'This week' }, { key: 'month', label: 'This month' }].map((item) => <button key={item.key} className={period === item.key ? 'active' : ''} onClick={() => setPeriod(item.key)}>{t(item.label)}</button>)}</div></section>
    <section className="panel payments-list-panel">
      <div className="panel-heading"><div><h2>{t('Payment history')}</h2><p>{t('{{count}} payment requests in this period', { count: filtered.length })}</p></div><Button variant="outline" onClick={() => setPage('requestPayment')}><Icon name="plus" size={17} />{t('Request a payment')}</Button></div>
      {filtered.length ? <div className="table-scroll"><table className="data-table payment-table"><thead><tr><th>{t('CUSTOMER')}</th><th>{t('DATE')}</th><th>{t('AMOUNT')}</th><th>{t('STATUS')}</th><th>{t('BALANCE AFTER')}</th><th>{t('M-PESA RECEIPT')}</th></tr></thead><tbody>{filtered.map((payment) => {
        const customer = customers.find((item) => item.id === payment.customerId)
        const status = payment.status || 'confirmed'
        return <tr key={payment.id}><td><button className="customer-cell customer-cell-button" onClick={() => customer && selectCustomer(customer.id)}><Avatar customer={customer || { name: payment.customerName, color: 'mint' }} /><span><strong>{payment.customerName}</strong></span></button></td><td className="date-cell">{payment.date}</td><td className={`money-cell ${status === 'confirmed' ? 'paid-amount' : ''}`}>{formatMoney(payment.amount)}</td><td><span className={`payment-status payment-status-${status}`}>{t(status === 'confirmed' ? 'Confirmed' : status === 'failed' ? 'Failed' : status === 'unknown' ? 'Needs review' : status === 'initiating' ? 'Starting' : 'Pending')}</span></td><td>{payment.debt == null ? '—' : formatMoney(payment.debt)}</td><td><span className="receipt-code">{payment.receipt || t('Not received')}</span></td></tr>
      })}</tbody></table></div> : <EmptyState title="No payments yet" text="Payments will show here when customers pay what they owe." action={<Button onClick={() => setPage('customers')}>{t('View customers')}</Button>} />}
    </section>
    <div className="info-note"><Icon name="alert" size={17} /><span>{t('Only confirmed M-Pesa payments reduce customer balances. Pending and failed requests are shown for tracking.')}</span></div>
  </>
}
