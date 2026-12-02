import { useSyncExternalStore } from 'react'
import { authApi } from './authApi'
import { createLoginService } from './loginService'
import { createRegistrationService } from './registrationService'
import { createSessionState } from './sessionState'

export const sessionState = createSessionState(authApi)
export const sessionLoginService = createLoginService(authApi)
export const sessionRegistrationService = createRegistrationService(authApi)

function subscribe(listener: () => void) {
  const unsubscribe = sessionState.subscribe(listener)
  void sessionState.initialize()
  return unsubscribe
}

export function useSession() {
  return useSyncExternalStore(
    subscribe,
    sessionState.getSnapshot,
    sessionState.getServerSnapshot,
  )
}
