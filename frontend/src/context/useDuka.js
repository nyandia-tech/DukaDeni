import { useContext } from 'react'
import { DukaContext } from './DukaContext'

export function useDuka() {
  const context = useContext(DukaContext)
  if (!context) {
    throw new Error('DukaDeni screens must be rendered inside DukaProvider.')
  }
  return context
}
