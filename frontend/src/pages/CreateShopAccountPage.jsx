import { useState } from 'react'
import AuthLayout from '../components/AuthLayout'
import { Button, Field, Icon } from '../components/DukaUI'
import { useDuka } from '../context/useDuka'

export default function CreateShopAccountPage() {
  const { register, setPage, authError, setAuthError, t } = useDuka()
  const [form, setForm] = useState({ shopName: '', ownerName: '', phone: '', location: '', password: '' })
  const [loading, setLoading] = useState(false)
  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))

  async function handleSubmit(event) {
    event.preventDefault()
    setLoading(true)
    setAuthError('')
    try {
      await register(form)
    } catch (error) {
      setAuthError(error.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout pageLabel="Create your shop account">
      <div className="auth-heading signup-heading">
        <button className="back-link" onClick={() => { setAuthError(''); setPage('welcome') }}><Icon name="back" size={16} /> {t('Back to sign in')}</button>
        <p className="eyebrow">{t('LET’S GET YOU STARTED')}</p>
        <h2>{t('Create your shop account')}</h2>
        <p>{t('Just a few details. Your shop records will be ready in a moment.')}</p>
      </div>
      {authError && <div className="form-alert" role="alert"><Icon name="alert" size={17} />{t(authError)}</div>}
      <form className="auth-form signup-form" onSubmit={handleSubmit}>
        <Field label="Shop name"><input autoComplete="organization" placeholder={t('e.g. Asha’s Corner Shop')} value={form.shopName} onChange={update('shopName')} required maxLength={120} /></Field>
        <Field label="Your name"><input autoComplete="name" placeholder={t('e.g. Asha Mwangi')} value={form.ownerName} onChange={update('ownerName')} required maxLength={120} /></Field>
        <Field label="Phone number"><div className="input-with-prefix"><span>+254</span><input type="tel" inputMode="tel" autoComplete="tel-national" placeholder="712 345 678" value={form.phone} onChange={update('phone')} required /></div></Field>
        <Field label="Shop location"><input autoComplete="street-address" placeholder={t('e.g. Gikomba Market, Nairobi')} value={form.location} onChange={update('location')} required maxLength={180} /></Field>
        <Field label="Create a password" hint="Use at least 8 characters."><input type="password" autoComplete="new-password" placeholder={t('Choose a password')} value={form.password} onChange={update('password')} required minLength={8} /></Field>
        <Button type="submit" className="auth-submit" disabled={loading}>{t(loading ? 'Creating account…' : 'Create my shop account')} {!loading && <Icon name="arrow" size={18} />}</Button>
      </form>
      <p className="auth-switch">{t('Already have an account?')} <button onClick={() => setPage('welcome')}>{t('Sign in')}</button></p>
    </AuthLayout>
  )
}
