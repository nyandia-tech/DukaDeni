import { useState } from 'react'
import AuthLayout from '../components/AuthLayout'
import { Button, Field, Icon } from '../components/DukaUI'
import { useDuka } from '../context/useDuka'

export default function WelcomeSignInPage() {
  const { signIn, setPage, authReady, authError, setAuthError, t } = useDuka()
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setLoading(true)
    setAuthError('')
    try {
      await signIn({ phone, password })
    } catch (error) {
      setAuthError(error.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout>
      <div className="auth-heading">
        <span className="auth-icon"><Icon name="store" size={24} /></span>
        <p className="eyebrow">{t('WELCOME BACK')}</p>
        <h2>{t('Sign in to your shop')}</h2>
        <p>{t('Good to see you again. Let’s see how your shop is doing.')}</p>
      </div>
      {authError && <div className="form-alert" role="alert"><Icon name="alert" size={17} />{t(authError)}</div>}
      {!authReady && <p className="server-check"><span className="loading-dot" />{t('Checking your saved sign-in…')}</p>}
      <form className="auth-form" onSubmit={handleSubmit}>
        <Field label="Phone number"><div className="input-with-prefix"><span>+254</span><input type="tel" inputMode="tel" autoComplete="tel-national" placeholder="712 345 678" value={phone} onChange={(event) => setPhone(event.target.value)} required /></div></Field>
        <Field label="Password"><input type="password" autoComplete="current-password" placeholder={t('Enter your password')} value={password} onChange={(event) => setPassword(event.target.value)} required /></Field>
        <div className="auth-forgot"><span>{t('Keep your account safe')}</span><button type="button" onClick={() => setAuthError('Please ask your shop administrator to help reset your password.')}>{t('Forgot password?')}</button></div>
        <Button type="submit" className="auth-submit" disabled={loading}>{t(loading ? 'Signing in…' : 'Sign in')} {!loading && <Icon name="arrow" size={18} />}</Button>
      </form>
      <p className="auth-switch">{t('First time using DukaDeni?')} <button onClick={() => { setAuthError(''); setPage('createAccount') }}>{t('Create a shop account')}</button></p>
      <div className="auth-mpesa"><span className="mpesa-mark">M</span><span>{t('Simple records for every sale and repayment.')}</span></div>
    </AuthLayout>
  )
}
