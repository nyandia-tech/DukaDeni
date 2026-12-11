import { DukaAppState } from './context/DukaAppState'
import { useDuka } from './context/useDuka'
import AppShell from './components/AppShell'
import { Icon } from './components/DukaUI'
import AskQuestionPage from './pages/AskQuestionPage'
import AddEditCustomerPage from './pages/AddEditCustomerPage'
import CreateShopAccountPage from './pages/CreateShopAccountPage'
import CustomerProfilePage from './pages/CustomerProfilePage'
import CustomersListPage from './pages/CustomersListPage'
import HomeDashboardPage from './pages/HomeDashboardPage'
import MoreSettingsPage from './pages/MoreSettingsPage'
import PaymentsHistoryPage from './pages/PaymentsHistoryPage'
import RecordCreditSalePage from './pages/RecordCreditSalePage'
import RemindersPage from './pages/RemindersPage'
import ReportsPage from './pages/ReportsPage'
import RequestPaymentPage from './pages/RequestPaymentPage'
import ScanNotebookPage from './pages/ScanNotebookPage'
import WelcomeSignInPage from './pages/WelcomeSignInPage'
import './App.css'

const screens = {
  home: HomeDashboardPage,
  customers: CustomersListPage,
  editCustomer: AddEditCustomerPage,
  customerProfile: CustomerProfilePage,
  recordSale: RecordCreditSalePage,
  requestPayment: RequestPaymentPage,
  payments: PaymentsHistoryPage,
  reminders: RemindersPage,
  scanNotebook: ScanNotebookPage,
  askQuestion: AskQuestionPage,
  reports: ReportsPage,
  settings: MoreSettingsPage,
}

function ScreenRouter() {
  const { user, page, authReady, t } = useDuka()
  if (!authReady) return <div className="app-loading"><span className="brand-mark"><Icon name="store" size={24} /></span><strong>DukaDeni</strong><span className="loading-dot" /><p>{t('Getting your shop ready…')}</p></div>
  if (!user) return page === 'createAccount' ? <CreateShopAccountPage /> : <WelcomeSignInPage />
  const Screen = screens[page] || HomeDashboardPage
  return <AppShell><Screen /></AppShell>
}

function App() {
  return <DukaAppState><ScreenRouter /></DukaAppState>
}

export default App
