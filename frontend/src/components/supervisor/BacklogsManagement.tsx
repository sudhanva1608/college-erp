import { exportReport } from '../../utils/reportExport';
import { notify } from '../../services/notifications';
import React, { useState, useEffect, useRef } from 'react';
import { semesters, students, subjects as loadSubjects } from '../../services/resources';
import { AlertTriangle, Download, FileText, RefreshCw, Loader } from 'lucide-react';
import API, { apiMessage } from '../../services/api';
import { PROGRAM_LABELS, STUDENT_PROGRAMS, type StudentProgram } from '../../constants/program';
import { DropdownSelect } from '../ui/DropdownSelect';

interface ReportStudent {
  id: string;
  email?: string | null;
  name: string;
  program?: StudentProgram;
  currentSemester?: number;
  classGroup?: string;
  numberOfBacklogs: number;
  backlogSubjects: string[];
  totalScore: number;
  vergeStatus: 'SAFE' | 'AT_RISK';
  atRiskSubjects: string[];
  subjects: {
    subjectCode: string;
    subjectName: string;
    cie1: number | null;
    cie2: number | null;
    cie3: number | null;
    assignment: number | null;
    lab: number | null;
    total: number;
    isVerge: boolean;
  }[];
}

interface Props {}

export const BacklogsManagement: React.FC<Props> = () => {
  const [data, setData] = useState<ReportStudent[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [subjectNames, setSubjectNames] = useState<Record<string, string>>({});

  // Filters State (simplified for backlogs only)
  const [filters, setFilters] = useState({
    semesterNumber: '',
    program: '',
    classGroup: ''
  });
  const [semesterNumbers, setSemesterNumbers] = useState<number[]>([]);

  const fetchSemesterOptions = async () => {
    try {
      const [semesterResponse, studentResponse, subjectResponse] = await Promise.all([
        semesters(),
        students(),
        loadSubjects()
      ]);
      const subjects = subjectResponse;
      setSubjectNames(Object.fromEntries(subjects.map((subject) => [subject.code.toUpperCase(), subject.name])));
      const activeSemester = semesterResponse.find(semester => semester.status === 'ACTIVE');
      const activeSemesterNumbers = new Set<number>();
      if (activeSemester) {
        studentResponse.forEach(student => {
          const enrollment = student.enrollments?.find(item => item.semesterId === activeSemester.id);
          if (enrollment?.semesterNumber) activeSemesterNumbers.add(enrollment.semesterNumber);
        });
      }
      const numbers = Array.from(activeSemesterNumbers).sort((a, b) => a - b);
      setSemesterNumbers(numbers);
      setFilters(previous => ({
        ...previous,
        semesterNumber: previous.semesterNumber && numbers.includes(Number(previous.semesterNumber))
          ? previous.semesterNumber
          : ''
      }));
    } catch (err) {
      console.error('Failed to load active semester student options:', err);
      setError('Unable to load semester filters.');
    }
  };

  // Fetch backlogs report (using the verge-of-backlog endpoint but displaying actual backlog data)
  const requestId = useRef(0);
  const fetchBacklogsReport = async (e?: React.MouseEvent) => {
    const request = ++requestId.current;
    if (e) {
      setData([]);
      setHasSearched(true);
    }
    setLoading(true);
    setError(null);
    try {
      await fetchSemesterOptions();
      const queryParams = new URLSearchParams();
      if (filters.program) queryParams.append('program', filters.program);
      if (filters.classGroup) queryParams.append('classGroup', filters.classGroup);
      // Always show students with backlogs when generating report
      queryParams.append('hasBacklogs', 'yes');
      const response = await API.get<ReportStudent[]>(`/reports/verge-of-backlog?${queryParams.toString()}`);
      if (request !== requestId.current) return;
      setData(response.data || []);
    } catch (err) {
      if (request !== requestId.current) return;
      setError(apiMessage(err, 'Failed to load backlogs data'));
    } finally {
      if (request === requestId.current) setLoading(false);
    }
  };

  const handleUpdateBacklog = async (studentId: string, newCountStr: string) => {
    const newCount = parseInt(newCountStr, 10);
    if (isNaN(newCount)) return;
    const previousCount = data.find(student => student.id === studentId)?.numberOfBacklogs ?? 0;

    // Optimistically update the UI
    setData(prev => prev.map(s => s.id === studentId ? { ...s, numberOfBacklogs: newCount } : s));

    try {
      await API.put(`/reports/backlogs/${studentId}`, { numberOfBacklogs: newCount });
    } catch (err) {
      console.error('Failed to update backlog count', err);
      // Revert optimistic update on error
      setData(prev => prev.map(s => s.id === studentId ? { ...s, numberOfBacklogs: previousCount } : s));
      setError('Failed to update backlog count. Please try again.');
    }
  };

  const handleUpdateBacklogSubjects = async (studentId: string, newSubjectsStr: string) => {
    const newSubjects = newSubjectsStr.split(',').map(s => s.trim().toUpperCase()).filter(s => s);
    const newCount = newSubjects.length;

    const previousSubjects = data.find(student => student.id === studentId)?.backlogSubjects ?? [];
    const previousCount = data.find(student => student.id === studentId)?.numberOfBacklogs ?? 0;

    // Optimistically update the UI
    setData(prev => prev.map(s => s.id === studentId ? { ...s, backlogSubjects: newSubjects, numberOfBacklogs: newCount } : s));

    try {
      await API.put(`/reports/backlogs/${studentId}`, { numberOfBacklogs: newCount, backlogSubjects: newSubjects });
    } catch (err) {
      console.error('Failed to update backlog subjects', err);
      // Revert optimistic update on error
      setData(prev => prev.map(s => s.id === studentId ? { ...s, backlogSubjects: previousSubjects, numberOfBacklogs: previousCount } : s));
      setError('Failed to update backlog subjects. Please try again.');
    }
  };

  const formatBacklogSubjects = (codes: string[] = []) =>
    codes.map((code) => {
      const name = subjectNames[code.toUpperCase()];
      return name ? `${name} (${code})` : code;
    });

  // Extract all unique subject codes for table headers
  // Export to PDF
  const download = async (format: 'pdf' | 'docx') => {
    let head: string[][] = [];
    let tableData: (string | number)[][] = [];

    head = [['ID', 'Name', 'Current Sem', 'Section', '# Backlogs', 'Backlog Subjects']];
    tableData = displayedData.map(s => [
      s.email ? s.email.toUpperCase() : '-',
      s.name,
      s.currentSemester || '-',
      s.classGroup || '-',
      s.numberOfBacklogs,
      formatBacklogSubjects(s.backlogSubjects).join(', ') || '-'
    ]);

    await exportReport({
      title: 'Backlogs Report',
      filename: 'backlogs-report',
      headers: head[0],
      rows: tableData,
    }, format);
  };

  const handleFilterChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    if (name !== 'semesterNumber') {
      requestId.current++;
      setData([]);
      setLoading(false);
      setHasSearched(false);
    }
    setFilters(prev => ({ ...prev, [name]: value }));
  };

  useEffect(() => {
    fetchBacklogsReport(); // Auto-fetch on initial load
  }, []);

  const displayedData = filters.semesterNumber
    ? data.filter(student => student.currentSemester === Number(filters.semesterNumber))
    : data;
  const displayedTotalBacklogs = displayedData.reduce((sum, student) => sum + (student.numberOfBacklogs || 0), 0);
  const studentsWithBacklogs = displayedData.filter(student => student.numberOfBacklogs > 0).length;

  return (
    <div className="min-h-full bg-gray-50/50">
      <div className="w-full space-y-6 pb-8">

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Backlogs Management</h1>
            <p className="mt-1 text-sm text-gray-500">View, manage, and export student backlog records.</p>

          </div>

        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-orange-50 rounded-2xl p-6 border border-orange-100 shadow-sm">
            <p className="text-xs font-semibold text-orange-600 tracking-wide uppercase">
              Students with Backlogs
            </p>
            <p className="mt-2 text-3xl font-bold text-orange-700">{studentsWithBacklogs}</p>
          </div>
          <div className="bg-blue-50 rounded-2xl p-6 border border-blue-100 shadow-sm">
            <p className="text-xs font-semibold text-blue-600 tracking-wide uppercase">
              Total Backlogs
            </p>
            <p className="mt-2 text-3xl font-bold text-blue-700">{displayedTotalBacklogs}</p>
          </div>

        </div>

        {/* Filters */}
        <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-gray-900">Backlogs Filters</h2>
              <p className="text-xs text-gray-500 mt-0.5">Filter students to view and manage their backlog records.</p>

            </div>

          </div>

          {/* Filters Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Semester</label>
              <DropdownSelect
                name="semesterNumber"
                value={filters.semesterNumber}
                onChange={handleFilterChange}
                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 bg-gray-50 focus:outline-none focus:border-blue-500"
              >
                <option value="">All Semesters (Currently Active)</option>
                {semesterNumbers.map(number => (
                  <option key={number} value={number}>
                    {number}{number === 1 ? 'st' : number === 2 ? 'nd' : number === 3 ? 'rd' : 'th'} Sem students
                  </option>
                ))}
              </DropdownSelect>

            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Program</label>
              <DropdownSelect
                name="program"
                value={filters.program}
                onChange={handleFilterChange}
                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 bg-gray-50 focus:outline-none focus:border-blue-500"
              >
                <option value="">All Programs</option>
                {STUDENT_PROGRAMS.map(program => <option key={program} value={program}>{PROGRAM_LABELS[program]}</option>)}
              </DropdownSelect>

            </div>
            <div className="min-w-0">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Section</label>
              <input
                type="text"
                name="classGroup"
                placeholder="e.g. CSE-A"
                value={filters.classGroup}
                onChange={handleFilterChange}
                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 bg-gray-50 focus:outline-none focus:border-blue-500"
              />

            </div>


          </div>

          {/* Actions Row */}
          <div className="flex flex-wrap items-center justify-start gap-2">
            <button
              onClick={fetchBacklogsReport}
              disabled={loading}
              className="glossy-action inline-flex h-11 min-w-[14rem] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              {loading ? 'Loading...' : 'Generate Backlogs Report'}
            </button>
            <button onClick={() => download('pdf').catch(() => notify('Unable to export this report.', 'error'))} disabled={displayedData.length === 0} title={displayedData.length === 0 ? 'Generate a report first' : 'Export the current backlogs report'} className="glossy-action inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-blue-300 bg-blue-100 px-4 py-2.5 text-sm font-semibold text-blue-800 shadow-sm hover:bg-blue-200 transition-colors disabled:cursor-not-allowed disabled:opacity-50">
              <Download size={16} /> PDF
            </button>
            <button onClick={() => download('docx').catch(() => notify('Unable to export this report.', 'error'))} disabled={displayedData.length === 0} title={displayedData.length === 0 ? 'Generate a report first' : 'Export the current backlogs report'} className="glossy-action inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-green-300 bg-green-100 px-4 py-2.5 text-sm font-semibold text-green-800 shadow-sm hover:bg-green-200 transition-colors disabled:cursor-not-allowed disabled:opacity-50">
              <FileText size={16} /> Word
            </button>
          </div>

          {/* Gradecard Upload Row */}
          <div className="flex flex-col sm:flex-row items-center gap-3 pt-4 border-t border-gray-100">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Upload Gradecard (PDF/Excel/Word)</label>
              <div className="flex items-center gap-2">
                <input
                  type="file"
                  accept=".pdf,.xlsx,.xls,.doc,.docx"
                  multiple
                  id="gradecard-upload"
                  className="block w-full text-sm text-gray-900 border border-gray-200 rounded-xl cursor-pointer bg-gray-50 focus:outline-none file:mr-4 file:py-2.5 file:px-4 file:rounded-l-xl file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 transition-colors"
                />
                <button
                  onClick={async () => {
                    const fileInput = document.getElementById('gradecard-upload') as HTMLInputElement;
                    const files = Array.from(fileInput?.files || []);
                    if (files.length === 0) {
                      notify('Please select at least one file first.', 'warning');
                      return;
                    }

                    const formData = new FormData();
                    files.forEach(file => formData.append('files', file));

                    try {
                      setLoading(true);
                      // Step 1: Upload and parse
                      const uploadRes = await API.post('/backlogs/upload', formData);

                      // Step 2: Process the parsed data
                      const processRes = await API.post('/backlogs/process', {
                        gradecardData: { students: uploadRes.data.students }
                      });

                      notify(processRes.data.message || `Successfully processed ${processRes.data.processedStudents.length} student records with backlogs!`, 'success');
                      // Reset file input
                      fileInput.value = '';
                      // Refresh the report
                      fetchBacklogsReport();
                    } catch (err) {
                      console.error('Error uploading gradecard:', err);
                      notify(apiMessage(err, 'Failed to upload gradecard. Please try again.'), 'error');
                    } finally {
                      setLoading(false);
                    }
                  }}
                  disabled={loading}
                  className="inline-flex h-[42px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? <Loader className="animate-spin" size={16} /> : <FileText size={16} />}
                  Process Upload
                </button>
              </div>
              <p className="text-xs text-gray-400 mt-1.5">Select one or more files. USNs/names are matched automatically and 'F' grades update each student's backlog record.</p>
            </div>
          </div>

        </div>

        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertTriangle size={17} className="mt-0.5 flex-shrink-0" />
            {error}

          </div>
        )}

        <div tabIndex={0} role="region" aria-label="Backlogs report" className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden overflow-x-auto pb-4">
          {loading ? (
            <div className="text-center py-12">

              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto mb-4"></div>
              <p className="text-gray-500 text-sm">Loading backlogs data...</p>

            </div>
          ) : !hasSearched ? (
            <div className="text-center py-16">
              <FileText size={48} className="mx-auto mb-4 text-gray-200" aria-hidden="true" />
              <p className="text-lg font-medium text-gray-900">Ready to Generate Backlogs Report</p>
              <p className="mt-1 text-sm text-gray-500 max-w-sm mx-auto">Set your filters above, then click Generate Backlogs Report to fetch the data.</p>

            </div>
          ) : displayedData.length === 0 ? (
            <div className="text-center py-16">
              <FileText size={32} className="mx-auto mb-3 text-gray-300" aria-hidden="true" />
              <p className="font-medium text-gray-700">No students match these filters</p>
              <p className="mt-1 text-sm text-gray-500">Try broadening the filters.</p>

            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-max">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-100">
                  <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">ID</th>
                  <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Name</th>
                  <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Current Sem</th>
                  <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Section</th>
                  <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider"># Backlogs</th>
                  <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Backlog Subjects</th>
                  <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 bg-white">
                {displayedData.map((student) => (
                  <tr key={student.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-6 py-4 text-sm font-medium text-gray-900">{student.email ? student.email.toUpperCase() : '—'}</td>
                    <td className="px-6 py-4 text-sm text-gray-700 whitespace-nowrap">{student.name}</td>
                    <td className="px-6 py-4 text-sm text-gray-700">{student.currentSemester || '-'}</td>
                    <td className="px-6 py-4 text-sm text-gray-700">{student.classGroup || '-'}</td>
                    <td className="px-6 py-4 text-sm font-semibold text-red-600">{student.numberOfBacklogs > 0 ? student.numberOfBacklogs : '-'}</td>
                    <td className="px-6 py-4">
                      <div className="min-w-56 space-y-2">
                        {student.backlogSubjects?.length ? (
                          <ul className="flex flex-wrap gap-1.5" aria-label={`Backlog subjects for ${student.name}`}>
                            {formatBacklogSubjects(student.backlogSubjects).map((subject, index) => (
                              <li
                                key={`${student.backlogSubjects[index]}-${index}`}
                                title={subject}
                                className="max-w-64 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-900"
                              >
                                <span className="block truncate">{subject}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-sm text-gray-400">No subjects listed</span>
                        )}
                        <input
                          type="text"
                          key={student.backlogSubjects?.join(', ') || 'empty'}
                          defaultValue={student.backlogSubjects?.join(', ') || ''}
                          aria-label={`Edit backlog subject codes for ${student.name}`}
                          onBlur={(event) => {
                            if (event.target.value !== (student.backlogSubjects?.join(', ') || '')) {
                              handleUpdateBacklogSubjects(student.id, event.target.value);
                            }
                          }}
                          className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="Enter codes, separated by commas"
                        />
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <input
                        type="number"
                        min="0"
                        key={`num-${student.numberOfBacklogs}`}
                        defaultValue={student.numberOfBacklogs}
                        onBlur={(event) => {
                          if (event.target.value !== String(student.numberOfBacklogs)) {
                            handleUpdateBacklog(student.id, event.target.value);
                          }
                        }}
                        className={`w-20 rounded border px-2 py-1 text-center font-semibold focus:outline-none focus:ring-2 ${
                          student.numberOfBacklogs === 0
                            ? 'border-green-300 bg-green-50 text-green-700'
                            : 'border-red-300 bg-red-50 text-red-700'
                        }`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

        </div>

      </div>

    </div>
  );
};
