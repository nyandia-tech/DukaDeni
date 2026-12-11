import { useEffect, useState } from 'react'
import { Button, Icon, PageHeading } from '../components/DukaUI'
import { formatMoney } from '../utils/formatMoney'
import { useDuka } from '../context/useDuka'

function toMpesaPhone(value) {
  const digits = value.replace(/\D/g, '')
  if (/^254[17]\d{8}$/.test(digits)) return digits
  if (/^0[17]\d{8}$/.test(digits)) return `254${digits.slice(1)}`
  if (/^[17]\d{8}$/.test(digits)) return `254${digits}`
  return null
}

function localPhone(value) {
  const digits = value.replace(/\D/g, '')
  if (digits.startsWith('254')) return digits.slice(3)
  return digits.replace(/^0/, '')
}

export default function RequestPaymentPage() {
  const {
    selectedCustomer: customer,
    paymentState,
    setPaymentState,
    sendMpesaRequest,
    getMpesaPaymentStatus,
    refreshLedger,
    paymentReturnPage,
    setPage,
    t,
  } = useDuka()
  const [sending, setSending] = useState(false)
  const [statusError, setStatusError] = useState('')

  useEffect(() => {
    if (!paymentState.paymentId || !['initiating', 'pending'].includes(paymentState.paymentStatus)) return undefined
    let active = true
    let timer

    async function checkStatus() {
      try {
        const payment = await getMpesaPaymentStatus(paymentState.paymentId)
        if (!active) return
        setPaymentState((state) => ({
          ...state,
          paymentStatus: payment.status,
          paymentError: payment.resultDescription,
          receipt: payment.receipt,
          balanceAfter: payment.balanceAfter,
        }))
        setStatusError('')
        if (payment.status === 'confirmed' || payment.status === 'failed') {
          await refreshLedger()
          return
        }
      } catch (error) {
        if (active) setStatusError(error.message)
      }
      if (active) timer = window.setTimeout(checkStatus, 3000)
    }

    checkStatus()
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [
    paymentState.paymentId,
    paymentState.paymentStatus,
    getMpesaPaymentStatus,
    refreshLedger,
    setPaymentState,
  ])

  if (!customer) return <section className="panel empty-inline"><h2>{t('No customer selected')}</h2><p>{t('Choose a customer before requesting a payment.')}</p><Button onClick={() => setPage('customers')}>{t('Go to customers')}</Button></section>

  async function requestPayment() {
    const amount = Number(paymentState.amount)
    if (!Number.isInteger(amount) || amount < 1 || amount > customer.balance) {
      setPaymentState((state) => ({ ...state, error: 'Enter a whole-shilling amount up to the customer’s balance.' }))
      return
    }

    const phone = toMpesaPhone(paymentState.phone || customer.phone)
    if (!phone) {
      setPaymentState((state) => ({ ...state, error: 'Enter a valid Kenyan M-Pesa number, such as 0712 345 678.' }))
      return
    }

    setSending(true)
    setPaymentState((state) => ({ ...state, error: '' }))
    try {
      const response = await sendMpesaRequest({
        phone,
        amount,
        customerId: customer.id,
        idempotencyKey: paymentState.idempotencyKey,
      })
      setPaymentState((state) => ({
        ...state,
        stage: 'result',
        paymentId: response.paymentId,
        paymentStatus: response.paymentStatus,
        paymentError: response.paymentError || '',
        phone,
        customerMessage: response.CustomerMessage || 'Check the customer’s phone for the M-Pesa prompt.',
        checkoutRequestId: response.CheckoutRequestID || '',
        merchantRequestId: response.MerchantRequestID || '',
        error: '',
      }))
    } catch (error) {
      setPaymentState((state) => ({ ...state, error: error.message || 'Could not send the M-Pesa request. Please try again.' }))
    } finally {
      setSending(false)
    }
  }

  const hasPaymentResult = paymentState.stage === 'result'
  const paymentStatus = paymentState.paymentStatus
  const paymentTitle = paymentStatus === 'confirmed'
    ? 'Payment confirmed'
    : paymentStatus === 'failed'
      ? 'Payment not completed'
      : paymentStatus === 'unknown'
        ? 'Payment status needs checking'
        : 'Waiting for customer'

  return <>
    <button className="back-link page-back-link" onClick={() => setPage(paymentReturnPage)}><Icon name="back" size={17} /> {t('Back to {{page}}', { page: t(paymentReturnPage === 'customerProfile' ? 'customer' : 'payments') })}</button>
    <PageHeading eyebrow="M-PESA PAYMENT" title={hasPaymentResult ? paymentTitle : 'Request payment'} description="Send a secure M-Pesa prompt to the customer’s phone." />
    {!hasPaymentResult ? <section className="payment-layout">
      <article className="panel payment-form-card">
        <div className="payment-customer"><span className="payment-avatar"><Icon name="wallet" size={22} /></span><span><small>{t('PAYMENT FROM')}</small><strong>{customer.name}</strong><span>{customer.phone || t('Add their M-Pesa number below')}</span></span><RiskBadgeInline risk={customer.risk} t={t} /></div>
        <div className="payment-balance-row"><span>{t('Current balance')}</span><strong>{formatMoney(customer.balance)}</strong></div>
        <label className="form-field payment-amount-field">
          <span>{t('Customer’s M-Pesa phone number')}</span>
          <div className="input-with-prefix"><span>+254</span><input type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="712 345 678" value={localPhone(paymentState.phone || customer.phone || '')} onChange={(event) => setPaymentState((state) => ({ ...state, phone: event.target.value, error: '' }))} /></div>
        </label>
        <label className="form-field payment-amount-field"><span>{t('Amount to request')}</span><div className="money-input"><span>KES</span><input type="number" inputMode="numeric" min="1" max={customer.balance} step="1" value={paymentState.amount} onChange={(event) => setPaymentState((state) => ({ ...state, amount: event.target.value, error: '' }))} /></div></label>
        {paymentState.error && <p className="inline-error" role="alert"><Icon name="alert" size={15} />{t(paymentState.error)}</p>}
        <Button className="payment-submit" onClick={requestPayment} disabled={sending || customer.balance < 1}>
          <Icon name="wallet" size={18} />{t(sending ? 'Sending M-Pesa request…' : 'Send M-Pesa payment request to customer’s phone')}
        </Button>
        <p className="preview-disclaimer"><Icon name="check" size={15} /> {t('The customer will receive an M-Pesa prompt and enter their PIN on their phone.')}</p>
      </article>
      <aside className="payment-how-card"><span className="note-icon"><Icon name="message" size={20} /></span><h3>{t('How it works')}</h3><ol><li><span>1</span>{t('Send the request to the customer’s M-Pesa number.')}</li><li><span>2</span>{t('They enter their PIN on their phone.')}</li><li><span>3</span>{t('Keep this page open while they complete payment.')}</li></ol><small>{t('Only send a request after confirming the amount with your customer.')}</small></aside>
    </section> : <section className="panel payment-state-card">
      <span className={`payment-state-icon ${paymentStatus === 'confirmed' ? 'success-icon' : paymentStatus === 'failed' ? 'failure-icon' : 'waiting-icon'}`}><Icon name={paymentStatus === 'confirmed' ? 'check' : paymentStatus === 'failed' ? 'alert' : 'clock'} size={28} /></span>
      <p className="eyebrow">{t(paymentStatus === 'confirmed' ? 'M-PESA PAYMENT CONFIRMED' : paymentStatus === 'failed' ? 'M-PESA PAYMENT FAILED' : 'M-PESA REQUEST SENT')}</p>
      <h2>{t(paymentStatus === 'confirmed' ? 'Payment received from {{name}}' : paymentStatus === 'failed' ? 'Payment was not completed for {{name}}' : paymentStatus === 'unknown' ? 'Check payment history before retrying' : 'Waiting for {{name}}', { name: customer.name })}</h2>
      <p>{t(paymentStatus === 'confirmed' ? 'The customer balance has been updated.' : paymentStatus === 'failed' ? paymentState.paymentError || 'The customer did not complete the payment.' : paymentStatus === 'unknown' ? paymentState.paymentError || 'The request outcome is not confirmed. Do not send another request until you check payment history.' : paymentState.customerMessage || 'The customer should check their phone and enter their M-Pesa PIN to approve this payment.')}</p>
      {statusError && <p className="inline-error" role="alert">{t('Could not refresh payment status: {{error}}', { error: statusError })}</p>}
      <div className="waiting-amount"><span>{t('Requested amount')}</span><strong>{formatMoney(paymentState.amount)}</strong></div>
      <div className="receipt-details">
        <div><span>{t('Customer phone')}</span><strong>+{paymentState.phone}</strong></div>
        {paymentState.receipt && <div><span>{t('M-Pesa receipt')}</span><strong className="receipt-code">{paymentState.receipt}</strong></div>}
        {paymentState.merchantRequestId && <div><span>{t('Merchant request')}</span><strong className="receipt-code">{paymentState.merchantRequestId}</strong></div>}
        {paymentState.checkoutRequestId && <div><span>{t('Checkout request')}</span><strong className="receipt-code">{paymentState.checkoutRequestId}</strong></div>}
      </div>
      <Button variant="outline" onClick={() => setPage(paymentReturnPage)}>{t('Back to customer')}</Button>
    </section>}
  </>
}

function RiskBadgeInline({ risk, t }) {
  const labels = { new: 'New', reliable: 'Reliable', careful: 'Be careful', risky: 'Risky' }
  return <span className={`risk-badge risk-${risk}`}>{t(labels[risk] || 'New')}</span>
}
