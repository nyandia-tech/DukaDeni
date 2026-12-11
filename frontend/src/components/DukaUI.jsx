import { Children, cloneElement, isValidElement } from 'react'
import { useDuka } from '../context/useDuka'

export function Icon({ name, size = 20, strokeWidth = 1.8 }) {
  const paths = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    receipt: <><path d="M4 3h16v18l-3-2-3 2-3-2-3 2-4-2z" /><path d="M8 8h8M8 12h8M8 16h4" /></>,
    wallet: <><rect x="3" y="5" width="18" height="15" rx="3" /><path d="M3 9h18M16 14h.01" /><path d="M6 5V3h12v2" /></>,
    grid: <><rect x="3" y="3" width="8" height="8" rx="2" /><rect x="13" y="3" width="8" height="8" rx="2" /><rect x="3" y="13" width="8" height="8" rx="2" /><rect x="13" y="13" width="8" height="8" rx="2" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    down: <><path d="m7 10 5 5 5-5" /></>,
    back: <><path d="m15 18-6-6 6-6" /><path d="M20 12H9" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    alert: <><path d="M10.3 3.9 2.5 17.4A1.8 1.8 0 0 0 4 20h16a1.8 1.8 0 0 0 1.5-2.6L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4m0 3h.01" /></>,
    message: <><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z" /></>,
    chart: <><path d="M3 3v18h18" /><path d="m7 14 4-4 4 3 6-7" /></>,
    camera: <><path d="M14 4h-4L8 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-4z" /><circle cx="12" cy="13" r="3" /></>,
    spark: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z" /><path d="m19 14 1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1z" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.8-.6a8 8 0 0 1-1.7 1l-.4 1.9h-2.8l-.4-1.9a8 8 0 0 1-1.7-1l-1.8.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.8.6a8 8 0 0 1 1.7-1l.4-1.9h2.8l.4 1.9a8 8 0 0 1 1.7 1l1.8-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z" /></>,
    download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" /></>,
    mic: <><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-4 0h8" /></>,
    logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5m5 5H9" /></>,
    store: <><path d="M3 10V6l2-3h14l2 3v4" /><path d="M5 10v11h14V10M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" /><path d="M9 21v-6h6v6" /></>,
    eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></>,
  }
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">{paths[name] || paths.spark}</svg>
}

export function Avatar({ customer, size = '' }) {
  return <span className={`avatar avatar-${customer.color || 'mint'} ${size}`}>{customer.initials || customer.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()}</span>
}

export function RiskBadge({ risk }) {
  const { t } = useDuka()
  const labels = { new: 'New', reliable: 'Reliable', careful: 'Be careful', risky: 'Risky' }
  const icons = { new: 'spark', reliable: 'check', careful: 'clock', risky: 'alert' }
  return <span className={`risk-badge risk-${risk}`}><Icon name={icons[risk] || 'alert'} size={14} />{t(labels[risk] || labels.careful)}</span>
}

export function PageHeading({ eyebrow, title, description, action }) {
  const { t } = useDuka()
  return <div className="page-heading"><div>{eyebrow && <p className="eyebrow">{t(eyebrow)}</p>}<h1>{t(title)}</h1>{description && <p>{t(description)}</p>}</div>{action}</div>
}

export function EmptyState({ title, text, action }) {
  const { t } = useDuka()
  return <div className="empty-state"><span className="empty-icon"><Icon name="users" size={23} /></span><strong>{t(title)}</strong><p>{t(text)}</p>{action}</div>
}

export function Field({ label, children, hint }) {
  const { t } = useDuka()
  return <label className="form-field"><span>{t(label)}</span>{children}{hint && <small>{t(hint)}</small>}</label>
}

function translateChildren(children, t) {
  if (typeof children === 'string') return t(children)
  if (Array.isArray(children)) return Children.map(children, (child) => translateChildren(child, t))
  if (isValidElement(children)) return cloneElement(children, {}, translateChildren(children.props.children, t))
  return children
}

export function Button({ children, variant = 'primary', className = '', ...props }) {
  const { t } = useDuka()
  return <button className={`button button-${variant} ${className}`} {...props}>{translateChildren(children, t)}</button>
}
