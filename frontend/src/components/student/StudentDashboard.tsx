import React from 'react';
import {
  LayoutDashboard, CalendarDays, CalendarRange, BarChart2, ClipboardList,
  Bell, BookOpen
} from 'lucide-react';
import type { User } from '../../types';
import { DashboardLayout } from '../DashboardLayout';
const StudentHome = React.lazy(() => import('./StudentHome').then(m => ({ default: m.StudentHome })));
const StudentAttendance = React.lazy(() => import('./StudentAttendance').then(m => ({ default: m.StudentAttendance })));
const StudentMarks = React.lazy(() => import('./StudentMarks').then(m => ({ default: m.StudentMarks })));
const StudentSchedule = React.lazy(() => import('./StudentSchedule').then(m => ({ default: m.StudentSchedule })));
const StudentAnnouncements = React.lazy(() => import('./StudentAnnouncements').then(m => ({ default: m.StudentAnnouncements })));
const StudentNotes = React.lazy(() => import('./StudentNotes').then(m => ({ default: m.StudentNotes })));
const AcademicCalendar = React.lazy(() => import('../AcademicCalendar').then(m => ({ default: m.AcademicCalendar })));

const NAV_ITEMS = [
  { id: 'home', label: 'Dashboard', icon: <LayoutDashboard size={16} /> },
  { id: 'attendance', label: 'Attendance', icon: <CalendarDays size={16} /> },
  { id: 'marks', label: 'Internal Marks', icon: <BarChart2 size={16} /> },
  { id: 'schedule', label: 'Timetable', icon: <ClipboardList size={16} /> },
  { id: 'academic-calendar', label: 'Academic Calendar', icon: <CalendarRange size={16} /> },
  { id: 'announcements', label: 'Announcements', icon: <Bell size={16} /> },
  { id: 'notes', label: 'Notes', icon: <BookOpen size={16} /> },
];

interface Props {
  user: User;
  onLogout: () => void;
}

export const StudentDashboard: React.FC<Props> = ({ user, onLogout }) => {
  const renderContent = (active: string, navigateTo: (id: string) => void) => {
    switch (active) {
      case 'home': return <StudentHome user={user} onNavigate={navigateTo} />;
      case 'attendance': return <StudentAttendance />;
      case 'marks': return <StudentMarks />;
      case 'schedule': return <StudentSchedule classGroup={user.classGroup || 'your class'} />;
      case 'academic-calendar': return <AcademicCalendar />;
      case 'announcements': return <StudentAnnouncements />;
      case 'notes': return <StudentNotes user={user} />;
      default: return null;
    }
  };

  return (
    <DashboardLayout portal="student" user={user} items={NAV_ITEMS} onLogout={onLogout}>
      {renderContent}
    </DashboardLayout>
  );
};
