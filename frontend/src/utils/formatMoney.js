export function formatMoney(value) {
  return `KES ${Number(value || 0).toLocaleString('en-KE')}`
}
