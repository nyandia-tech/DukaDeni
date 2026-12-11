import { useState } from 'react'
import { Button, Field, Icon, PageHeading } from '../components/DukaUI'
import { useDuka } from '../context/useDuka'

export default function MoreSettingsPage() {
  const { user, language, setLanguage, saveShopSettings, signOut, setMutationError, t } = useDuka()
  const [form, setForm] = useState(() => ({ shopName: user?.shopName || '', ownerName: user?.ownerName || '', location: user?.location || '', mpesaNumber: user?.mpesaNumber || '' }))
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const update = (key) => (event) => {
    setSaved(false)
    setForm((value) => ({ ...value, [key]: event.target.value }))
  }

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setMutationError('')
    try {
      await saveShopSettings(form)
      setSaved(true)
    } catch {
      // The shared app shell displays the server error.
    } finally {
      setSaving(false)
    }
  }

  async function handleSignOut() {
    try {
      await signOut()
    } catch (error) {
      setMutationError(error.message)
    }
  }

  return <>
    <PageHeading eyebrow="YOUR SHOP, YOUR WAY" title="More & settings" description="Keep your shop details up to date and choose how DukaDeni looks." />
    <div className="settings-layout">
      <nav className="settings-nav"><a className="settings-nav-active" href="#shop-details"><Icon name="store" size={18} />{t('Shop details')}</a><a href="#language-settings"><Icon name="grid" size={18} />{t('Language')}</a><a href="#mpesa-settings"><Icon name="wallet" size={18} />{t('M-Pesa number')}</a><a href="#account-settings"><Icon name="users" size={18} />{t('Your account')}</a></nav>
      <div className="settings-content">
        <form className="panel settings-card" id="shop-details" onSubmit={save}>
          <div className="settings-card-heading"><span className="settings-card-icon"><Icon name="store" size={19} /></span><div><h2>{t('Shop details')}</h2><p>{t('These details are saved to your shop account.')}</p></div></div>
          <div className="settings-fields"><Field label="Shop name"><input value={form.shopName} onChange={update('shopName')} required maxLength={120} /></Field><Field label="Owner name"><input value={form.ownerName} onChange={update('ownerName')} required maxLength={120} /></Field><Field label="Shop location"><input value={form.location} onChange={update('location')} required maxLength={180} /></Field></div>
          <div className="form-actions"><span className="settings-save-status">{saved && <><Icon name="check" size={16} />{t('Saved to your account')}</>}</span><Button type="submit" disabled={saving}>{t(saving ? 'Saving…' : 'Save shop details')}</Button></div>
        </form>
        <section className="panel settings-card" id="language-settings"><div className="settings-card-heading"><span className="settings-card-icon settings-icon-purple"><Icon name="grid" size={19} /></span><div><h2>{t('Language')}</h2><p>{t('Choose the language you’re most comfortable with.')}</p></div></div><div className="language-options"><button className={language === 'EN' ? 'selected' : ''} onClick={() => setLanguage('EN')}><span><strong>{t('English')}</strong><small>{t('Use English across DukaDeni')}</small></span>{language === 'EN' && <Icon name="check" size={18} />}</button><button className={language === 'SW' ? 'selected' : ''} onClick={() => setLanguage('SW')}><span><strong>{t('Kiswahili')}</strong><small>{t('Use Kiswahili across DukaDeni')}</small></span>{language === 'SW' && <Icon name="check" size={18} />}</button></div><div className="info-note"><Icon name="alert" size={16} /><span>{t('Your language choice is saved and used across DukaDeni.')}</span></div></section>
        <form className="panel settings-card" id="mpesa-settings" onSubmit={save}><div className="settings-card-heading"><span className="settings-card-icon settings-icon-green"><Icon name="wallet" size={19} /></span><div><h2>{t('M-Pesa number')}</h2><p>{t('The number your shop uses to receive payments.')}</p></div></div><Field label="Shop’s M-Pesa phone number"><div className="input-with-prefix"><span>+254</span><input type="tel" inputMode="tel" placeholder="712 345 678" value={form.mpesaNumber.replace('+254', '')} onChange={(event) => { setSaved(false); const digits = event.target.value.replace(/\D/g, '').replace(/^0/, ''); setForm((value) => ({ ...value, mpesaNumber: `+254${digits}` })) }} required /></div></Field><p className="form-hint">{t('This number is saved to your shop account for reference.')}</p><div className="form-actions"><span /><Button type="submit" disabled={saving}>{t(saving ? 'Saving…' : 'Save M-Pesa number')}</Button></div></form>
        <section className="panel settings-card account-settings-card" id="account-settings"><div className="settings-card-heading"><span className="settings-card-icon settings-icon-amber"><Icon name="users" size={19} /></span><div><h2>{t('Your account')}</h2><p>{t('Signed in with')} <strong>{user?.phone}</strong></p></div></div><Button variant="outline" onClick={handleSignOut}><Icon name="logout" size={17} />{t('Sign out of DukaDeni')}</Button></section>
      </div>
    </div>
  </>
}
