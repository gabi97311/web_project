import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { ADMIN_ROLES, HOME_AUTH, STAFF_ROLES, VERIFY_PATH } from './config';
import { needsVerification, postAuthPath } from './routes';
import SiteLayout from './components/SiteLayout';
import Splash from './components/Splash';
import Landing from './pages/Landing';
import Courses from './pages/Courses';
import CourseDetail from './pages/CourseDetail';
import Lesson from './pages/Lesson';
import Login from './pages/Login';
import Register from './pages/Register';
import VerifyEmail from './pages/VerifyEmail';
import Profile from './pages/Profile';
import Studio from './pages/studio/Studio';
import StudioCourse from './pages/studio/StudioCourse';
import AdminUsers from './pages/AdminUsers';
import Practice from './pages/Practice';
import Analytics from './pages/Analytics';
import NotFound from './pages/NotFound';

function Protected({ children, staff = false, admin = false }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Splash />;
  // from — чтобы после входа вернуться на страницу, куда шёл пользователь.
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  // Почта не подтверждена — сначала код из письма, потом вернём сюда же.
  if (needsVerification(user)) return <Navigate to={VERIFY_PATH} replace state={{ from: location }} />;
  if (admin && !ADMIN_ROLES.includes(user.role)) return <Navigate to={HOME_AUTH} replace />;
  if (staff && !STAFF_ROLES.includes(user.role)) return <Navigate to={HOME_AUTH} replace />;
  return children;
}

function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Splash />;
  return user ? <Navigate to={postAuthPath(user, location)} replace state={location.state} /> : children;
}

// «/» — публичный лендинг только для гостей; авторизованный сразу попадает в рабочее пространство.
function Home() {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  return user ? <Navigate to={HOME_AUTH} replace /> : <Landing />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
      <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
      <Route path="/verify-email" element={<VerifyEmail />} />

      <Route element={<SiteLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/about" element={<Landing />} />
        <Route path="/courses" element={<Courses />} />
        <Route path="/courses/:courseId" element={<CourseDetail />} />
        <Route path="/learn/:courseId/:lessonId?" element={<Protected><Lesson /></Protected>} />
        <Route path="/practice" element={<Protected><Practice /></Protected>} />
        <Route path="/analytics" element={<Protected><Analytics /></Protected>} />
        <Route path="/profile" element={<Protected><Profile /></Protected>} />
        <Route path="/studio" element={<Protected staff><Studio /></Protected>} />
        <Route path="/studio/courses/:courseId" element={<Protected staff><StudioCourse /></Protected>} />
        <Route path="/admin/users" element={<Protected admin><AdminUsers /></Protected>} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
