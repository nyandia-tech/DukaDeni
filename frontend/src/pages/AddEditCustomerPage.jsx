import { useState } from 'react'
import { Button, Field, Icon, PageHeading } from '../components/DukaUI'
import { useDuka } from '../context/useDuka'

export default function AddEditCustomerPage() {
  const { customers, selectedCustomerId, saveCustomer, setMutationError, setPage, t } = useDuka()
  const editing = customers.find((customer) => customer.id === selectedCustomerId)
  const [form, setForm] = useState(() => editing ? { name: editing.name, phone: editing.phone.replace('+254', ''), notes: editing.notes || '' } : { name: '', phone: '', notes: '' })
  const update = (key) => (event) => setForm((value) => ({ ...value, [key]: event.target.value }))

  async function handleSubmit(event) {
    event.preventDefault()
    setMutationError('')
    try {
      await saveCustomer({ ...form, phone: form.phone.trim().startsWith('+254') ? form.phone.trim() : `+254${form.phone.trim().replace(/^0/, '')}`, ...(editing ? { id: editing.id } : {}) })
      if (editing) setPage('customerProfile')
      else setPage('customers')
    } catch (error) {
      setMutationError(error.message)
    }
  }

  return <>
    <button className="back-link page-back-link" onClick={() => setPage(editing ? 'customerProfile' : 'customers')}><Icon name="back" size={17} /> {t('Back to {{page}}', { page: t(editing ? 'customer' : 'customers') })}</button>
    <PageHeading eyebrow="CUSTOMER DETAILS" title={editing ? 'Edit customer' : 'Add a customer'} description={editing ? 'Keep their details up to date.' : 'Add someone you know and trust to keep track of their credit.'} />
    <form className="panel edit-customer-form" onSubmit={handleSubmit}>
      <div className="form-grid">
        <Field label="Customer’s full name"><input autoFocus placeholder={t('e.g. Mary Wanjiku')} value={form.name} onChange={update('name')} required maxLength={120} /></Field>
        <Field label="Phone number" hint="Use the number they have on M-Pesa."><div className="input-with-prefix"><span>+254</span><input type="tel" inputMode="tel" placeholder="712 345 678" value={form.phone} onChange={update('phone')} required /></div></Field>
        <Field label="Notes (optional)" hint="A little reminder to help you remember them."><textarea rows="4" placeholder={t('e.g. Works at the market, neighbour…')} value={form.notes} onChange={update('notes')} maxLength={500} /></Field>
      </div>
      <div className="form-actions"><Button type="button" variant="outline" onClick={() => setPage(editing ? 'customerProfile' : 'customers')}>{t('Cancel')}</Button><Button type="submit"><Icon name="check" size={17} />{t(editing ? 'Save changes' : 'Add customer')}</Button></div>
    </form>
  </>
}
