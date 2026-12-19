import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from './contexts/AuthContext'
import { useLanguage } from './i18n/LanguageContext'
import LoginPage from './pages/LoginPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import VerifyEmailPage from './pages/VerifyEmailPage'
import ConfirmEmailPage from './pages/ConfirmEmailPage'
import VerificationPage from './pages/VerificationPage'
import AdminVerificationsPage from './pages/admin/AdminVerificationsPage'
import FocusSessionPage from './pages/FocusSessionPage'
import RegisterPage from './pages/RegisterPage'
import WelcomePage from './pages/WelcomePage'
import HomePage from './pages/HomePage'
import SolutionsPage from './pages/SolutionsPage'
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
  // first the e-mail address is confirmed (the link in the e-mail), then the profile basics
  if (user.email_pending && pathname !== '/confirm') return <Navigate to="/confirm" replace />
  if (!user.email_pending && pathname === '/confirm') return <Navigate to="/" replace />
  if (!user.email_pending && user.profile_complete === false && pathname !== '/welcome') return <Navigate to="/welcome" replace />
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
      <Route path="/forgot" element={user ? <Navigate to="/" replace /> : <ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/confirm" element={<ProtectedRoute><ConfirmEmailPage /></ProtectedRoute>} />
      <Route path="/verification" element={<ProtectedRoute><VerificationPage /></ProtectedRoute>} />
      <Route path="/subjects/:subjectId/focus/:sessionId" element={<ProtectedRoute><FocusSessionPage /></ProtectedRoute>} />
      <Route path="/register" element={user ? <Navigate to="/" replace /> : <RegisterPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/welcome" element={<ProtectedRoute><WelcomePage /></ProtectedRoute>} />
      <Route path="/" element={<ProtectedRoute><HomePage /></ProtectedRoute>} />
      <Route path="/courses" element={<Navigate to="/" replace />} />
      <Route path="/tasks" element={<Navigate to="/" replace />} />
      <Route path="/subjects/:subjectId" element={<ProtectedRoute><SubjectPage /></ProtectedRoute>} />
      <Route path="/subjects/:subjectId/tasks/:taskId/solutions" element={<ProtectedRoute staffOnly><SolutionsPage /></ProtectedRoute>} />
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
      <Route path="/admin/verifications" element={<ProtectedRoute adminOnly><AdminVerificationsPage /></ProtectedRoute>} />
      <Route path="/admin/ai" element={<ProtectedRoute adminOnly><AdminAISettingsPage /></ProtectedRoute>} />
      <Route path="/admin/monitoring" element={<ProtectedRoute adminOnly><AdminMonitoringPage /></ProtectedRoute>} />
      <Route path="/admin/logs" element={<ProtectedRoute adminOnly><AdminLogsPage /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to={user ? '/' : '/login'} replace />} />
    </Routes>
    </TourProvider>
  )
}
