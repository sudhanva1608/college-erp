import React from 'react';
import {
  LayoutDashboard, CalendarRange, CalendarDays, Users, ClipboardList, BookOpen, GraduationCap, BarChart3, CheckCircle
} from 'lucide-react';
import type { User } from '../../types';
import { DashboardLayout } from '../DashboardLayout';
const SupervisorHome = React.lazy(() => import('./SupervisorHome').then(m => ({ default: m.SupervisorHome })));
const SemesterManagement = React.lazy(() => import('./SemesterManagement').then(m => ({ default: m.SemesterManagement })));
const FacultyManagement = React.lazy(() => import('./FacultyManagement').then(m => ({ default: m.FacultyManagement })));
const TimetableManagement = React.lazy(() => import('./TimetableManagement').then(m => ({ default: m.TimetableManagement })));
const SubjectManagement = React.lazy(() => import('./SubjectManagement').then(m => ({ default: m.SubjectManagement })));
const StudentManagement = React.lazy(() => import('./StudentManagement').then(m => ({ default: m.StudentManagement })));
const ReportsDashboard = React.lazy(() => import('./ReportsDashboard'));
const BacklogsManagement = React.lazy(() => import('./BacklogsManagement').then(m => ({ default: m.BacklogsManagement })));
const AcademicCalendar = React.lazy(() => import('../AcademicCalendar').then(m => ({ default: m.AcademicCalendar })));
const AttendanceCorrections = React.lazy(() => import('../AttendanceCorrections').then(m => ({ default: m.AttendanceCorrections })));
const TeacherAttendance = React.lazy(() => import('../teacher/TeacherAttendance').then(m => ({ default: m.TeacherAttendance })));
const TeacherMarks = React.lazy(() => import('../teacher/TeacherMarks').then(m => ({ default: m.TeacherMarks })));
const FacultyTimetables = React.lazy(() => import('./FacultyTimetables').then(m => ({ default: m.FacultyTimetables })));
import { CalendarCheck, BarChart2 } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'home', label: 'Overview', icon: <LayoutDashboard size={16} /> },
  { id: 'semesters', label: 'Semesters', icon: <CalendarRange size={16} /> },
  { id: 'academic-calendar', label: 'Academic Calendar', icon: <CalendarDays size={16} /> },
  { id: 'subjects', label: 'Subjects', icon: <BookOpen size={16} /> },
  { id: 'students', label: 'Students', icon: <GraduationCap size={16} /> },
  { id: 'faculty', label: 'Faculty & Access', icon: <Users size={16} /> },
  { id: 'faculty-timetables', label: 'Faculty Timetables', icon: <CalendarCheck size={16} /> },
  { id: 'timetable', label: 'Timetables', icon: <ClipboardList size={16} /> },
  { id: 'reports', label: 'Reports', icon: <BarChart3 size={16} /> },
  { id: 'backlogs', label: 'Backlogs', icon: <BarChart2 size={16} /> },
  { id: 'attendance-corrections', label: 'Correct Attendance', icon: <CheckCircle size={16} /> },
  { id: 'mark-attendance', label: 'Mark Attendance', icon: <CalendarCheck size={16} /> },
  { id: 'update-marks', label: 'Update Marks', icon: <BarChart2 size={16} /> },
];

interface Props {
  user: User;
  onLogout: () => void;
  onUserUpdated: (updates: Partial<User>) => void;
}

export const SupervisorDashboard: React.FC<Props> = ({ user, onLogout, onUserUpdated }) => {
  const renderContent = (active: string, navigateTo: (id: string) => void) => {
    switch (active) {
      case 'home': return <SupervisorHome user={user} onNavigate={navigateTo} />;
      case 'semesters': return <SemesterManagement />;
      case 'academic-calendar': return <AcademicCalendar editable />;
      case 'subjects': return <SubjectManagement />;
      case 'students': return <StudentManagement />;
      case 'faculty': return <FacultyManagement currentUser={user} onCurrentUserUpdated={onUserUpdated} />;
      case 'timetable': return <TimetableManagement />;
      case 'reports': return <ReportsDashboard user={user} />;
      case 'backlogs': return <BacklogsManagement />;
      case 'attendance-corrections': return <AttendanceCorrections />;
      case 'mark-attendance': return <TeacherAttendance />;
      case 'update-marks': return <TeacherMarks />;
      case 'faculty-timetables': return <FacultyTimetables />;
      default: return null;
    }
  };

  return (
    <DashboardLayout portal="supervisor" user={user} items={NAV_ITEMS} onLogout={onLogout}>
      {renderContent}
    </DashboardLayout>
  );
};
