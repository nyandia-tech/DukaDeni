import { useState } from 'react'
import { Button, Field, Icon, PageHeading } from '../components/DukaUI'
import { formatMoney } from '../utils/formatMoney'
import { useDuka } from '../context/useDuka'

export default function RecordCreditSalePage() {
  const { customers, selectedCustomerId, setSelectedCustomerId, saveSale, setMutationError, setPage, t } = useDuka()
  const [items, setItems] = useState('')
  const [amount, setAmount] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [saving, setSaving] = useState(false)
  const customer = customers.find((item) => item.id === selectedCustomerId)
  const numericAmount = Number(amount) || 0
  const remainingLimit = customer ? Math.max(customer.creditLimit - customer.balance, 0) : 0
  const overLimit = Boolean(customer && numericAmount > remainingLimit)
  const risky = customer?.risk === 'risky'

  async function handleSubmit(event) {
    event.preventDefault()
    if (!customer || numericAmount <= 0) return
    setSaving(true)
    setMutationError('')
    try {
      await saveSale({ customerId: customer.id, items: items.trim(), amount: numericAmount, dueDate })
    } catch (error) {
      setMutationError(error.message)
    } finally {
      setSaving(false)
    }
  }

  return <>
    <PageHeading eyebrow="NEW CREDIT" title="Record a credit sale" description="Write it down now, so everyone remembers it later." />
    {!customers.length ? <section className="panel empty-inline"><span className="empty-icon"><Icon name="users" /></span><h2>{t('Add a customer first')}</h2><p>{t('Every credit sale needs a customer to keep the record clear.')}</p><Button onClick={() => { setPage('editCustomer') }}>{t('Add customer')}</Button></section> : <form className="sale-layout" onSubmit={handleSubmit}>
      <div className="panel sale-form-card">
        <div className="form-section-title"><span>01</span><div><h2>{t('Who is buying?')}</h2><p>{t('Choose the customer you know.')}</p></div></div>
        <Field label="Customer"><select value={customer?.id || ''} onChange={(event) => setSelectedCustomerId(event.target.value)} required><option value="" disabled>{t('Choose a customer')}</option>{customers.map((item) => <option key={item.id} value={item.id}>{item.name} · {t('owes {{amount}}', { amount: formatMoney(item.balance) })}</option>)}</select></Field>
        {customer && <div className="selected-customer-hint"><Icon name="check" size={16} /><span><strong>{customer.name}</strong><small>{t('Current balance: {{amount}}', { amount: formatMoney(customer.balance) })}</small></span><button type="button" onClick={() => setPage('customerProfile')}>{t('View profile')}</button></div>}
        <div className="form-section-title form-section-spaced"><span>02</span><div><h2>{t('What did they take?')}</h2><p>{t('Add a short description and amount.')}</p></div></div>
        <Field label="Items bought"><input placeholder={t('e.g. 2 kg rice, cooking oil')} value={items} onChange={(event) => setItems(event.target.value)} required maxLength={240} /></Field>
        <Field label="Total amount (KES)"><div className="money-input"><span>KES</span><input type="number" inputMode="decimal" min="1" step="1" placeholder="0" value={amount} onChange={(event) => setAmount(event.target.value)} required /></div></Field>
        <Field label="Promise to pay by"><input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} required min={new Date().toISOString().slice(0, 10)} /></Field>
        {customer && (risky || overLimit) && <div className="warning-box"><Icon name="alert" size={19} /><div><strong>{t(risky ? 'A gentle reminder to be careful' : 'This is above the suggested limit')}</strong><p>{risky ? t('{{name}} has been late before. Consider asking for some payment first.', { name: customer.name }) : t('The suggested limit is {{limit}}. Their available limit is {{remaining}}.', { limit: formatMoney(customer.creditLimit), remaining: formatMoney(remainingLimit) })} {t('You can still decide what works for your shop.')}</p></div></div>}
        <div className="form-actions"><Button type="button" variant="outline" onClick={() => setPage('home')}>{t('Cancel')}</Button><Button type="submit" disabled={!customer || numericAmount <= 0 || saving}><Icon name="check" size={17} />{t(saving ? 'Saving…' : 'Save credit sale')}</Button></div>
      </div>
      <aside className="sale-side-note"><span className="note-icon"><Icon name="spark" size={20} /></span><h3>{t('A clear record helps everyone')}</h3><p>{t('Your customer can see what they took and when they promised to pay. It’s a simple way to keep trust strong.')}</p><div className="side-note-divider" /><small>{t('Good to know')}</small><p>{t('Credit limits are suggestions, not rules. You know your customers best.')}</p></aside>
    </form>}
  </>
}
