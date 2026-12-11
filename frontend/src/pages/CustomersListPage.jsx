import { useMemo, useState } from 'react'
import { Avatar, Button, EmptyState, Icon, PageHeading, RiskBadge } from '../components/DukaUI'
import { formatMoney } from '../utils/formatMoney'
import { useDuka } from '../context/useDuka'

export default function CustomersListPage() {
  const { customers, setPage, selectCustomer, setSelectedCustomerId, t } = useDuka()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const filtered = useMemo(() => customers.filter((customer) => {
    const matchesQuery = `${customer.name} ${customer.phone}`.toLowerCase().includes(query.toLowerCase())
    return matchesQuery && (filter === 'all' || customer.risk === filter)
  }), [customers, query, filter])

  function addCustomer() {
    setSelectedCustomerId(null)
    setPage('editCustomer')
  }

  return <>
    <PageHeading eyebrow="YOUR PEOPLE" title="Customers" description="Keep an eye on the people who make your shop." action={<Button onClick={addCustomer}><Icon name="plus" size={18} />{t('Add customer')}</Button>} />
    <section className="panel customer-list-panel">
      <div className="list-toolbar"><div className="search-field"><Icon name="search" size={19} /><input placeholder={t('Search by name or phone number')} value={query} onChange={(event) => setQuery(event.target.value)} aria-label={t('Search customers')} /></div><label className="filter-select"><span>{t('Show:')}</span><select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">{t('Everyone')}</option><option value="new">{t('New')}</option><option value="reliable">{t('Reliable')}</option><option value="careful">{t('Be careful')}</option><option value="risky">{t('Risky')}</option></select><Icon name="down" size={15} /></label></div>
      {filtered.length ? <div className="table-scroll"><table className="data-table customer-data-table"><thead><tr><th>{t('CUSTOMER')}</th><th>{t('PHONE NUMBER')}</th><th>{t('AMOUNT OWED')}</th><th>{t('RELIABILITY')}</th><th></th></tr></thead><tbody>{filtered.map((customer) => <tr key={customer.id} onClick={() => selectCustomer(customer.id)}><td><span className="customer-cell"><Avatar customer={customer} /><span><strong>{customer.name}</strong>{customer.notes && <small>{customer.notes}</small>}</span></span></td><td className="phone-cell">{customer.phone}</td><td className="money-cell">{formatMoney(customer.balance)}</td><td><RiskBadge risk={customer.risk} /></td><td><button className="icon-button row-arrow" aria-label={t('View {{name}}', { name: customer.name })}><Icon name="arrow" size={17} /></button></td></tr>)}</tbody></table></div> : <EmptyState title={query ? 'No customers found' : 'No customers yet'} text={query ? 'Try another name or phone number.' : 'Add your first customer to get started.'} action={!query && <Button onClick={addCustomer}><Icon name="plus" size={17} />{t('Add your first customer')}</Button>} />}
    </section>
    <p className="table-footnote"><Icon name="check" size={14} /> {t('Risk labels use repayment history, current overdue debt and balance.')}</p>
  </>
}
