import { useDuka } from '../context/useDuka'
import { Avatar, Button, Icon } from './DukaUI'

const navigation = [
  { label: 'Dashboard', page: 'home', icon: 'home' },
  { label: 'Customers', page: 'customers', icon: 'users' },
  { label: 'Record credit sale', page: 'recordSale', icon: 'receipt' },
  { label: 'Payments', page: 'payments', icon: 'wallet' },
  { label: 'Reminders', page: 'reminders', icon: 'bell' },
  { label: 'Scan notebook', page: 'scanNotebook', icon: 'camera' },
  { label: 'Ask a question', page: 'askQuestion', icon: 'spark' },
  { label: 'Reports', page: 'reports', icon: 'chart' },
  { label: 'More / Settings', page: 'settings', icon: 'settings' },
]

const bottomNavigation = [
  { label: 'Home', page: 'home', icon: 'home' },
  { label: 'Customers', page: 'customers', icon: 'users' },
  { label: 'Sales', page: 'recordSale', icon: 'receipt' },
  { label: 'Payments', page: 'payments', icon: 'wallet' },
  { label: 'More', page: 'settings', icon: 'grid' },
]

function isActive(navPage, currentPage) {
  if (navPage === 'customers') return ['customers', 'editCustomer', 'customerProfile'].includes(currentPage)
  if (navPage === 'payments') return currentPage === 'payments' || currentPage === 'requestPayment'
  if (navPage === 'recordSale') return currentPage === 'recordSale'
  if (navPage === 'settings') return currentPage === 'settings'
  return navPage === currentPage
}

function NavItem({ item, mobile = false }) {
  const { page, setPage, t } = useDuka()
  return (
    <button className={`${mobile ? 'mobile-nav-item' : 'side-nav-item'} ${isActive(item.page, page) ? 'active' : ''}`} onClick={() => setPage(item.page)}>
      <Icon name={item.icon} size={19} />
      <span>{t(item.label)}</span>
    </button>
  )
}

export default function AppShell({ children }) {
  const { user, language, setLanguage, t, setPage, signOut, mutationError, setMutationError, toast } = useDuka()
  const firstName = user?.ownerName?.trim().split(/\s+/)[0] || 'there'
  const date = new Intl.DateTimeFormat(language === 'SW' ? 'sw-KE' : 'en-KE', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())

  async function handleSignOut() {
    try {
      await signOut()
    } catch (error) {
      setMutationError(error.message)
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand-lockup" onClick={() => setPage('home')} aria-label={t('DukaDeni home')}>
          <span className="brand-mark"><Icon name="store" size={23} /></span>
          <span><strong>DukaDeni</strong><small>{t('YOUR SHOP, IN GOOD HANDS')}</small></span>
        </button>
        <div className="sidebar-shop"><span className="sidebar-shop-icon"><Icon name="store" size={17} /></span><span><strong>{user?.shopName || t('My shop')}</strong><small>{user?.location || 'Kenya'}</small></span><Icon name="down" size={16} /></div>
        <p className="nav-caption">{t('MENU')}</p>
        <nav className="side-navigation" aria-label={t('Main navigation')}>
          {navigation.map((item) => <NavItem key={item.page} item={item} />)}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><span className="help-icon"><Icon name="message" size={18} /></span><strong>{t('Need a hand?')}</strong><p>{t('We’re here to help you keep things simple.')}</p><button onClick={() => setPage('askQuestion')}>{t('Ask a question')} <Icon name="arrow" size={15} /></button></div>
          <div className="sidebar-profile">
            <Avatar customer={{ name: user?.ownerName || t('Shop owner'), color: 'mint' }} />
            <span className="profile-copy"><strong>{user?.ownerName || t('Shop owner')}</strong><small>{t('Shop owner')}</small></span>
            <button className="icon-button signout-button" onClick={handleSignOut} title={t('Sign out')} aria-label={t('Sign out')}><Icon name="logout" size={18} /></button>
          </div>
        </div>
      </aside>
      <main className="main-column">
        <header className="topbar">
          <div className="topbar-greeting"><strong>{t('Good morning, {{name}}', { name: firstName })} <span aria-hidden="true">☀</span></strong><small>{date}</small></div>
          <div className="topbar-actions">
            <div className="language-toggle" aria-label={t('Choose language')}>
              <button className={language === 'EN' ? 'selected' : ''} onClick={() => setLanguage('EN')}>EN</button>
              <button className={language === 'SW' ? 'selected' : ''} onClick={() => setLanguage('SW')}>SW</button>
            </div>
            <button className="icon-button notification-button" aria-label={t('Notifications')} onClick={() => setPage('reminders')}><Icon name="bell" size={19} /><i /></button>
            <Button className="topbar-cta" onClick={() => setPage('recordSale')}><Icon name="plus" size={17} />{t('Record credit sale')}</Button>
          </div>
        </header>
        <div className="mobile-brand"><button className="brand-lockup" onClick={() => setPage('home')}><span className="brand-mark"><Icon name="store" size={21} /></span><strong>DukaDeni</strong></button><div className="mobile-brand-actions"><div className="language-toggle mobile-language-toggle" aria-label={t('Choose language')}><button className={language === 'EN' ? 'selected' : ''} aria-pressed={language === 'EN'} onClick={() => setLanguage('EN')}>EN</button><button className={language === 'SW' ? 'selected' : ''} aria-pressed={language === 'SW'} onClick={() => setLanguage('SW')}>SW</button></div><button className="icon-button" aria-label={t('Notifications')} onClick={() => setPage('reminders')}><Icon name="bell" size={19} /></button></div></div>
        {mutationError && <div className="global-error" role="alert"><Icon name="alert" size={18} /><span>{t(mutationError)}</span><button aria-label={t('Dismiss message')} onClick={() => setMutationError('')}><Icon name="close" size={17} /></button></div>}
        <div className="page-content">{children}</div>
        {toast && <div className="toast-message" role="status"><Icon name="check" size={17} />{toast}</div>}
      </main>
      <nav className="mobile-bottom-navigation" aria-label="Mobile navigation">{bottomNavigation.map((item) => <NavItem key={item.page} item={item} mobile />)}</nav>
    </div>
  )
}
