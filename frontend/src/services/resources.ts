import { currentSession } from './session';
import API from './api';
import type { User, StudentProgram } from '../types';

export interface TeachingSubject {
  code: string;
  name: string;
  classGroup: string;
  type?: string;
}

export const teachingSubjects = list<TeachingSubject>('/timetable/teacher-subjects');

export interface Subject {
  id: string;
  code: string;
  name: string;
  faculty: string;
  type: 'STANDALONE' | 'INTEGRATED';
  courseType?: string;
  description?: string;
}

export interface Attendance extends Subject {
  total: number;
  present: number;
  absent: number;
  sessions: { date: string; status: string }[];
}

export interface Marks extends Subject {
  assessments: { name: string; marks: number | null; max: number }[];
}

export interface TimetableSlot {
  subjectCode: string | null;
  activityType: string | null;
  room: string | null;
}

export interface DaySchedule {
  day: string;
  slots: (TimetableSlot | null)[];
}

export interface Semester {
  id: string;
  name: string;
  status: string;
  startDate: string;
  endDate: string;
}

const pending = new Map<string, Promise<unknown>>();
function list<T>(url: string) {
  return (): Promise<T[]> => {
    const key = url + ':' + (currentSession()?.token ?? '');
    const existing = pending.get(key);
    if (existing) return existing as Promise<T[]>;
    const request = API.get<T[]>(url).then(response => response.data).finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
  };
}

export const attendance = list<Attendance>('/attendance/student');
export const marks = list<Marks>('/marks/student');
export const timetable = list<DaySchedule>('/timetable/student');
export interface StudentUser extends User {
  program: StudentProgram;
  classGroup: string;
  enrollments?: {
    id: string;
    semesterId: string;
    semesterNumber: number;
    program: StudentProgram;
    classGroup: string;
  }[];
}
export const students = list<StudentUser>('/auth/users?role=student');
export type Faculty = User & { role: 'teacher' | 'dean' | 'principal' | 'hod' };
export const faculty = list<Faculty>('/auth/users?role=teacher,dean,principal,hod');
export const semesters = list<Semester>('/semesters');
export const subjects = list<Subject>('/subjects');
export interface Announcement {
  time?: string;
  id: number;
  title: string;
  body: string;
  category: string;
  date: string;
  author: string;
  pinned?: boolean;
  canDelete?: boolean;
}

export interface Note {
  id: string;
  title: string;
  uploadedBy: string;
  timestamp: string;
  description?: string;
  fileName?: string;
  fileBase64: string;
}

export const announcements = list<Announcement>('/announcements');
export const notes = list<Note>('/notes');

