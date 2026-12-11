import { Avatar, Button, EmptyState, Icon, PageHeading, RiskBadge } from '../components/DukaUI'
import { formatMoney } from '../utils/formatMoney'
import { getConfirmedPaymentsInPeriod, getRecentDayTotals } from '../utils/ledgerStats'
import { useDuka } from '../context/useDuka'

function MetricCard({ label, value, note, icon, tone }) {
  const { t } = useDuka()
  return <article className={`metric-card metric-${tone}`}><span className="metric-icon"><Icon name={icon} size={19} /></span><span className="metric-label">{t(label)}</span><strong>{value}</strong><small>{t(note)}</small></article>
}

export default function HomeDashboardPage() {
  const { customers, payments, user, selectCustomer, setPage, language, t } = useDuka()
  const totalOwed = customers.reduce((sum, customer) => sum + customer.balance, 0)
  const lateCustomers = customers.filter((customer) => customer.lateDays > 0 && customer.balance > 0)
  const owingCustomers = customers.filter((customer) => customer.balance > 0)
  const recentPayments = getConfirmedPaymentsInPeriod(payments, 'week')
  const collected = recentPayments.reduce((sum, payment) => sum + payment.amount, 0)
  const repaymentDays = getRecentDayTotals(payments, language === 'SW' ? 'sw-KE' : 'en-KE')
  const maxDailyPayment = Math.max(...repaymentDays.map((day) => day.amount), 0)
  const topCustomers = [...owingCustomers].sort((a, b) => b.balance - a.balance).slice(0, 5)

  return <>
    <PageHeading eyebrow="SHOP OVERVIEW" title="Your shop at a glance" description={t('Here’s how {{shopName}} is doing today.', { shopName: user?.shopName || t('your shop') })} action={<Button className="desktop-heading-action" onClick={() => setPage('recordSale')}><Icon name="plus" size={18} />{t('Record credit sale')}</Button>} />
    <section className="metrics-grid">
      <MetricCard label="Total owed to you" value={formatMoney(totalOwed)} note="Across all customers" icon="wallet" tone="green" />
      <MetricCard label="Collected this week" value={formatMoney(collected)} note="Keep it up!" icon="chart" tone="lavender" />
      <MetricCard label="Customers late" value={lateCustomers.length} note="May need a reminder" icon="clock" tone="amber" />
      <MetricCard label="Customers owing" value={owingCustomers.length} note="With an open balance" icon="users" tone="blue" />
    </section>
    <section className="dashboard-main-grid">
      <article className="panel repayment-panel">
        <div className="panel-heading"><div><h2>{t('Money collected')}</h2><p>{t('Your repayments over the last 7 days')}</p></div><button className="period-select" onClick={() => setPage('reports')}>{t('This week')} <Icon name="down" size={15} /></button></div>
        <div className={`chart-area ${maxDailyPayment ? '' : 'chart-empty'}`} role="img" aria-label={t('Bar chart showing recent repayments')}>
          {maxDailyPayment ? <><div className="chart-grid-lines"><i /><i /><i /><i /></div><div className="chart-bars">{repaymentDays.map((day) => <div className="chart-day" key={day.label}><span className={`chart-bar ${day.amount === maxDailyPayment ? 'chart-bar-highlight' : ''}`} style={{ height: `${Math.max(7, day.amount / maxDailyPayment * 88)}%` }} title={formatMoney(day.amount)} /><small>{t(day.label)}</small></div>)}</div></> : <p className="empty-chart-note">{t('Repayments will show here when you record them.')}</p>}
        </div>
        <div className="chart-footer"><span><i className="chart-legend-dot" /> {t('Daily repayments')}</span><strong>{formatMoney(collected)} <small>{t('total')}</small></strong></div>
      </article>
      <article className="panel reminders-preview">
        <div className="panel-heading"><div><h2>{t('Remind today')}</h2><p>{t('A friendly nudge can help')}</p></div><button className="text-link" onClick={() => setPage('reminders')}>{t('See all')} <Icon name="arrow" size={15} /></button></div>
        {lateCustomers.slice(0, 3).map((customer) => <button className="reminder-row" key={customer.id} onClick={() => selectCustomer(customer.id)}><Avatar customer={customer} /><span className="reminder-name"><strong>{customer.name}</strong><small>{t('{{days}} days late', { days: customer.lateDays })}</small></span><strong className="reminder-amount">{formatMoney(customer.balance)}</strong><Icon name="arrow" size={16} /></button>)}
        {lateCustomers.length === 0 && <EmptyState title="All caught up!" text="No customers need a reminder today." />}
      </article>
    </section>
    <article className="panel customer-summary-panel">
      <div className="panel-heading"><div><h2>{t('Customers who owe the most')}</h2><p>{t('Your top balances, all in one place')}</p></div><button className="text-link" onClick={() => setPage('customers')}>{t('All customers')} <Icon name="arrow" size={15} /></button></div>
      {topCustomers.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>{t('CUSTOMER')}</th><th>{t('RELIABILITY')}</th><th>{t('AMOUNT OWED')}</th><th></th></tr></thead><tbody>{topCustomers.map((customer) => <tr key={customer.id} onClick={() => selectCustomer(customer.id)}><td><span className="customer-cell"><Avatar customer={customer} /><span><strong>{customer.name}</strong><small>{customer.phone}</small></span></span></td><td><RiskBadge risk={customer.risk} /></td><td className="money-cell">{formatMoney(customer.balance)}</td><td><button className="icon-button row-arrow" aria-label={t('View {{name}}', { name: customer.name })}><Icon name="arrow" size={17} /></button></td></tr>)}</tbody></table></div> : <EmptyState title="No customers owing yet" text="Record a credit sale to start keeping track." action={<Button onClick={() => setPage('recordSale')}>{t('Record a credit sale')}</Button>} />}
    </article>
  </>
}
