import { semesters as loadSemesters, faculty as loadFaculty } from '../../services/resources';
import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CalendarDays, Check, CheckCircle2, Clock3, Pencil, Plus, Save, Search, UserPlus, X } from 'lucide-react';
import API, { apiMessage } from '../../services/api';
import { DropdownSelect } from '../ui/DropdownSelect';
import { STUDENT_PROGRAMS } from '../../constants/program';

// Helper function to get ordinal suffix for numbers
function getOrdinalSuffix(n: number): string {
  if (n >= 11 && n <= 13) return 'th';
  switch (n % 10) {
    case 1: return 'st';
    case 2: return 'nd';
    case 3: return 'rd';
    default: return 'th';
  }
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const PERIODS = [
  { label: '8:30–9:30', kind: 'class' },
  { label: '9:30–10:30', kind: 'class' },
  { label: '10:30–11:00', kind: 'break' },
  { label: '11:00–12:00', kind: 'class' },
  { label: '12:00–1:00', kind: 'class' },
  { label: '1:00–1:45', kind: 'lunch' },
  { label: '1:45–2:45', kind: 'class' },
  { label: '2:45–3:45', kind: 'class' },
] as const;

const subjectColors = [
  ['bg-blue-50', 'border-blue-200', 'text-blue-700', 'border-l-blue-300'],
  ['bg-amber-50', 'border-amber-200', 'text-amber-700', 'border-l-amber-300'],
  ['bg-emerald-50', 'border-emerald-200', 'text-emerald-700', 'border-l-emerald-300'],
  ['bg-violet-50', 'border-violet-200', 'text-violet-700', 'border-l-violet-300'],
  ['bg-rose-50', 'border-rose-200', 'text-rose-700', 'border-l-rose-300'],
  ['bg-cyan-50', 'border-cyan-200', 'text-cyan-700', 'border-l-cyan-300'],
];

const getSubjectColor = (subjectCode?: string | null) => {
  const normalizedCode = subjectCode?.trim().toUpperCase();
  if (!normalizedCode) return subjectColors[0];
  const hash = Array.from(normalizedCode).reduce((sum, character) => sum + character.charCodeAt(0), 0);
  return subjectColors[hash % subjectColors.length];
};

interface ImportedPeriod {
  day: string;
  section: string;
  semester: string;
  subjectCode: string;
  room?: string;
  activityType?: string;
  effectiveDate?: string;
  startTime: string;
  endTime: string;
  facultyNames?: string[];
  facultyUserIds?: string[];
}

interface SlotForm {
  day: string;
  slotIndex: string;
  classGroup: string; // Represents the section
  subjectCode: string;
  activityType: string;
  room: string;
  teacherId: string;
  coTeacherId: string;
  studentSemesterNumber: string;
}

const emptyForm: SlotForm = {
  day: 'Monday',
  slotIndex: '0',
  classGroup: '', // Will be set to section when needed
  subjectCode: '',
  activityType: '',
  room: '',
  teacherId: '',
  coTeacherId: '',
  studentSemesterNumber: '',
};

export const TimetableManagement: React.FC = () => {
  const [semesters, setSemesters] = useState<import("../../services/resources").Semester[]>([]);
  const [faculty, setFaculty] = useState<import("../../types").User[]>([]);
  const [timetable, setTimetable] = useState<{ day: string; slots: (Partial<SlotForm> | null)[] }[]>([]);
  const [studentSemesters, setStudentSemesters] = useState<{ id: string; name: string }[]>([]);
  const [programs, setPrograms] = useState<string[]>([]);
  const [sections, setSections] = useState<string[]>([]);
  const [activeSemesterId, setActiveSemesterId] = useState<string>('');
  const [selectedStudentSemester, setSelectedStudentSemester] = useState('');
  const [selectedProgram, setSelectedProgram] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [selectedCell, setSelectedCell] = useState<{ day: string; slotIndex: number } | null>(null);
  const [slotForm, setSlotForm] = useState<SlotForm>(emptyForm);

  // Helper function to get faculty name by ID, email, or original name string
  const getFacultyName = (teacherId: string): string => {
    const facultyMember = faculty.find((f) => f.id === teacherId || f.email === teacherId || f.name === teacherId);
    return facultyMember ? facultyMember.name : teacherId; // fallback to original string if not found
  };
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Import feature state
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<ImportedPeriod[]>([]);
  const [subjectsNeedingConfiguration, setSubjectsNeedingConfiguration] = useState<Array<{ code: string; name: string; isNew?: boolean }>>([]);
  const [courseTypeSelections, setCourseTypeSelections] = useState<Record<string, string>>({});
  const [importInvalidEntries, setImportInvalidEntries] = useState<{ entry?: ImportedPeriod; errors?: string[] }[]>([]);
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<boolean | null>(null);

  // Faculty resolution state for import
  const [facultyResolutions, setFacultyResolutions] = useState<Record<string, { id: string | null; name: string; email?: string }>>({});
  const [unresolvedFacultyList, setUnresolvedFacultyList] = useState<Array<{
    name: string;
    suggestions: Array<{ id: string; name: string; department?: string; classGroup?: string }>;
  }>>([]);
  const [resolvingFacultyName, setResolvingFacultyName] = useState<string | null>(null);
  const [facultySearchQuery, setFacultySearchQuery] = useState('');
  const [facultySearchResults, setFacultySearchResults] = useState<Array<{ id: string; name: string; department?: string; email?: string }>>([]);
  const [searchingFaculty, setSearchingFaculty] = useState(false);

  // Create new faculty modal state
  const [showCreateFacultyModal, setShowCreateFacultyModal] = useState(false);
  const [createFacultyName, setCreateFacultyName] = useState('');
  const [createFacultyEmail, setCreateFacultyEmail] = useState('');
  const [createFacultyPassword, setCreateFacultyPassword] = useState('');
  const [createFacultyDepartment, setCreateFacultyDepartment] = useState('');
  const [createFacultyLoading, setCreateFacultyLoading] = useState(false);
  const [createFacultyError, setCreateFacultyError] = useState<string | null>(null);

  // Get active semester on component load
  useEffect(() => {
    const loadActiveSemester = async () => {
      try {
        // Use the existing faculty status endpoint which returns the active semester
        const response = await API.get('/timetable/faculty-status');
        if (response.data?.semester?.id) {
          setActiveSemesterId(response.data.semester.id);

          // Also load semesters and faculty for dropdowns
          const [semesterResponse, facultyResponse] = await Promise.all([
            loadSemesters(),
            loadFaculty(),
          ]);
          setSemesters(semesterResponse || []);
          setFaculty(facultyResponse || []);
        } else {
          // Fallback: get all semesters and find the active one
          const semesterResponse = await loadSemesters();
          const activeSemester = (semesterResponse || []).find(s => s.status === 'ACTIVE');
          if (activeSemester) {
            setActiveSemesterId(activeSemester.id);
          }
          setSemesters(semesterResponse || []);

          const facultyResponse = await loadFaculty();
          setFaculty(facultyResponse || []);
        }
      } catch (error) {
        console.error('Failed to load active semester:', error);
        // Fallback to loading all semesters
        Promise.all([
          loadSemesters(),
          loadFaculty(),
        ]).then(([semesterResponse, facultyResponse]) => {
          setSemesters(semesterResponse || []);
          setFaculty(facultyResponse || []);

          // Try to find active semester from the list
          const activeSemester = (semesterResponse || []).find(s => s.status === 'ACTIVE');
          if (activeSemester) {
            setActiveSemesterId(activeSemester.id);
          }
        }).catch((error) => {
          console.error('Failed to load timetable setup:', error);
          setMessage({ text: 'Unable to load timetable setup.', type: 'error' });
        });
      } finally {
        setLoading(false);
      }
    };

    loadActiveSemester();
  }, []);

  // Load student semesters for the current active academic term once resolved
  useEffect(() => {
    if (activeSemesterId) {
      loadStudentSemestersForSemester(activeSemesterId);
    }
  }, [activeSemesterId]);

  useEffect(() => {
    if (!selectedCell) return;

    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) setSelectedCell(null);
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedCell, saving]);

  const timetableRequest = React.useRef(0);
  const filterRequest = React.useRef(0);
  const loadStudentSemestersForSemester = async (semesterId: string) => {
    const request = ++filterRequest.current;
    timetableRequest.current++;
    if (!semesterId) {
      setStudentSemesters([]);
      setSelectedStudentSemester('');
      setPrograms([]);
      setSelectedProgram('');
      setSections([]);
      setSelectedSection('');
      setTimetable([]);
      return;
    }
    try {
      const response = await API.get(`/semesters/${semesterId}/student-semesters`);
      if (request !== filterRequest.current) return;
      const data = response.data || [];
      setStudentSemesters(data);
      // Do not auto-select first student semester - let user choose
    } catch (error) {
      if (request !== filterRequest.current) return;
      setMessage({ text: 'Unable to load student semesters. Please retry.', type: 'error' });
      setStudentSemesters([]);
    }
  };

  const loadProgramsForSemesterAndStudentSemester = async (semesterId: string, studentSemesterId: string) => {
    const request = ++filterRequest.current;
    timetableRequest.current++;
    if (!semesterId || !studentSemesterId) {
      setPrograms([]);
      setSelectedProgram('');
      setSections([]);
      setSelectedSection('');
      setTimetable([]);
      return;
    }
    try {
      const response = await API.get(`/semesters/${semesterId}/student-semesters/${studentSemesterId}/programs`);
      if (request !== filterRequest.current) return;
      const data = response.data || [];
      // Keep every supported program selectable, including programs without
      // enrollments yet for this semester.
      setPrograms([...new Set([...STUDENT_PROGRAMS, ...data])]);
    } catch (error) {
      if (request !== filterRequest.current) return;
      setMessage({ text: 'Unable to load programs. Please retry.', type: 'error' });
      setPrograms([]);
    }
  };

  const loadSectionsForSemesterStudentSemesterAndProgram = async (semesterId: string, studentSemesterId: string, program: string) => {
    const request = ++filterRequest.current;
    timetableRequest.current++;
    if (!semesterId || !studentSemesterId || !program) {
      setSections([]);
      setSelectedSection('');
      setTimetable([]);
      return;
    }
    try {
      const response = await API.get(`/semesters/${semesterId}/student-semesters/${studentSemesterId}/programs/${program}/sections`);
      if (request !== filterRequest.current) return;
      const sections = response.data || [];
      setSections(sections);

      // Auto-select section if only one exists, otherwise reset selection
      if (sections.length === 1) {
        setSelectedSection(sections[0]);
        // Load timetable for the selected semester, program, and section
        fetchTimetable(semesterId, sections[0]);
      } else if (sections.length > 1) {
        setSelectedSection('');
        setTimetable([]);
      } else {
        // No sections exist - leave section selection empty and allow optional section
        setSelectedSection('');
        setTimetable([]);
      }
    } catch (error) {
      if (request !== filterRequest.current) return;
      setMessage({ text: 'Unable to load sections. Please retry.', type: 'error' });
      setSections([]);
      setSelectedSection('');
      setTimetable([]);
    }
  };

  const fetchTimetable = async (semesterId: string, section: string) => {
    // Use the active semester ID for fetching timetable
    const request = ++timetableRequest.current;
    const effectiveSemesterId = activeSemesterId || semesterId;
    // Section is required as classGroup for the timetable endpoint
    if (!effectiveSemesterId) {
      setTimetable([]);
      return;
    }
    try {
      setLoading(true);
      // The backend expects classGroup as query parameter, which corresponds to our section
      let queryParams = `classGroup=${encodeURIComponent(section || '')}`;
      if (selectedStudentSemester) {
        queryParams += `&studentSemesterNumber=${selectedStudentSemester}`;
      }
      const response = await API.get(`/timetable/semester/${effectiveSemesterId}?${queryParams}`);
      if (request === timetableRequest.current) setTimetable(response.data || []);
    } catch (error) {
      if (request !== timetableRequest.current) return;
      setTimetable([]);
      setMessage({ text: 'Unable to load this class timetable.', type: 'error' });
    } finally {
      if (request === timetableRequest.current) setLoading(false);
    }
  };

  const selectStudentSemester = async (studentSemesterId: string) => {
    setLoading(false);
    setTimetable([]);
    setSections([]);
    setPrograms([]);
    setSelectedStudentSemester(studentSemesterId);
    setSelectedProgram('');
    setSelectedSection('');
    setSelectedCell(null);
    setSlotForm(emptyForm);

    // Load programs for the selected active semester and student semester
    await loadProgramsForSemesterAndStudentSemester(activeSemesterId, studentSemesterId);
  };

  const selectProgram = async (program: string) => {
    setLoading(false);
    setTimetable([]);
    setSections([]);
    setSelectedProgram(program);
    setSelectedSection('');
    setSelectedCell(null);
    setSlotForm(emptyForm);

    // Load sections for the selected active semester, student semester, and program
    await loadSectionsForSemesterStudentSemesterAndProgram(activeSemesterId, selectedStudentSemester, program);
  };

  const selectSection = (section: string) => {
    setSelectedSection(section);
    setSelectedCell(null);
    setSlotForm((current) => ({ ...current, classGroup: section })); // Keep classGroup for form compatibility
    // Load timetable for the selected active semester, program, and section
    fetchTimetable(activeSemesterId, section);
  };

  const getSlot = (day: string, slotIndex: number) => {
    const row = timetable.find((item) => item.day === day);
    return row?.slots?.[slotIndex] || null;
  };

  const selectCell = (day: string, slotIndex: number) => {
    if (PERIODS[slotIndex].kind !== 'class') return;
    const slot = getSlot(day, slotIndex);
    setSelectedCell({ day, slotIndex });
    setSlotForm({
      day,
      slotIndex: String(slotIndex),
      classGroup: selectedSection, // Use section for classGroup in the form
      subjectCode: slot?.subjectCode || '',
      activityType: slot?.activityType || '',
      room: slot?.room === 'LH-N/A' ? '' : slot?.room || '',
      teacherId: slot?.teacherId || '',
      coTeacherId: slot?.coTeacherId || '',
      studentSemesterNumber: slot?.studentSemesterNumber ? String(slot?.studentSemesterNumber) : (selectedStudentSemester || ''),
    });
    setMessage(null);
  };

  const saveSlot = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeSemesterId || !selectedProgram || !slotForm.subjectCode || !slotForm.teacherId) return;
    setSaving(true);
    setMessage(null);
    try {
      await API.put('/timetable/slot', {
        ...slotForm,
        classGroup: selectedSection, // Use section for classGroup in the form
        semesterId: activeSemesterId,
        slotIndex: Number(slotForm.slotIndex),
        studentSemesterNumber: slotForm.studentSemesterNumber || selectedStudentSemester,
      });
      await fetchTimetable(activeSemesterId, selectedSection);
      setMessage({ text: 'Timetable updated successfully.', type: 'success' });
    } catch (error) {
      setMessage({ text: apiMessage(error, 'Unable to save timetable slot.'), type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const currentSemester = useMemo(
    () => semesters.find((semester) => semester.id === activeSemesterId),
    [semesters, activeSemesterId]
  );

  // Import feature handlers
  const handleImportFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) {
      setImportFile(null);
      return;
    }
    const file = files[0];
    if (file.type !== 'application/pdf') {
      setImportError('Please upload a PDF file');
      setImportFile(null);
      return;
    }
    setImportFile(file);
    setImportError(null);
    setImportSuccess(null);
    setImportPreview([]);
    setSubjectsNeedingConfiguration([]);
    setCourseTypeSelections({});
    setImportInvalidEntries([]);
    setFacultyResolutions({});
    setUnresolvedFacultyList([]);
    setResolvingFacultyName(null);
    setShowCreateFacultyModal(false);
  };

  const handleParseImport = async () => {
    if (!importFile) return;

    setImportLoading(true);
    setImportError(null);
    setImportPreview([]);

    try {
      const formData = new FormData();
      formData.append('file', importFile);

      const response = await API.post('/timetable/parse', formData);
      const data = response.data || {};
      const entries: ImportedPeriod[] = data.entries || [];
      setImportPreview(entries);
      setSubjectsNeedingConfiguration(data.subjectsNeedingConfiguration || []);
      setCourseTypeSelections(Object.fromEntries(
        (data.subjectsNeedingConfiguration || []).map((subject: { code: string }) => [subject.code, '']),
      ));
      setImportInvalidEntries(data.invalidEntries || []);
      setImportSuccess(null);

      // Initialize faculty resolutions
      const unresolved: Array<{
        name: string;
        suggestions: Array<{ id: string; name: string; department?: string; classGroup?: string }>;
      }> = data.unresolvedFaculty || [];
      setUnresolvedFacultyList(unresolved);

      const initialResolutions: Record<string, { id: string | null; name: string; email?: string }> = {};

      // Seed resolved faculty from preview entries that already matched a facultyUserIds
      for (const entry of entries) {
        if (entry.facultyNames && Array.isArray(entry.facultyNames)) {
          entry.facultyNames.forEach((name: string, idx: number) => {
            const matchedUserId = entry.facultyUserIds?.[idx];
            if (matchedUserId && !initialResolutions[name]) {
              const matchedFaculty = faculty.find(f => f.id === matchedUserId);
              initialResolutions[name] = {
                id: matchedUserId,
                name: matchedFaculty?.name || name,
                email: matchedFaculty?.email ?? undefined,
              };
            }
          });
        }
      }
      setFacultyResolutions(initialResolutions);
    } catch (error) {
      setImportError(apiMessage(error, 'Failed to parse timetable'));
      setImportPreview([]);
      setSubjectsNeedingConfiguration([]);
      setCourseTypeSelections({});
      setImportInvalidEntries([]);
      setFacultyResolutions({});
      setUnresolvedFacultyList([]);
    } finally {
      setImportLoading(false);
    }
  };

  // Autocomplete faculty search handler
  const handleSearchFaculty = async (query: string) => {
    setFacultySearchQuery(query);
    if (!query.trim()) {
      setFacultySearchResults([]);
      return;
    }
    setSearchingFaculty(true);
    try {
      const response = await API.post('/timetable/faculty/search', { name: query.trim() });
      const similar = response.data?.similar || [];
      // Also filter local faculty list for matching names/emails to give instant comprehensive suggestions
      const q = query.toLowerCase();
      const localMatches = faculty
        .filter(f => (f.name?.toLowerCase().includes(q) || f.email?.toLowerCase().includes(q)))
        .map(f => ({ id: f.id, name: f.name, department: f.department ?? undefined, email: f.email ?? undefined }));

      const combined = [...similar];
      for (const m of localMatches) {
        if (!combined.some(c => c.id === m.id)) {
          combined.push(m);
        }
      }
      setFacultySearchResults(combined);
    } catch (err) {
      // Fallback to local faculty filter
      const q = query.toLowerCase();
      const localMatches = faculty
        .filter(f => (f.name?.toLowerCase().includes(q) || f.email?.toLowerCase().includes(q)))
        .map(f => ({ id: f.id, name: f.name, department: f.department ?? undefined, email: f.email ?? undefined }));
      setFacultySearchResults(localMatches);
    } finally {
      setSearchingFaculty(false);
    }
  };

  // Assign resolved faculty to a PDF name
  const handleAssignFaculty = (pdfName: string, selected: { id: string | null; name: string; email?: string }) => {
    setFacultyResolutions(prev => ({
      ...prev,
      [pdfName]: selected,
    }));
    setResolvingFacultyName(null);
    setFacultySearchQuery('');
    setFacultySearchResults([]);
  };

  // Create new faculty account and automatically assign it
  const handleCreateFaculty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createFacultyName.trim() || !createFacultyEmail.trim() || !createFacultyPassword.trim()) {
      setCreateFacultyError('Name, email, and password are required.');
      return;
    }

    setCreateFacultyLoading(true);
    setCreateFacultyError(null);
    try {
      const response = await API.post('/timetable/faculty/create', {
        name: createFacultyName.trim(),
        email: createFacultyEmail.trim(),
        password: createFacultyPassword.trim(),
        department: createFacultyDepartment.trim() || undefined,
      });

      const newUser = response.data?.user;
      if (newUser) {
        // Add to faculty list
        setFaculty(prev => [...prev, newUser]);
        // If resolving for a specific PDF name, link it
        if (resolvingFacultyName) {
          handleAssignFaculty(resolvingFacultyName, {
            id: newUser.id,
            name: newUser.name,
            email: newUser.email,
          });
        }
        setShowCreateFacultyModal(false);
        setCreateFacultyName('');
        setCreateFacultyEmail('');
        setCreateFacultyPassword('');
        setCreateFacultyDepartment('');
      }
    } catch (err) {
      setCreateFacultyError(apiMessage(err, 'Failed to create faculty member'));
    } finally {
      setCreateFacultyLoading(false);
    }
  };

  // Open the resolution modal for a specific faculty name
  const openResolveModal = (pdfName: string) => {
    setResolvingFacultyName(pdfName);
    setFacultySearchQuery(pdfName);
    handleSearchFaculty(pdfName);
  };

  const handleConfirmImport = async () => {
    if (!importFile || importPreview.length === 0) return;
    if (!activeSemesterId || !selectedStudentSemester || !selectedProgram || !selectedSection) {
      setImportError('Select the semester, program, and section before importing.');
      return;
    }
    if (importInvalidEntries.length) {
      setImportError('Resolve all timetable validation errors before importing.');
      return;
    }
    if (subjectsNeedingConfiguration.some(subject => !courseTypeSelections[subject.code])) {
      setImportError('Select a course type for every subject that needs configuration.');
      return;
    }

    // Check if any extracted faculty name remains unresolved
    const allExtractedFacultyNames = Array.from(
      new Set(
        importPreview.flatMap(entry => (entry.facultyNames && Array.isArray(entry.facultyNames)) ? entry.facultyNames : [])
      )
    );
    const unresolvedNames = allExtractedFacultyNames.filter(name => !facultyResolutions[name]);
    if (unresolvedNames.length > 0) {
      setImportError(`Please resolve all faculty names before importing (${unresolvedNames.join(', ')}). You may assign an existing faculty, create a new one, or set as Unassigned.`);
      return;
    }

    setImportLoading(true);
    setImportError(null);

    try {
      // Map resolutions into entry.facultyUserIds
      const entriesToImport = importPreview.map(entry => {
        const names: string[] = Array.isArray(entry.facultyNames) ? entry.facultyNames : [];
        const userIds = names.map(n => facultyResolutions[n]?.id || null);
        return {
          ...entry,
          facultyUserIds: userIds,
        };
      });

      await API.post('/timetable/import', {
        entries: entriesToImport,
        courseTypes: courseTypeSelections,
        semesterId: activeSemesterId,
        studentSemesterNumber: Number(selectedStudentSemester),
        program: selectedProgram,
        classGroup: selectedSection,
      });

      setImportSuccess(true);
      setImportError(null);
      // Refresh timetable data after successful import
      if (activeSemesterId) {
        await fetchTimetable(activeSemesterId, selectedSection);
      }
    } catch (error) {
      setImportSuccess(false);
      setImportError(apiMessage(error, 'Failed to import timetable'));
    } finally {
      setImportLoading(false);
    }
  };

  const handleCancelImport = () => {
    setImportFile(null);
    setImportPreview([]);
    setSubjectsNeedingConfiguration([]);
    setCourseTypeSelections({});
    setImportInvalidEntries([]);
    setFacultyResolutions({});
    setUnresolvedFacultyList([]);
    setResolvingFacultyName(null);
    setShowCreateFacultyModal(false);
    setImportError(null);
    setImportSuccess(null);
    // Reset file input
    const fileInput = document.getElementById('import-file-input');
    if (fileInput) {
      (fileInput as HTMLInputElement).value = '';
    }
  };

  if (loading && semesters.length === 0) {
    return <div className="p-6 text-center text-gray-500 font-medium">Loading timetables...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Timetables</h1>
        <p className="text-gray-500 text-sm mt-1">Select a class and click a period to view or edit its allocation.</p>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <div className="grid md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Semester</label>
            <DropdownSelect
              value={selectedStudentSemester}
              onChange={(event: React.ChangeEvent<HTMLSelectElement>) => selectStudentSemester(event.target.value)}
              disabled={!activeSemesterId}
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm focus:outline-none focus:border-blue-500 disabled:opacity-50"
            >
              <option value="">Select semester</option>
              {studentSemesters.map((sem) => <option key={sem.id} value={sem.id}>{sem.name}</option>)}
            </DropdownSelect>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Program</label>
            <DropdownSelect
              value={selectedProgram}
              onChange={(event: React.ChangeEvent<HTMLSelectElement>) => selectProgram(event.target.value)}
              disabled={!activeSemesterId || !selectedStudentSemester}
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm focus:outline-none focus:border-blue-500 disabled:opacity-50"
            >
              <option value="">Select program</option>
              {programs.map((program) => <option key={program} value={program}>{program}</option>)}
            </DropdownSelect>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Section</label>
            <DropdownSelect
              value={selectedSection}
              onChange={(event: React.ChangeEvent<HTMLSelectElement>) => selectSection(event.target.value)}
              disabled={!activeSemesterId || !selectedStudentSemester || !selectedProgram}
              className="w-full px-4 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm focus:outline-none focus:border-blue-500 disabled:opacity-50"
            >
              {sections.length === 0 ? <option value="">(Optional)</option> : (sections.length > 1 ? <option value="">Select Section...</option> : null)}
              {sections.map((section) => <option key={section} value={section}>{section}</option>)}
            </DropdownSelect>
          </div>
        </div>
      </div>

      {!activeSemesterId || !selectedStudentSemester || !selectedProgram ? (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-12 text-center text-gray-500">
          Select a semester and program to view the weekly timetable.
        </div>
      ) : (
        <>
          {selectedCell && createPortal(
            <div
              className="animate-fade-in fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-sm"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget && !saving) setSelectedCell(null);
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="timetable-period-title"
                className="animate-slide-up my-auto w-full max-w-3xl rounded-2xl border border-gray-100 bg-white p-5 shadow-2xl sm:p-6"
              >
                <div className="mb-5 flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Pencil size={17} /></div>
                    <div>
                      <h2 id="timetable-period-title" className="font-semibold text-gray-900">{getSlot(selectedCell.day, selectedCell.slotIndex) ? 'Edit period' : 'Add period'}</h2>
                      <p className="mt-1 text-xs text-gray-500">{slotForm.day} · {PERIODS[Number(slotForm.slotIndex)].label}</p>
                    </div>
                  </div>
                  <button type="button" aria-label="Close period form" disabled={saving} onClick={() => setSelectedCell(null)} className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50"><X size={18} /></button>
                </div>
                <form onSubmit={saveSlot} className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-gray-500">Subject code</label>
                    <input required value={slotForm.subjectCode} onChange={(event: React.ChangeEvent<HTMLInputElement>) => setSlotForm({ ...slotForm, subjectCode: event.target.value })} placeholder="e.g. SUBJECT101" className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 text-sm focus:border-blue-500 focus:outline-none" />
                  </div>
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-gray-500">Faculty</label>
                    <DropdownSelect required value={slotForm.teacherId} onChange={(event: React.ChangeEvent<HTMLSelectElement>) => setSlotForm({ ...slotForm, teacherId: event.target.value })} className="h-11 min-h-11 w-full rounded-xl px-4 py-2">
                      <option value="">Select faculty</option>
                      {faculty.map((member) => <option key={member.id} value={member.id}>{member.name} ({member.email || '—'})</option>)}
                    </DropdownSelect>
                  </div>
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-gray-500">Co-Teacher</label>
                    <DropdownSelect value={slotForm.coTeacherId || ''} onChange={(event: React.ChangeEvent<HTMLSelectElement>) => setSlotForm({ ...slotForm, coTeacherId: event.target.value })} className="h-11 min-h-11 w-full rounded-xl px-4 py-2">
                      <option value="">None</option>
                      {faculty.map((member) => <option key={member.id} value={member.id}>{member.name} ({member.email || '—'})</option>)}
                    </DropdownSelect>
                  </div>
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-gray-500">Room</label>
                    <input value={slotForm.room} onChange={(event) => setSlotForm({ ...slotForm, room: event.target.value })} placeholder="Optional" className="h-11 w-full rounded-xl border border-gray-200 bg-gray-50 px-4 text-sm focus:border-blue-500 focus:outline-none" />
                  </div>
                  {message && <div role="status" className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm sm:col-span-2 ${message.type === 'success' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{message.type === 'success' && <Check size={15} />}{message.text}</div>}
                  <div className="flex justify-end gap-2 sm:col-span-2">
                    <button type="button" disabled={saving} onClick={() => setSelectedCell(null)} className="inline-flex h-11 items-center justify-center rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50">Cancel</button>
                    <button type="submit" disabled={saving} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-100 px-5 text-sm font-semibold text-blue-800 transition-colors hover:bg-blue-200 disabled:opacity-60">
                      {saving ? <Clock3 size={16} className="animate-spin" /> : <Save size={16} />}
                      {saving ? 'Saving...' : 'Save period'}
                    </button>
                  </div>
                </form>
              </div>
            </div>,
            document.body,
          )}

          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-gray-900">
                  {selectedSection ? `${selectedStudentSemester}${getOrdinalSuffix(Number(selectedStudentSemester))} Semester · ${selectedProgram} · ${selectedSection}` : `${selectedStudentSemester}${getOrdinalSuffix(Number(selectedStudentSemester))} Semester · ${selectedProgram}`} weekly timetable
                </h2>
                <p className="text-xs text-gray-500 mt-1">
                  {currentSemester?.name || 'Active semester'} ·
                  {selectedProgram} ·
                  {selectedSection || ''} ·
                  Click any class period to edit
                </p>
              </div>
              <CalendarDays size={19} className="text-blue-600" />
            </div>
            <div className="grid gap-3 p-4 xl:hidden">
              {DAYS.map((day) => (
                <section key={day} className="overflow-hidden rounded-xl border border-gray-100 bg-gray-50/60">
                  <div className="border-b border-gray-100 bg-white px-4 py-3">
                    <h3 className="text-sm font-bold text-gray-900">{day}</h3>
                  </div>
                  <div className="divide-y divide-gray-100">
                    {PERIODS.map((period, slotIndex) => {
                      if (period.kind !== 'class') {
                        return (
                          <div key={period.label} className="flex items-center justify-between px-4 py-2.5 text-xs text-gray-400">
                            <span>{period.label}</span>
                            <span>{period.kind === 'break' ? 'Break' : 'Lunch'}</span>
                          </div>
                        );
                      }
                      const slot = getSlot(day, slotIndex);
                      const color = getSubjectColor(slot?.subjectCode);
                      const selected = selectedCell?.day === day && selectedCell.slotIndex === slotIndex;
                      return (
                        <button
                          key={period.label}
                          type="button"
                          onClick={() => selectCell(day, slotIndex)}
                          className="flex w-full items-center gap-3 px-4 py-2 text-left"
                        >
                          <span className="w-[4.5rem] shrink-0 text-[11px] font-semibold text-gray-400">{period.label}</span>
                          {slot ? (
                            <span className={`flex h-[92px] min-w-0 flex-1 flex-col justify-center overflow-hidden rounded-lg border border-l-2 px-3 py-2 ${color[0]} ${color[1]} ${color[3]} ${selected ? 'ring-2 ring-blue-300' : ''}`}>
                              <span className={`block truncate text-sm font-semibold ${color[2]}`}>{slot.subjectCode}</span>
                              <span className="mt-0.5 block truncate text-[11px] text-gray-500">{slot.activityType || 'Class'}</span>
                              <span className="mt-0.5 block truncate text-[11px] text-gray-500">{slot.room || 'Room TBD'}</span>
                              <span className="mt-0.5 block truncate text-[11px] text-gray-500">{getFacultyName(slot.teacherId || '')}</span>
                              {slot.coTeacherId && (
                                <span className="mt-0.5 block truncate text-[10px] text-gray-500">{getFacultyName(slot.coTeacherId)}</span>
                              )}
                            </span>
                          ) : (
                            <span className={`flex h-[92px] min-w-0 flex-1 items-center justify-center rounded-lg border border-dashed text-xs text-gray-400 ${selected ? 'border-blue-300 bg-blue-50' : 'border-gray-200 bg-gray-50'}`}>
                              <Plus size={14} className="mr-1" /> Add class
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
            <div className="hidden overflow-hidden xl:block">
              <table className="w-full table-fixed border-collapse">
                <thead>
                  <tr className="bg-gray-50/70">
                    <th className="w-[88px] px-2 py-3 text-left text-[10px] font-semibold uppercase tracking-wide text-gray-400 sm:w-[104px] sm:px-3 sm:text-xs">Day</th>
                    {PERIODS.map((period) => (
                      <th key={period.label} className={`px-0.5 py-3 text-center text-[9px] font-semibold uppercase leading-tight tracking-tight sm:px-1 sm:text-[10px] lg:text-xs ${period.kind === 'class' ? 'text-gray-500' : 'text-gray-300'}`}>
                        {period.label.split('–').map((part, index) => (
                          <React.Fragment key={part}>{index > 0 && <br />}{part}</React.Fragment>
                        ))}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {DAYS.map((day) => (
                    <tr key={day} className="border-t border-gray-100">
                      <td className="px-2 py-2 text-xs font-semibold text-gray-800 sm:px-3 sm:text-sm">{day}</td>
                      {PERIODS.map((period, slotIndex) => {
                        if (period.kind !== 'class') {
                          return (
                            <td key={period.label} className="px-1 py-2 align-middle">
                              <div className="flex h-[112px] items-center justify-center rounded-xl border border-gray-100 bg-gray-50 text-center text-[10px] font-medium text-gray-400 sm:text-xs">
                                {period.kind === 'break' ? 'Break' : 'Lunch'}
                              </div>
                            </td>
                          );
                        }
                        const slot = getSlot(day, slotIndex);
                        const color = getSubjectColor(slot?.subjectCode);
                        const selected = selectedCell?.day === day && selectedCell.slotIndex === slotIndex;
                        return (
                          <td key={period.label} className="px-1 py-2 align-middle">
                            <button
                              type="button"
                              onClick={() => selectCell(day, slotIndex)}
                              className={`flex h-[112px] w-full flex-col justify-center overflow-hidden rounded-xl border border-l-2 px-2 py-2 text-left transition-shadow sm:px-2.5 ${slot ? `${color[0]} ${color[1]} ${color[3]}` : 'border-dashed border-gray-200 bg-gray-50'} ${selected ? 'ring-2 ring-blue-300 ring-offset-1' : 'hover:shadow-sm'}`}
                            >
                              {slot ? (
                                <>
                                  <span className={`block truncate text-xs font-semibold leading-tight sm:text-sm ${color[2]}`}>{slot.subjectCode}</span>
                                  <span className="mt-1 block truncate text-[10px] text-gray-500 sm:text-[11px]">{slot.activityType || 'Class'}</span>
                                  <span className="mt-1 block truncate text-[10px] text-gray-500 sm:text-[11px]">{slot.room || 'Room TBD'}</span>
                                  <span className="mt-1 block truncate text-[10px] text-gray-500 sm:text-[11px]">{getFacultyName(slot.teacherId || '')}</span>
                                  {slot.coTeacherId && (
                                    <span className="mt-1 block truncate text-[10px] text-gray-500 sm:text-[11px]">{getFacultyName(slot.coTeacherId)}</span>
                                  )}
                                </>
                              ) : (
                                <span className="inline-flex items-center justify-center text-xs text-gray-400"><Plus size={14} className="mr-1" /> Add class</span>
                              )}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </>
      )}

      {/* Import Feature Section */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">Import Timetable from PDF</h2>
            {importSuccess === true && (
              <button
                onClick={handleCancelImport}
                className="text-sm font-semibold text-green-600 hover:text-green-500"
              >
                Import another
              </button>
            )}
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Semester</label>
              <DropdownSelect
                value={selectedStudentSemester}
                onChange={(event: React.ChangeEvent<HTMLSelectElement>) => selectStudentSemester(event.target.value)}
                disabled={!activeSemesterId}
                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm focus:outline-none focus:border-blue-500 disabled:opacity-50"
              >
                <option value="">Select semester</option>
                {studentSemesters.map((sem) => <option key={sem.id} value={sem.id}>{sem.name}</option>)}
              </DropdownSelect>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Program</label>
              <DropdownSelect
                value={selectedProgram}
                onChange={(event: React.ChangeEvent<HTMLSelectElement>) => selectProgram(event.target.value)}
                disabled={!activeSemesterId || !selectedStudentSemester}
                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm focus:outline-none focus:border-blue-500 disabled:opacity-50"
              >
                <option value="">Select program</option>
                {programs.map((program) => <option key={program} value={program}>{program}</option>)}
              </DropdownSelect>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Section</label>
              <DropdownSelect
                value={selectedSection}
                onChange={(event: React.ChangeEvent<HTMLSelectElement>) => selectSection(event.target.value)}
                disabled={!activeSemesterId || !selectedStudentSemester || !selectedProgram}
                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm focus:outline-none focus:border-blue-500 disabled:opacity-50"
              >
                {sections.length === 0 ? <option value="">(Optional)</option> : (sections.length > 1 ? <option value="">Select Section...</option> : null)}
                {sections.map((section) => <option key={section} value={section}>{section}</option>)}
              </DropdownSelect>
            </div>
          </div>
          {/* File Upload */}
          <div className="space-y-3">
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
              Upload PDF Timetable
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                id="import-file-input"
                type="file"
                accept=".pdf"
                onChange={handleImportFileChange}
                className="flex-1 px-4 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-sm focus:outline-none focus:border-blue-500"
              />
              <button
                disabled={!importFile || importLoading}
                onClick={handleParseImport}
                className="px-4 py-2.5 rounded-xl border border-blue-200 bg-blue-100 text-sm font-semibold text-blue-800 hover:bg-blue-200 disabled:opacity-60"
              >
                {importLoading ? 'Parsing...' : 'Parse PDF'}
              </button>
            </div>
          </div>

          {/* Error Message */}
          {importError && (
            <div className="bg-red-50 text-red-700 rounded-xl px-4 py-3 text-sm">
              {importError}
            </div>
          )}

          {/* Success Message */}
          {importSuccess === true && (
            <div className="bg-green-50 text-green-700 rounded-xl px-4 py-3 text-sm">
              Timetable imported successfully!
            </div>
          )}

          {subjectsNeedingConfiguration.length > 0 && !importLoading && (
            <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-amber-900">New Subjects Detected</h3>
                <p className="mt-1 text-xs text-amber-800">
                  Choose a course type for each unconfigured subject. Subject codes come directly from the PDF.
                </p>
              </div>
              {subjectsNeedingConfiguration.map(subject => (
                <div key={subject.code} className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div>
                    <div className="text-sm font-semibold text-gray-800">{subject.code}</div>
                    {!subject.isNew && <div className="text-xs text-gray-500">Existing subject needs configuration</div>}
                  </div>
                  <select
                    value={courseTypeSelections[subject.code] || ''}
                    onChange={event => setCourseTypeSelections(current => ({ ...current, [subject.code]: event.target.value }))}
                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
                    aria-label={`Course type for ${subject.code}`}
                  >
                    <option value="">Select course type</option>
                    <option value="STANDALONE">Standalone (theory-only or lab-only)</option>
                    <option value="INTEGRATED">Integrated (theory + lab)</option>
                    <option value="PROJECT">Project</option>
                  </select>
                </div>
              ))}
            </section>
          )}

          {importInvalidEntries.length > 0 && !importLoading && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <p className="font-semibold">{importInvalidEntries.length} timetable entries need attention before import.</p>
              <ul className="mt-2 list-disc pl-5 space-y-1">
                {importInvalidEntries.map((item, index) => (
                  <li key={`${item.entry?.subjectCode || 'entry'}-${index}`}>
                    {item.entry?.subjectCode || 'Entry'} ({item.entry?.day || 'unknown day'}): {(item.errors || []).join('; ')}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Unresolved Faculty Banner / Action Section */}
          {importPreview.length > 0 && !importLoading && (
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-indigo-950 flex items-center gap-1.5">
                    <UserPlus size={16} className="text-indigo-600" />
                    Faculty Account Resolution
                  </h3>
                  <p className="text-xs text-indigo-800/80 mt-0.5">
                    Match faculty extracted from the PDF with system accounts or create new accounts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setResolvingFacultyName(null);
                    setCreateFacultyName('');
                    setCreateFacultyEmail('');
                    setCreateFacultyPassword('Welcome@123');
                    setCreateFacultyDepartment('');
                    setCreateFacultyError(null);
                    setShowCreateFacultyModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 shadow-sm hover:bg-indigo-50"
                >
                  <Plus size={14} />
                  Create Faculty Account
                </button>
              </div>

              {/* Status List for Distinct Faculty Names */}
              {(() => {
                const uniqueNames = Array.from(
                  new Set(
                    importPreview.flatMap(entry => (entry.facultyNames && Array.isArray(entry.facultyNames)) ? entry.facultyNames : [])
                  )
                );
                if (uniqueNames.length === 0) return null;

                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-1">
                    {uniqueNames.map(name => {
                      const res = facultyResolutions[name];
                      const isResolved = Boolean(res);
                      const isUnassigned = res && res.id === null;

                      return (
                        <div
                          key={name}
                          className={`flex items-center justify-between p-2.5 rounded-lg border bg-white text-xs ${
                            isResolved
                              ? isUnassigned
                                ? 'border-gray-200 text-gray-700'
                                : 'border-emerald-200 text-emerald-900 bg-emerald-50/20'
                              : 'border-amber-200 text-amber-900 bg-amber-50/40'
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="font-semibold truncate">{name}</div>
                            <div className="text-[11px] text-gray-500 truncate">
                              {isResolved
                                ? isUnassigned
                                  ? 'Marked as Unassigned'
                                  : `→ ${res.name}${res.email ? ` (${res.email})` : ''}`
                                : 'Needs matching or account creation'}
                            </div>
                          </div>
                          <div className="flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => openResolveModal(name)}
                              className={`px-2.5 py-1 rounded font-medium transition-colors ${
                                isResolved
                                  ? 'border border-gray-200 text-gray-600 hover:bg-gray-100'
                                  : 'bg-indigo-600 text-white hover:bg-indigo-700'
                              }`}
                            >
                              {isResolved ? 'Change' : 'Resolve'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Preview Section */}
          {importPreview.length > 0 && !importLoading && (
            <>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-gray-900">Preview</h3>
                <button
                  onClick={handleCancelImport}
                  className="text-xs font-semibold text-gray-500 hover:text-gray-400"
                >
                  Cancel
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="bg-gray-50">
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">
                        Semester
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">
                        Section
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">
                        Effective Date
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">
                        Day
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">
                        Start Time
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">
                        End Time
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">
                        Subject Code
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">
                        Activity Type
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">
                        Room
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">
                        Faculty from PDF
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500">
                        Resolved Faculty
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {importPreview.map((entry, index) => {
                      const facultyNames: string[] = entry.facultyNames || [];

                      return (
                        <tr key={index} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                          <td className="px-4 py-2 text-sm text-gray-600">{entry.semester || '-'}</td>
                          <td className="px-4 py-2 text-sm text-gray-600">{entry.section || '-'}</td>
                          <td className="px-4 py-2 text-sm text-gray-600">{entry.effectiveDate || '-'}</td>
                          <td className="px-4 py-2 text-sm text-gray-600">{entry.day || '-'}</td>
                          <td className="px-4 py-2 text-sm text-gray-600">{entry.startTime || '-'}</td>
                          <td className="px-4 py-2 text-sm text-gray-600">{entry.endTime || '-'}</td>
                          <td className="px-4 py-2 text-sm text-gray-600">{entry.subjectCode || '-'}</td>
                          <td className="px-4 py-2 text-sm text-gray-600">{entry.activityType || '-'}</td>
                          <td className="px-4 py-2 text-sm text-gray-600">{entry.room || '-'}</td>
                          <td className="px-4 py-2 text-sm text-gray-600">{facultyNames.join(' / ') || '-'}</td>
                          <td className="px-4 py-2 text-sm">
                            {facultyNames.length === 0 ? (
                              <span className="text-gray-400">-</span>
                            ) : (
                              <div className="space-y-1">
                                {facultyNames.map((name, i) => {
                                  const res = facultyResolutions[name];
                                  if (!res) {
                                    return (
                                      <div key={i} className="inline-flex items-center gap-1.5">
                                        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                                          <AlertCircle size={12} />
                                          Unresolved
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => openResolveModal(name)}
                                          className="text-xs text-indigo-600 hover:text-indigo-800 underline font-medium"
                                        >
                                          Resolve
                                        </button>
                                      </div>
                                    );
                                  }
                                  if (res.id === null) {
                                    return (
                                      <div key={i} className="inline-flex items-center gap-1.5">
                                        <span className="inline-flex items-center rounded bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
                                          Unassigned
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => openResolveModal(name)}
                                          className="text-[11px] text-gray-500 hover:text-gray-800 underline"
                                        >
                                          Edit
                                        </button>
                                      </div>
                                    );
                                  }
                                  return (
                                    <div key={i} className="inline-flex items-center gap-1.5">
                                      <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                                        <CheckCircle2 size={12} />
                                        {res.name}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => openResolveModal(name)}
                                        className="text-[11px] text-gray-500 hover:text-gray-800 underline"
                                      >
                                        Change
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="mt-4">
                <button
                  disabled={
                    importLoading ||
                    !activeSemesterId ||
                    !selectedStudentSemester ||
                    !selectedProgram ||
                    !selectedSection ||
                    importInvalidEntries.length > 0 ||
                    subjectsNeedingConfiguration.some(subject => !courseTypeSelections[subject.code]) ||
                    importPreview.some(entry => (entry.facultyNames || []).some((n: string) => !facultyResolutions[n]))
                  }
                  onClick={handleConfirmImport}
                  className="w-flex items-center justify-center gap-2 rounded-2xl border border-green-200 bg-green-100 px-4 py-2.5 text-sm font-semibold text-green-800 hover:bg-green-200 disabled:opacity-60"
                >
                  {importLoading ? <Clock3 size={16} className="animate-spin" /> : ''}
                  {importLoading ? 'Importing...' : 'Confirm Import'}
                </button>
              </div>
            </>
          )}

          {/* Resolve Faculty Modal */}
          {resolvingFacultyName && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
                <div className="flex items-center justify-between border-b pb-3">
                  <div>
                    <h3 className="text-base font-bold text-gray-900">Resolve Faculty Member</h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Name extracted from PDF: <span className="font-semibold text-gray-800">{resolvingFacultyName}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setResolvingFacultyName(null)}
                    className="text-gray-400 hover:text-gray-600 rounded-lg p-1"
                  >
                    <X size={18} />
                  </button>
                </div>

                {/* Advisory Fuzzy Suggestions */}
                {(() => {
                  const item = unresolvedFacultyList.find(u => u.name === resolvingFacultyName);
                  const suggestions = item?.suggestions || [];
                  if (suggestions.length === 0) return null;

                  return (
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-gray-700">Recommended Matches (Advisory):</div>
                      <div className="space-y-1.5">
                        {suggestions.map(s => (
                          <div
                            key={s.id}
                            className="flex items-center justify-between p-2.5 rounded-xl border border-blue-100 bg-blue-50/50 hover:bg-blue-100/60 transition-colors"
                          >
                            <div>
                              <div className="text-xs font-semibold text-gray-900">{s.name}</div>
                              <div className="text-[11px] text-gray-500">
                                {s.department ? `Dept: ${s.department}` : 'Faculty Member'}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleAssignFaculty(resolvingFacultyName, { id: s.id, name: s.name })}
                              className="px-3 py-1 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                            >
                              Select
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {/* Faculty Search & Autocomplete */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-gray-700">Search System Faculty:</label>
                  <div className="relative">
                    <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
                    <input
                      type="text"
                      value={facultySearchQuery}
                      onChange={e => handleSearchFaculty(e.target.value)}
                      placeholder="Search by faculty name or email..."
                      className="w-full pl-9 pr-3 py-2 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  {searchingFaculty && (
                    <div className="text-xs text-gray-500 flex items-center gap-1.5 py-1">
                      <Clock3 size={12} className="animate-spin" /> Searching...
                    </div>
                  )}

                  {facultySearchResults.length > 0 && (
                    <div className="max-h-48 overflow-y-auto border rounded-xl divide-y text-xs">
                      {facultySearchResults.map(f => (
                        <div
                          key={f.id}
                          className="flex items-center justify-between p-2.5 hover:bg-gray-50 transition-colors"
                        >
                          <div>
                            <div className="font-semibold text-gray-800">{f.name}</div>
                            {f.email && <div className="text-[11px] text-gray-500">{f.email}</div>}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAssignFaculty(resolvingFacultyName, { id: f.id, name: f.name, email: f.email })}
                            className="px-2.5 py-1 rounded-lg border border-indigo-200 text-indigo-700 font-semibold hover:bg-indigo-50"
                          >
                            Assign
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Options: Unassigned or Create New */}
                <div className="pt-2 border-t flex flex-col sm:flex-row items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleAssignFaculty(resolvingFacultyName, { id: null, name: 'Unassigned' })}
                    className="w-full sm:w-auto px-3 py-2 rounded-xl border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    Mark as Unassigned
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCreateFacultyName(resolvingFacultyName);
                      setCreateFacultyEmail('');
                      setCreateFacultyPassword('Welcome@123');
                      setCreateFacultyDepartment('');
                      setCreateFacultyError(null);
                      setShowCreateFacultyModal(true);
                    }}
                    className="w-full sm:w-auto px-3 py-2 rounded-xl bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 flex items-center justify-center gap-1.5"
                  >
                    <Plus size={14} />
                    Create New Account
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Create New Faculty Modal */}
          {showCreateFacultyModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
                <div className="flex items-center justify-between border-b pb-3">
                  <div>
                    <h3 className="text-base font-bold text-gray-900">Create Faculty Account</h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Register a new faculty member account in the system
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCreateFacultyModal(false)}
                    className="text-gray-400 hover:text-gray-600 rounded-lg p-1"
                  >
                    <X size={18} />
                  </button>
                </div>

                {createFacultyError && (
                  <div className="p-2.5 rounded-xl bg-red-50 text-red-700 text-xs border border-red-200">
                    {createFacultyError}
                  </div>
                )}

                <form onSubmit={handleCreateFaculty} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={createFacultyName}
                      onChange={e => setCreateFacultyName(e.target.value)}
                      placeholder="e.g. Dr. Jane Doe"
                      className="w-full px-3 py-2 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Email Address *</label>
                    <input
                      type="email"
                      required
                      value={createFacultyEmail}
                      onChange={e => setCreateFacultyEmail(e.target.value)}
                      placeholder="faculty@hnnce.in"
                      className="w-full px-3 py-2 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Initial Password *</label>
                    <input
                      type="text"
                      required
                      value={createFacultyPassword}
                      onChange={e => setCreateFacultyPassword(e.target.value)}
                      placeholder="Password"
                      className="w-full px-3 py-2 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Department (Optional)</label>
                    <input
                      type="text"
                      value={createFacultyDepartment}
                      onChange={e => setCreateFacultyDepartment(e.target.value)}
                      placeholder="e.g. CSE"
                      className="w-full px-3 py-2 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCreateFacultyModal(false)}
                      className="px-3 py-2 rounded-xl border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={createFacultyLoading}
                      className="px-4 py-2 rounded-xl bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 flex items-center gap-1.5"
                    >
                      {createFacultyLoading && <Clock3 size={14} className="animate-spin" />}
                      Create & Assign
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Help Text */}
          {!importFile && importPreview.length === 0 && (
            <p className="text-xs text-gray-500">
              Upload a PDF timetable to parse and import. The backend will handle
              extraction, validation, and transactional import.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
