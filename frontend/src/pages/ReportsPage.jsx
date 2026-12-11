import { useMemo } from 'react'
import { Button, EmptyState, Icon, PageHeading, RiskBadge } from '../components/DukaUI'
import { formatMoney } from '../utils/formatMoney'
import { getRecentWeekTotals } from '../utils/ledgerStats'
import { useDuka } from '../context/useDuka'

export default function ReportsPage() {
  const { customers, payments, sales, notify, language, t } = useDuka()
  const confirmedPayments = useMemo(() => payments.filter((payment) => !payment.status || payment.status === 'confirmed'), [payments])
  const totalOwed = customers.reduce((sum, customer) => sum + customer.balance, 0)
  const lateCustomers = useMemo(() => [...customers].filter((customer) => customer.lateDays > 0).sort((a, b) => b.lateDays - a.lateDays), [customers])
  const topPayers = useMemo(() => [...customers].filter((customer) => customer.activity.some((item) => item.type === 'payment')).sort((a, b) => b.activity.filter((item) => item.type === 'payment').length - a.activity.filter((item) => item.type === 'payment').length).slice(0, 5), [customers])
  const locale = language === 'SW' ? 'sw-KE' : 'en-KE'
  const riskLabels = { new: 'New', reliable: 'Reliable', careful: 'Be careful', risky: 'Risky' }
  const weeklySales = getRecentWeekTotals(sales, locale)
  const weeklyPayments = getRecentWeekTotals(confirmedPayments, locale)
  const maxWeeklySales = Math.max(...weeklySales.map((week) => week.amount), 0)
  const maxWeeklyPayments = Math.max(...weeklyPayments.map((week) => week.amount), 0)

  function exportReport() {
    const content = [
      [t('DukaDeni shop summary'), ''],
      [t('Total currently owed'), totalOwed],
      [t('Total payments recorded'), confirmedPayments.reduce((sum, payment) => sum + payment.amount, 0)],
      [t('Customer'), t('Phone number'), t('Balance'), t('Reliability')],
      ...customers.map((customer) => [customer.name, customer.phone, customer.balance, t(riskLabels[customer.risk] || 'New')]),
    ].map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'dukadeni-shop-summary.csv'
    link.click()
    URL.revokeObjectURL(url)
    notify('Your shop summary was downloaded.')
  }

  return <>
    <PageHeading eyebrow="A CLEAR PICTURE" title="Reports" description="Simple numbers to help you see how your shop is doing." action={<Button variant="outline" onClick={exportReport}><Icon name="download" size={17} />{t('Download summary')}</Button>} />
    <section className="report-metrics"><article className="panel report-total-card"><span className="report-card-icon"><Icon name="wallet" size={20} /></span><small>{t('MONEY OWED NOW')}</small><strong>{formatMoney(totalOwed)}</strong><span>{t('Across {{count}} customers', { count: customers.length })}</span></article><article className="panel report-total-card"><span className="report-card-icon report-card-purple"><Icon name="chart" size={20} /></span><small>{t('MONEY COLLECTED')}</small><strong>{formatMoney(confirmedPayments.reduce((sum, payment) => sum + payment.amount, 0))}</strong><span>{t('{{count}} repayments recorded', { count: confirmedPayments.length })}</span></article><article className="panel report-total-card"><span className="report-card-icon report-card-amber"><Icon name="receipt" size={20} /></span><small>{t('CREDIT SALES')}</small><strong>{sales.length}</strong><span>{t('New sales recorded')}</span></article></section>
    <section className="report-charts-grid"><article className="panel report-chart-panel"><div className="panel-heading"><div><h2>{t('Credit sales by week')}</h2><p>{t('Sales recorded over the last four weeks')}</p></div><span className="report-period">{t('Last 4 weeks')}</span></div>{maxWeeklySales ? <div className="report-chart"><div className="report-axis"><span>{formatMoney(maxWeeklySales)}</span><span>{formatMoney(Math.round(maxWeeklySales * .66))}</span><span>{formatMoney(Math.round(maxWeeklySales * .33))}</span><span>KES 0</span></div><div className="report-chart-content"><div className="report-chart-lines"><i /><i /><i /><i /></div><div className="report-chart-bars">{weeklySales.map((week) => <span key={week.label} title={`${week.label}: ${formatMoney(week.amount)}`} style={{ height: `${Math.max(4, week.amount / maxWeeklySales * 100)}%` }} />)}</div><div className="report-chart-labels">{weeklySales.map((week) => <span key={week.label}>{t(week.label)}</span>)}</div></div></div> : <div className="report-chart-empty">{t('Credit sales will appear here after you record them.')}</div>}</article><article className="panel report-chart-panel collected-chart"><div className="panel-heading"><div><h2>{t('Money collected')}</h2><p>{t('Payments received over four weeks')}</p></div><span className="trend-label"><Icon name="chart" size={15} /> {formatMoney(payments.reduce((sum, payment) => sum + payment.amount, 0))}</span></div>{maxWeeklyPayments ? <><div className="collection-bars">{weeklyPayments.map((week) => <span key={week.label} className={week.amount === maxWeeklyPayments ? 'highlight' : ''} title={`${week.label}: ${formatMoney(week.amount)}`} style={{ height: `${Math.max(4, week.amount / maxWeeklyPayments * 100)}%` }} />)}</div><div className="collection-labels">{weeklyPayments.map((week) => <span key={week.label}>{t(week.label)}</span>)}</div></> : <div className="report-chart-empty">{t('Repayments will appear here when you record them.')}</div>}</article></section>
    <section className="reports-tables-grid"><article className="panel"><div className="panel-heading"><div><h2>{t('Customers paying well')}</h2><p>{t('People with a good payment history')}</p></div></div>{topPayers.length ? <div className="report-customer-list">{topPayers.map((customer) => <div key={customer.id} className="report-customer-row"><span className="rank-number">{String(topPayers.indexOf(customer) + 1).padStart(2, '0')}</span><span className="report-customer-name"><strong>{customer.name}</strong><small>{t('{{count}} payments recorded', { count: customer.activity.filter((item) => item.type === 'payment').length })}</small></span><RiskBadge risk={customer.risk} /></div>)}</div> : <EmptyState title="No customers to report" text="Add a customer to get started." />}</article><article className="panel"><div className="panel-heading"><div><h2>{t('Most overdue')}</h2><p>{t('May need a kind reminder')}</p></div></div>{lateCustomers.length ? <div className="report-customer-list">{lateCustomers.slice(0, 5).map((customer) => <div key={customer.id} className="report-customer-row"><span className="overdue-dot"><Icon name="clock" size={15} /></span><span className="report-customer-name"><strong>{customer.name}</strong><small>{t('{{days}} days late', { days: customer.lateDays })}</small></span><strong className="money-cell">{formatMoney(customer.balance)}</strong></div>)}</div> : <EmptyState title="No one is overdue" text="Everyone is up to date. Nice work!" />}</article></section>
    <div className="info-note"><Icon name="alert" size={17} /><span>{t('Charts show a simple picture of the records currently saved in this browser.')}</span></div>
  </>
}
