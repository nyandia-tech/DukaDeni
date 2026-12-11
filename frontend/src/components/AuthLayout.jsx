import { Icon } from './DukaUI'
import { useDuka } from '../context/useDuka'

export default function AuthLayout({ children, pageLabel = 'DukaDeni shop credit tracker' }) {
  const { language, setLanguage, t } = useDuka()
  return (
    <main className="auth-page">
      <section className="auth-story">
        <div className="auth-brand"><span className="brand-mark"><Icon name="store" size={24} /></span><strong>DukaDeni</strong></div>
        <div className="auth-story-copy">
          <span className="auth-kicker"><Icon name="spark" size={15} /> {t('A simpler way to keep track')}</span>
          <h1>{t('Good business')}<br />{t('starts with trust.')}</h1>
          <p>{t('Keep every sale, repayment and customer promise in one safe place. Spend less time searching your notebook and more time serving your customers.')}</p>
          <div className="auth-story-note"><span className="note-check"><Icon name="check" size={15} /></span><span><strong>{t('Clear records. Strong relationships.')}</strong><small>{t('Made for the people behind Kenya’s neighbourhood shops.')}</small></span></div>
        </div>
        <div className="auth-story-footer">{t('BUILT FOR YOUR SHOP, WHEREVER BUSINESS TAKES YOU')}</div>
      </section>
      <section className="auth-form-side">
        <div className="auth-form-top"><span>{t(pageLabel)}</span><div className="auth-language" aria-label={t('Choose language')}><button type="button" className={language === 'EN' ? 'selected' : ''} aria-pressed={language === 'EN'} onClick={() => setLanguage('EN')}>EN</button><span>/</span><button type="button" className={language === 'SW' ? 'selected' : ''} aria-pressed={language === 'SW'} onClick={() => setLanguage('SW')}>SW</button></div></div>
        <div className="auth-form-wrap">{children}</div>
        <p className="auth-privacy"><Icon name="check" size={14} /> {t('Your shop details stay private and secure.')}</p>
      </section>
    </main>
  )
}
