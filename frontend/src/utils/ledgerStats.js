function validDate(record) {
  const date = new Date(record.createdAt)
  return Number.isNaN(date.getTime()) ? null : date
}

function isConfirmedPayment(payment) {
  return payment.status === undefined || payment.status === 'confirmed'
}

export function getPaymentsInPeriod(payments, period) {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (period === 'week') start.setDate(start.getDate() - 6)
  if (period === 'month') start.setDate(1)
  return payments.filter((payment) => {
    const date = validDate(payment)
    return date && date >= start && date <= now
  })
}

export function getConfirmedPaymentsInPeriod(payments, period) {
  return getPaymentsInPeriod(payments, period).filter(isConfirmedPayment)
}

export function getRecentDayTotals(payments, locale = 'en-KE') {
  const today = new Date()
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (6 - index))
    return { date, label: date.toLocaleDateString(locale, { weekday: 'short' }), amount: 0 }
  })
  payments.forEach((payment) => {
    if (!isConfirmedPayment(payment)) return
    const date = validDate(payment)
    if (!date) return
    const day = days.find((item) => item.date.toDateString() === date.toDateString())
    if (day) day.amount += payment.amount
  })
  return days
}

export function getRecentWeekTotals(records, locale = 'en-KE') {
  const today = new Date()
  const currentWeekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  currentWeekStart.setDate(currentWeekStart.getDate() - ((currentWeekStart.getDay() + 6) % 7))
  const weeks = Array.from({ length: 4 }, (_, index) => {
    const start = new Date(currentWeekStart)
    start.setDate(start.getDate() - (3 - index) * 7)
    const end = new Date(start)
    end.setDate(end.getDate() + 7)
    return { start, end, amount: 0, label: start.toLocaleDateString(locale, { day: 'numeric', month: 'short' }) }
  })
  records.forEach((record) => {
    if (!isConfirmedPayment(record)) return
    const date = validDate(record)
    if (!date) return
    const week = weeks.find((item) => date >= item.start && date < item.end)
    if (week) week.amount += record.amount
  })
  return weeks
}
