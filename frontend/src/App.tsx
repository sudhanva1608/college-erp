import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { FacultyLoginPage, StudentLoginPage } from './components/LoginPages';
import { Feedback, LoadingState } from './components/Feedback';

const StudentDashboard = lazy(() => import('./components/student/StudentDashboard').then(m => ({ default: m.StudentDashboard })));
const TeacherDashboard = lazy(() => import('./components/teacher/TeacherDashboard').then(m => ({ default: m.TeacherDashboard })));
const SupervisorDashboard = lazy(() => import('./components/supervisor/SupervisorDashboard').then(m => ({ default: m.SupervisorDashboard })));
const AdminPortal = lazy(() => import('./components/AdminPortal').then(m => ({ default: m.AdminPortal })));
const AdminLoginPage = lazy(() => import('./components/AdminPortal').then(m => ({ default: m.AdminLoginPage })));

const portals = {
  student: { roles: ['student'], login: '/login' },
  teacher: { roles: ['teacher'], login: '/facultylogin' },
  supervisor: { roles: ['dean', 'principal', 'hod'], login: '/facultylogin' },
  admin: { roles: ['admin'], login: '/adminLogin' },
};

export function ProtectedRoute({ portal }: { portal: keyof typeof portals }) {
  const { user, logout, updateUser } = useAuth();
  const { roles, login } = portals[portal];
  if (!user || !roles.includes(user.role)) return <Navigate to={login} replace />;
  switch (portal) {
    case 'student': return <StudentDashboard user={user} onLogout={logout} />;
    case 'teacher': return <TeacherDashboard user={user} onLogout={logout} />;
    case 'supervisor': return <SupervisorDashboard user={user} onLogout={logout} onUserUpdated={updateUser} />;
    case 'admin': return <AdminPortal onLogout={logout} />;
  }
}

export function AppRoutes() {
  const { login } = useAuth();
  return (
    <Suspense fallback={<LoadingState />}>
      <Routes>
        <Route path="/login" element={<StudentLoginPage onLogin={login} />} />
        <Route path="/facultylogin" element={<FacultyLoginPage onLogin={login} />} />
        <Route path="/adminLogin" element={<AdminLoginPage onLogin={login} />} />
        {['teacher', 'dean', 'principal'].map(role =>
          <Route key={role} path={`/login/${role}`} element={<Navigate to="/facultylogin" replace />} />
        )}
        {(Object.keys(portals) as Array<keyof typeof portals>).map(portal =>
          <Route key={portal} path={`/${portal}/*`} element={<ProtectedRoute portal={portal} />} />
        )}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <a className="skip-link" href="#content">Skip to content</a>
        <AppRoutes />
        <Feedback />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
