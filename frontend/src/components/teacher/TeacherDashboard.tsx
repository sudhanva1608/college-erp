import React from 'react';
import {
  LayoutDashboard, CalendarCheck, CalendarRange, BarChart2, Bell, BookOpen, FileText, CheckCircle
} from 'lucide-react';
import type { User } from '../../types';
import { DashboardLayout } from '../DashboardLayout';
const TeacherHome = React.lazy(() => import('./TeacherHome').then(m => ({ default: m.TeacherHome })));
const TeacherAttendance = React.lazy(() => import('./TeacherAttendance').then(m => ({ default: m.TeacherAttendance })));
const TeacherMarks = React.lazy(() => import('./TeacherMarks').then(m => ({ default: m.TeacherMarks })));
const TeacherAnnouncements = React.lazy(() => import('./TeacherAnnouncements').then(m => ({ default: m.TeacherAnnouncements })));
const TeacherNotes = React.lazy(() => import('./TeacherNotes').then(m => ({ default: m.TeacherNotes })));
const TeacherTimetable = React.lazy(() => import('./TeacherTimetable').then(m => ({ default: m.TeacherTimetable })));
const ReportsDashboard = React.lazy(() => import('../supervisor/ReportsDashboard'));
const AcademicCalendar = React.lazy(() => import('../AcademicCalendar').then(m => ({ default: m.AcademicCalendar })));
const AttendanceCorrections = React.lazy(() => import('../AttendanceCorrections').then(m => ({ default: m.AttendanceCorrections })));

const NAV_ITEMS = [
  { id: 'home', label: 'Overview', icon: <LayoutDashboard size={16} /> },
  { id: 'attendance', label: 'Mark Attendance', icon: <CalendarCheck size={16} /> },
  { id: 'attendance-corrections', label: 'Correct Attendance', icon: <CheckCircle size={16} /> },
  { id: 'timetable', label: 'My Timetable', icon: <CalendarCheck size={16} /> },
  { id: 'academic-calendar', label: 'Academic Calendar', icon: <CalendarRange size={16} /> },
  { id: 'marks', label: 'Update Marks', icon: <BarChart2 size={16} /> },
  { id: 'announcements', label: 'Announcements', icon: <Bell size={16} /> },
  { id: 'notes', label: 'Notes', icon: <BookOpen size={16} /> },
  { id: 'reports', label: 'Consolidated Reports', icon: <FileText size={16} /> },
];

interface Props {
  user: User;
  onLogout: () => void;
}

export const TeacherDashboard: React.FC<Props> = ({ user, onLogout }) => {
  const renderContent = (active: string) => {
    switch (active) {
      case 'home': return <TeacherHome user={user} />;
      case 'attendance': return <TeacherAttendance />;
      case 'attendance-corrections': return <AttendanceCorrections />;
      case 'timetable': return <TeacherTimetable />;
      case 'academic-calendar': return <AcademicCalendar editable editableTypes={['cie', 'academic']} />;
      case 'marks': return <TeacherMarks />;
      case 'announcements': return <TeacherAnnouncements />;
      case 'notes': return <TeacherNotes user={user} />;
      case 'reports': return <ReportsDashboard user={user} />;
      default: return null;
    }
  };

  return (
    <DashboardLayout portal="teacher" user={user} items={NAV_ITEMS} onLogout={onLogout}>
      {renderContent}
    </DashboardLayout>
  );
};
