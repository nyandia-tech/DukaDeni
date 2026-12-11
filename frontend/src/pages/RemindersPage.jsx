import { useMemo, useState } from 'react'
import { Avatar, Button, EmptyState, Icon, PageHeading, RiskBadge } from '../components/DukaUI'
import { formatMoney } from '../utils/formatMoney'
import { useDuka } from '../context/useDuka'

function reminderText(customer, language) {
  if (language === 'SW') return customer.risk === 'risky'
    ? `Habari ${customer.name}, naomba tukumbushane kuhusu deni lako la ${formatMoney(customer.balance)}. Tafadhali nijulishe utakapoweza kulipa. Asante.`
    : `Habari ${customer.name}, natumaini unaendelea vizuri. Nakukumbusha kwa upole kuhusu salio lako la ${formatMoney(customer.balance)}. Asante sana!`
  return customer.risk === 'risky'
    ? `Hello ${customer.name}, this is a polite reminder about your balance of ${formatMoney(customer.balance)}. Please let me know when you can make a payment. Thank you.`
    : `Hi ${customer.name}, hope you’re well! Just a gentle reminder about your balance of ${formatMoney(customer.balance)}. Pay when you can. Thank you!`
}

export default function RemindersPage() {
  const { customers, language, notify, sendReminders, setPage, t } = useDuka()
  const dueCustomers = useMemo(() => customers.filter((customer) => customer.balance > 0 && (customer.lateDays > 0 || customer.daysUntilDue === null || customer.daysUntilDue <= 7)), [customers])
  const [messages, setMessages] = useState({})
  const [sendingIds, setSendingIds] = useState([])
  const messageFor = (customer) => messages[customer.id]?.[language] ?? reminderText(customer, language)
  const send = async (targetCustomers) => {
    const targetIds = targetCustomers.map((customer) => customer.id)
    if (targetIds.some((id) => sendingIds.includes(id))) return
    setSendingIds((ids) => [...new Set([...ids, ...targetIds])])
    try {
      const result = await sendReminders(targetCustomers.map((customer) => ({
        name: customer.name,
        phone: customer.phone,
        message: messageFor(customer),
      })))
      if (result.failed.length) {
        const failureNames = result.failed.map((item) => `${item.name}: ${item.error}`).join('; ')
        notify(t('{{sent}} SMS sent; {{failed}} failed: {{details}}', {
          sent: result.sent,
          failed: result.failed.length,
          details: failureNames,
        }))
      } else {
        notify(t('{{count}} SMS sent successfully.', { count: result.sent }))
      }
    } catch (error) {
      notify(t('Could not send SMS: {{error}}', { error: error.message }))
    } finally {
      setSendingIds((ids) => ids.filter((id) => !targetIds.includes(id)))
    }
  }

  const lateCustomers = dueCustomers.filter((customer) => customer.lateDays > 0)
  const sendingLateReminder = lateCustomers.some((customer) => sendingIds.includes(customer.id))

  return <>
    <PageHeading eyebrow="A FRIENDLY NUDGE" title="Reminders" description="A kind reminder can help everyone stay on track." action={<Button variant="outline" onClick={() => send(lateCustomers)} disabled={sendingLateReminder || !lateCustomers.length}><Icon name="message" size={17} />{t('Send all late reminders')}</Button>} />
    <div className="reminder-tone-note"><span className="tone-note-icon"><Icon name="spark" size={18} /></span><span><strong>{t('Keep it friendly')}</strong><small>{t('Reliable customers get a gentle nudge. For overdue balances, stay firm but polite.')}</small></span></div>
    <section className="reminder-cards">
      {dueCustomers.map((customer) => {
        const isLate = customer.lateDays > 0
        return <article className="panel reminder-card" key={customer.id}>
          <div className="reminder-card-header"><Avatar customer={customer} /><div className="reminder-card-person"><strong>{customer.name}</strong><small>{customer.phone}</small></div><RiskBadge risk={customer.risk} /></div>
          <div className={`due-label ${isLate ? 'due-late' : 'due-soon'}`}><Icon name={isLate ? 'alert' : 'clock'} size={15} />{isLate ? t('{{days}} days overdue', { days: customer.lateDays }) : customer.daysUntilDue === null ? t('Payment date not set') : customer.daysUntilDue === 0 ? t('Due today') : t('Due soon')}</div>
          <label className="form-field"><span>{t('Message · {{language}}', { language: language === 'SW' ? t('Kiswahili') : t('English') })}</span><textarea rows="3" value={messageFor(customer)} onChange={(event) => setMessages((value) => ({ ...value, [customer.id]: { ...value[customer.id], [language]: event.target.value } }))} /></label>
          <div className="reminder-card-footer"><span>{t('Suggested tone:')} <strong>{t(customer.risk === 'reliable' ? 'Gentle' : 'Firm but polite')}</strong></span><Button variant="primary" onClick={() => send([customer])} disabled={sendingIds.includes(customer.id)}><Icon name="message" size={16} />{t(sendingIds.includes(customer.id) ? 'Sending…' : 'Send SMS')}</Button></div>
          <div className="reminder-balance">{t('Amount owed')} <strong>{formatMoney(customer.balance)}</strong></div>
        </article>
      })}
      {!dueCustomers.length && <div className="panel reminders-empty"><EmptyState title="No reminders needed" text="When a customer is due or late, you’ll find a friendly message here." action={<Button onClick={() => setPage('customers')}>{t('View customers')}</Button>} /></div>}
    </section>
    <div className="info-note"><Icon name="alert" size={17} /><span>{t('SMS reminders are sent to the customer’s saved phone number.')}</span></div>
  </>
}
