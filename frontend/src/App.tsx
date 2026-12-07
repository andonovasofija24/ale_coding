import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './contexts/AuthContext'
import { useLanguage } from './i18n/LanguageContext'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import WelcomePage from './pages/WelcomePage'
import HomePage from './pages/HomePage'
import SubjectPage from './pages/SubjectPage'
import TaskPage from './pages/TaskPage'
import TestsPage from './pages/TestsPage'
import ProfilePage from './pages/ProfilePage'
import UserProfilePage from './pages/UserProfilePage'
import AuthCallbackPage from './pages/AuthCallbackPage'
import AdminTaskListPage from './pages/admin/AdminTaskListPage'
import AdminTaskFormPage from './pages/admin/AdminTaskFormPage'
import AdminImportPage from './pages/admin/AdminImportPage'
import AdminAISettingsPage from './pages/admin/AdminAISettingsPage'
import AdminMonitoringPage from './pages/admin/AdminMonitoringPage'
import AdminUsersPage from './pages/admin/AdminUsersPage'
import AdminLogsPage from './pages/admin/AdminLogsPage'
import { isStaff } from './types'
import { TourProvider } from './components/Tour'

/** adminOnly: admins; staffOnly: teachers and admins (task authors). Until the basics of the profile (picture;
 *  year of study / title) are there, every page leads to /welcome first. */
function ProtectedRoute({ children, adminOnly = false, staffOnly = false }: { children: React.ReactNode; adminOnly?: boolean; staffOnly?: boolean }) {
  const { user, loading } = useAuth()
  const { t } = useLanguage()
  const { pathname } = useLocation()
  if (loading) return <div className="flex items-center justify-center h-screen text-ink-muted">{t('common.loading')}</div>
  if (!user) return <Navigate to="/login" replace />
  if (user.profile_complete === false && pathname !== '/welcome') return <Navigate to="/welcome" replace />
  if (adminOnly && user.role !== 'admin') return <Navigate to="/" replace />
  if (staffOnly && !isStaff(user)) return <Navigate to="/" replace />
  return <>{children}</>
}

export default function App() {
  const { user, loading } = useAuth()
  const { t } = useLanguage()
  if (loading) return <div className="flex items-center justify-center h-screen text-ink-muted">{t('common.loading')}</div>

  return (
    <TourProvider>
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/register" element={user ? <Navigate to="/" replace /> : <RegisterPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/welcome" element={<ProtectedRoute><WelcomePage /></ProtectedRoute>} />
      <Route path="/" element={<ProtectedRoute><HomePage /></ProtectedRoute>} />
      <Route path="/courses" element={<Navigate to="/" replace />} />
      <Route path="/tasks" element={<Navigate to="/" replace />} />
      <Route path="/subjects/:subjectId" element={<ProtectedRoute><SubjectPage /></ProtectedRoute>} />
      <Route path="/tasks/:taskId" element={<ProtectedRoute><TaskPage /></ProtectedRoute>} />
      <Route path="/tasks/:taskId/tests" element={<ProtectedRoute><TestsPage /></ProtectedRoute>} />
      <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
      <Route path="/users/:userId" element={<ProtectedRoute><UserProfilePage /></ProtectedRoute>} />
      <Route path="/admin/tasks" element={<ProtectedRoute staffOnly><AdminTaskListPage /></ProtectedRoute>} />
      <Route path="/admin/tasks/import" element={<ProtectedRoute staffOnly><AdminImportPage /></ProtectedRoute>} />
      {/* keys: a new task, once saved, continues on its own edit page as a fresh form */}
      <Route path="/admin/tasks/new" element={<ProtectedRoute staffOnly><AdminTaskFormPage key="new" /></ProtectedRoute>} />
      <Route path="/admin/tasks/:taskId/edit" element={<ProtectedRoute staffOnly><AdminTaskFormPage key="edit" /></ProtectedRoute>} />
      <Route path="/admin/users" element={<ProtectedRoute adminOnly><AdminUsersPage /></ProtectedRoute>} />
      <Route path="/admin/ai" element={<ProtectedRoute adminOnly><AdminAISettingsPage /></ProtectedRoute>} />
      <Route path="/admin/monitoring" element={<ProtectedRoute adminOnly><AdminMonitoringPage /></ProtectedRoute>} />
      <Route path="/admin/logs" element={<ProtectedRoute adminOnly><AdminLogsPage /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to={user ? '/' : '/login'} replace />} />
    </Routes>
    </TourProvider>
  )
}
