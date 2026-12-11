import { Avatar, Button, EmptyState, Icon, PageHeading, RiskBadge } from '../components/DukaUI'
import { formatMoney } from '../utils/formatMoney'
import { useDuka } from '../context/useDuka'

function translateRiskReason(reason, t) {
  const lateMatch = reason.match(/^Usually pays (\d+) days late$/)
  if (lateMatch) return t('Usually pays {{days}} days late', { days: lateMatch[1] })
  const overdueMatch = reason.match(/^Now (\d+) days overdue$/)
  if (overdueMatch) return t('Now {{days}} days overdue', { days: overdueMatch[1] })
  return t(reason)
}

export default function CustomerProfilePage() {
  const { selectedCustomer: customer, setPage, setSelectedCustomerId, openPayment, t } = useDuka()
  if (!customer) return <EmptyState title="Customer not found" text="Choose a customer from your list to see their details." action={<Button onClick={() => setPage('customers')}>Go to customers</Button>} />
  const assessment = customer.riskAssessment
  const riskLevel = assessment.level

  return <>
    <button className="back-link page-back-link" onClick={() => setPage('customers')}><Icon name="back" size={17} /> {t('Back to customers')}</button>
    <PageHeading eyebrow="CUSTOMER PROFILE" title={customer.name} description="A clear picture of their balance and payment history." action={<Button variant="outline" onClick={() => setPage('editCustomer')}>Edit details</Button>} />
    <section className="profile-summary-grid">
      <article className="panel profile-person-card"><div className="profile-person-top"><Avatar customer={customer} size="avatar-large" /><span><strong>{customer.name}</strong><small>{customer.phone}</small></span><RiskBadge risk={riskLevel} /></div><div className="profile-balance"><small>{t('AMOUNT OWED')}</small><strong>{formatMoney(customer.balance)}</strong></div><div className="profile-actions"><Button onClick={() => { setSelectedCustomerId(customer.id); setPage('recordSale') }}><Icon name="plus" size={17} />{t('Add credit sale')}</Button><Button variant="outline" onClick={() => openPayment(customer)}><Icon name="wallet" size={17} />{t('Request payment')}</Button><Button variant="outline" onClick={() => setPage('reminders')}><Icon name="message" size={17} />{t('Send reminder')}</Button></div></article>
      <article className={`panel reliability-card reliability-${riskLevel}`}><span className="reliability-icon"><Icon name={riskLevel === 'risky' ? 'alert' : riskLevel === 'careful' ? 'clock' : riskLevel === 'new' ? 'spark' : 'check'} size={21} /></span><p className="eyebrow">{t('CUSTOMER RISK ASSESSMENT')}</p><h2>{assessment.score === null ? t('No score yet') : t('Risk score: {{score}}/100', { score: assessment.score })}</h2><ul className="risk-reasons">{assessment.reasons.map((reason) => <li key={reason}>{translateRiskReason(reason, t)}</li>)}</ul><div className="limit-box"><span>{t('Safe to give up to')}</span><strong>{formatMoney(assessment.limit)}</strong></div></article>
    </section>
    <article className="panel activity-panel">
      <div className="panel-heading"><div><h2>{t('Sales & payments')}</h2><p>{t('Every purchase and repayment in one place')}</p></div><Button variant="outline" onClick={() => { setSelectedCustomerId(customer.id); setPage('recordSale') }}><Icon name="plus" size={16} />{t('Record sale')}</Button></div>
      {customer.activity?.length ? <div className="activity-list">{customer.activity.map((item, index) => <div className="activity-item" key={`${item.text}-${index}`}><span className={`activity-icon activity-${item.type}`}><Icon name={item.type === 'payment' ? 'check' : 'receipt'} size={17} /></span><span className="activity-copy"><strong>{item.text}</strong><small>{t(item.date)}{item.dueDate ? ` · ${t('Due')} ${item.dueDate}` : ''}</small></span><strong className={`activity-amount ${item.type === 'payment' ? 'paid-amount' : ''}`}>{item.type === 'payment' ? '−' : ''}{formatMoney(Math.abs(item.amount))}</strong></div>)}</div> : <EmptyState title="No activity yet" text="Record a credit sale to start this customer’s history." action={<Button onClick={() => { setSelectedCustomerId(customer.id); setPage('recordSale') }}>{t('Record a credit sale')}</Button>} />}
    </article>
  </>
}
