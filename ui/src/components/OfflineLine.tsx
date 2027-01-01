import { useSyncExternalStore } from 'react'
import { isOffline, subscribeConnection } from '../api'
import { W } from '../i18n'

export function OfflineLine() {
  const off = useSyncExternalStore(subscribeConnection, isOffline, isOffline)
  if (!off) return null
  return <div className="offline-line" role="status">{W.notConnected}</div>
}
