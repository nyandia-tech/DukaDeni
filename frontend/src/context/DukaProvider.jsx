import { DukaContext } from './DukaContext'

export function DukaProvider({ value, children }) {
  return <DukaContext.Provider value={value}>{children}</DukaContext.Provider>
}
