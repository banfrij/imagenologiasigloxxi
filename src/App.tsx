import { Suspense, lazy, useEffect, useState } from 'react'
import styled, { createGlobalStyle } from 'styled-components'
import type { SidebarItem } from './components/Sidebar'
import { onAuthStateChanged, signOut, type User } from 'firebase/auth'
import { collection, onSnapshot, query } from 'firebase/firestore'
import LoginPanel from './components/auth/LoginPanel'
import DashboardLayout from './components/layout/DashboardLayout'
import PlaceholderScreen from './screens/PlaceholderScreen'
import { auth, db } from './firebase'
import { isAllowedEmail } from './constants/auth'

const AgendaScreen = lazy(() => import('./screens/AgendaScreen'))
const StudiesScreen = lazy(() => import('./screens/StudiesScreen'))
const PacientesScreen = lazy(() => import('./screens/Pacientes'))
const HomeScreen = lazy(() => import('./screens/HomeScreen'))
const ReportesScreen = lazy(() => import('./screens/ReportesScreen'))

type RealtimeNotice = {
  id: string
  message: string
  createdAtMs: number
}

const ACTIVITY_COLLECTION = 'agenda_activity_feed'
const TOAST_MAX_ITEMS = 5
const TOAST_TTL_MS = 3 * 60 * 1000

function formatUserTag(value?: string) {
  if (!value) return 'N/D'
  return value.split('@')[0]
}

function buildRealtimeNoticeMessage(params: {
  type: 'AGENDO' | 'CANCELO'
  user?: string
  patient?: string
  date?: string
  time?: string
  reason?: string | null
}) {
  const user = formatUserTag(params.user ?? 'N/D')
  const patient = params.patient?.trim() || 'Paciente'
  const date = params.date?.trim() || '--'
  const time = params.time?.trim() || '--:--'

  if (params.type === 'CANCELO') {
    const suffix = params.reason?.trim() ? ` Motivo: ${params.reason?.trim()}.` : ''
    return `${user} canceló PX ${patient} de ${date} ${time}.${suffix}`
  }

  return `${user} agregó PX ${patient} en fecha ${date} ${time}.`
}


const sidebarItems: SidebarItem[] = [
  { label: 'Agenda', section: 'agenda' },
  { label: 'Facturación', section: 'facturacion' },
  { label: 'Interpretaciones', section: 'interpretaciones' },
  { label: 'Pacientes', section: 'pacientes' },
  { label: 'Estudios', section: 'estudios' },
  { label: 'Traslados', section: 'traslados' },
  { label: 'Reportes', section: 'reportes' },
]

const GlobalStyle = createGlobalStyle`
  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  html,
  body,
  #root {
    min-height: 100%;
  }

  body {
    margin: 0;
    font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    background: #eef2f7;
    color: #111827;
    min-height: 100vh;
  }

  button,
  input {
    font: inherit;
  }

  button {
    cursor: pointer;
  }

  a {
    color: inherit;
    text-decoration: none;
  }
`

function App() {
  const [user, setUser] = useState<User | null>(null)
  const [isAuthLoading, setIsAuthLoading] = useState(true)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [activeSection, setActiveSection] = useState<SidebarItem['section']>('agenda')
  const [realtimeNotices, setRealtimeNotices] = useState<RealtimeNotice[]>([])

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser && !isAllowedEmail(firebaseUser.email ?? '')) {
        signOut(auth).catch(() => undefined)
        setUser(null)
        setIsAuthLoading(false)
        return
      }

      setUser(firebaseUser)
      setIsAuthLoading(false)
    })

    return () => unsubscribe()
  }, [])

  useEffect(() => {
    const handleToggleSidebarShortcut = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return

      const target = event.target as HTMLElement | null
      const isTypingContext = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable),
      )
      if (isTypingContext) return

      if (event.key.toLowerCase() !== 'd') return

      event.preventDefault()
      setSidebarOpen((value) => !value)
    }

    document.addEventListener('keydown', handleToggleSidebarShortcut)
    return () => document.removeEventListener('keydown', handleToggleSidebarShortcut)
  }, [])

  useEffect(() => {
    if (!user) return

    const knownIds = new Set<string>()
    let feedReady = false

    const unsubscribe = onSnapshot(
      query(collection(db, ACTIVITY_COLLECTION)),
      (snapshot) => {
        if (!feedReady) {
          snapshot.docs.forEach((document) => knownIds.add(document.id))
          feedReady = true
          return
        }

        snapshot.docChanges().forEach((change) => {
          if (change.type !== 'added') return
          if (knownIds.has(change.doc.id)) return

          knownIds.add(change.doc.id)
          const data = change.doc.data() as {
            type?: 'AGENDO' | 'CANCELO'
            user?: string
            patient?: string
            date?: string
            time?: string
            reason?: string | null
            createdAt?: string
          }

          const type = data.type === 'CANCELO' ? 'CANCELO' : 'AGENDO'
          const createdAtMs = data.createdAt ? new Date(data.createdAt).getTime() : Date.now()

          setRealtimeNotices((current) => {
            const withoutDuplicate = current.filter((item) => item.id !== change.doc.id)
            const next = [
              {
                id: change.doc.id,
                message: buildRealtimeNoticeMessage({
                  type,
                  user: data.user,
                  patient: data.patient,
                  date: data.date,
                  time: data.time,
                  reason: data.reason,
                }),
                createdAtMs,
              },
              ...withoutDuplicate,
            ].sort((a, b) => b.createdAtMs - a.createdAtMs)

            return next.slice(0, TOAST_MAX_ITEMS)
          })
        })
      },
      (error) => {
        console.error('Error escuchando alertas globales de agenda:', error)
      },
    )

    return () => unsubscribe()
  }, [user])

  useEffect(() => {
    const pruneToasts = () => {
      const now = Date.now()
      setRealtimeNotices((current) =>
        current.filter((notice) => now - notice.createdAtMs < TOAST_TTL_MS).slice(0, TOAST_MAX_ITEMS),
      )
    }

    const timer = window.setInterval(pruneToasts, 10000)
    return () => window.clearInterval(timer)
  }, [])

  const dismissRealtimeNotice = (id: string) => {
    setRealtimeNotices((current) => current.filter((item) => item.id !== id))
  }

  const handleLogout = () => {
    signOut(auth).catch(() => undefined)
  }

  const renderContent = () => {
    switch (activeSection) {
      case 'agenda':
        return <AgendaScreen />
      case 'estudios':
        return <StudiesScreen />
      case 'facturacion':
        return <PlaceholderScreen title="Facturación" description="Gestión de facturación próximamente." />
      case 'interpretaciones':
        return <PlaceholderScreen title="Interpretaciones" description="Interpretaciones y resultados próximamente." />
      case 'pacientes':
        return <PacientesScreen />
      case 'traslados':
        return <PlaceholderScreen title="Traslados" description="Gestión de traslados próximamente." />
      case 'reportes':
        return <ReportesScreen />
      default:
        return <HomeScreen />
    }
  }

  return (
    <AppShell>
      <GlobalStyle />

      {isAuthLoading ? (
        <LoadingCard>Validando sesión...</LoadingCard>
      ) : !user ? (
        <LoginPanel />
      ) : (
        <DashboardLayout
          open={sidebarOpen}
          items={sidebarItems}
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          onToggleSidebar={() => setSidebarOpen((value) => !value)}
          onLogout={handleLogout}
        >
          {realtimeNotices.length > 0 && (
            <RealtimeToastStack>
              {realtimeNotices.map((notice) => (
                <RealtimeToast key={notice.id} role="status" aria-live="polite">
                  <RealtimeToastHeader>
                    <RealtimeToastTitle>Actividad en agenda</RealtimeToastTitle>
                    <ToastCloseButton
                      type="button"
                      onClick={() => dismissRealtimeNotice(notice.id)}
                      aria-label="Cerrar notificación"
                      title="Cerrar"
                    >
                      ×
                    </ToastCloseButton>
                  </RealtimeToastHeader>
                  <RealtimeToastMessage>{notice.message}</RealtimeToastMessage>
                </RealtimeToast>
              ))}
            </RealtimeToastStack>
          )}
          <Suspense fallback={<SectionLoadingCard>Cargando módulo...</SectionLoadingCard>}>
            {renderContent()}
          </Suspense>
        </DashboardLayout>
      )}
    </AppShell>
  )
}

export default App

const AppShell = styled.div`
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: linear-gradient(180deg, #eef2f7 0%, #ffffff 100%);
`

const LoadingCard = styled.section`
  width: min(380px, 100%);
  padding: 24px;
  text-align: center;
  border-radius: 20px;
  background: #ffffff;
  border: 1px solid #d6d9e6;
  box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08);
  color: #334155;
  font-weight: 600;
`

const SectionLoadingCard = styled.section`
  width: min(420px, 100%);
  padding: 16px;
  text-align: center;
  border-radius: 16px;
  background: #ffffff;
  border: 1px solid #d6d9e6;
  color: #334155;
  font-weight: 600;
`

const RealtimeToastStack = styled.div`
  position: fixed;
  top: 18px;
  right: 18px;
  z-index: 120;
  width: min(360px, calc(100vw - 24px));
  display: grid;
  gap: 8px;
`

const RealtimeToast = styled.aside`
  border-radius: 12px;
  border: 1px solid #bbf7d0;
  background: rgba(236, 253, 243, 0.86);
  backdrop-filter: blur(2px);
  box-shadow: 0 10px 28px rgba(15, 23, 42, 0.18);
  padding: 10px 12px;
  display: grid;
  gap: 4px;
`

const RealtimeToastHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
`

const RealtimeToastTitle = styled.p`
  margin: 0;
  font-size: 12px;
  font-weight: 800;
  color: #065f46;
  text-transform: uppercase;
  letter-spacing: 0.03em;
`

const RealtimeToastMessage = styled.p`
  margin: 0;
  font-size: 13px;
  line-height: 1.35;
  color: #14532d;
  font-weight: 600;
`

const ToastCloseButton = styled.button`
  border: none;
  background: transparent;
  color: #166534;
  font-size: 18px;
  line-height: 1;
  font-weight: 800;
  cursor: pointer;
  padding: 0 2px;

  &:hover {
    color: #14532d;
  }
`
