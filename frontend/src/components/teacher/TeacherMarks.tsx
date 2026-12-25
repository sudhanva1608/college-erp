import { ErrorState } from '../Feedback';
import { teachingSubjects, type TeachingSubject } from '../../services/resources';
import { notify } from '../../services/notifications';
import { useState, useEffect, useRef } from 'react';
import { Save, CheckCircle2, Download, Upload } from 'lucide-react';
import API from '../../services/api';
const parseExcelFile = (file: File) => import('../../utils/excelParser').then(m => m.parseExcelFile(file));
import { DropdownSelect } from '../ui/DropdownSelect';

const STANDALONE_ASSESSMENTS = [
  { id: 'cie1', label: 'CIE-1', max: 50 },
  { id: 'cie2', label: 'CIE-2', max: 50 },
  { id: 'cie3', label: 'CIE-3', max: 50 },
  { id: 'assignment', label: 'Assignment', max: 25 },
];

const INTEGRATED_ASSESSMENTS = [
  { id: 'cie1', label: 'CIE-1', max: 50 },
  { id: 'cie2', label: 'CIE-2', max: 50 },
  { id: 'cie3', label: 'CIE-3', max: 50 },
  { id: 'assignment', label: 'Assignment', max: 10 },
  { id: 'lab', label: 'Lab', max: 25 },
];

type MarksMap = Record<string, string>; // Maps roll -> score string


interface StudentMarkItem {
  roll: string;
  name: string;
  usn?: string;
  score: number | null;
}

const getStudentInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export const TeacherMarks: React.FC = () => {
  const [subjects, setSubjects] = useState<TeachingSubject[]>([]);
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedAssessment, setSelectedAssessment] = useState('cie1');
  const [students, setStudents] = useState<StudentMarkItem[]>([]);
  const [marks, setMarks] = useState<MarksMap>({});
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  // Fetch subjects taught by the teacher
  useEffect(() => {
    const fetchSubjects = async () => {
      try {
        const res = await teachingSubjects();
        setSubjects(res);
        if (res.length > 0) {
          setSelectedClass(`${res[0].code}|${res[0].classGroup}`);
        }
      } catch (err) {
        setError('Unable to load assigned subjects.');
      } finally {
        setLoading(false);
      }
    };
    fetchSubjects();
  }, [attempt]);

  // Fetch student marks roster when class or assessment type changes
  const rosterRequest = useRef(0);
  const [rosterLoading, setRosterLoading] = useState(false);
  const fetchMarksRoster = async () => {
    if (!selectedClass || !selectedAssessment) return;
    const request = ++rosterRequest.current;
    setRosterLoading(true);
    setStudents([]);
    setMarks({});
    setSaved(false);
    try {
      const selectedSubject = subjects.find((subject) => `${subject.code}|${subject.classGroup}` === selectedClass);
      if (!selectedSubject) return;
      const res = await API.get<{ students: StudentMarkItem[] }>(`/marks/teacher/${encodeURIComponent(selectedSubject.code)}/${selectedAssessment}?classGroup=${encodeURIComponent(selectedSubject.classGroup)}`);
      if (request !== rosterRequest.current) return;
      const roster = [...res.data.students].sort((a: StudentMarkItem, b: StudentMarkItem) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) ||
        (a.usn || '').localeCompare(b.usn || '', undefined, { sensitivity: 'base' }) ||
        a.roll.localeCompare(b.roll, undefined, { sensitivity: 'base' })
      );
      setStudents(roster);
      setMarks(
        Object.fromEntries(
          roster.map((s) => [s.roll, s.score !== null ? String(s.score) : ''])
        )
      );
    } catch (err) {
      if (request === rosterRequest.current) setError('Unable to load the marks roster.');
    } finally {
      if (request === rosterRequest.current) setRosterLoading(false);
    }
  };

  useEffect(() => {
    fetchMarksRoster();
    return () => { rosterRequest.current++; };
  }, [selectedClass, selectedAssessment, subjects, attempt]);

  const currentSubject = subjects.find((subject) => `${subject.code}|${subject.classGroup}` === selectedClass);
  const activeAssessments = currentSubject?.type === 'INTEGRATED'
    ? INTEGRATED_ASSESSMENTS
    : STANDALONE_ASSESSMENTS;

  // Reset selected assessment if it is not valid for the current subject type
  useEffect(() => {
    if (activeAssessments.length > 0 && !activeAssessments.some(a => a.id === selectedAssessment)) {
      setSelectedAssessment(activeAssessments[0].id);
    }
  }, [selectedClass, activeAssessments, selectedAssessment]);

  const assessment = activeAssessments.find(a => a.id === selectedAssessment) || activeAssessments[0];

  const updateMark = (roll: string, value: string) => {
    const num = parseInt(value);
    if (value !== '' && (isNaN(num) || num < 0 || num > assessment.max)) return;
    setSaved(false);
    setMarks(prev => ({ ...prev, [roll]: value }));
  };

  const ASSESSMENT_COLUMN_PATTERNS = [
    { id: 'cie1', patterns: [/^(cie1|cia1|ia1|cie-1|internal 1)$/i] },
    { id: 'cie2', patterns: [/^(cie2|cia2|ia2|cie-2|internal 2)$/i] },
    { id: 'cie3', patterns: [/^(cie3|cia3|ia3|cie-3|internal 3)$/i] },
    { id: 'assignment', patterns: [/^(assignment|assign|assignment 1|assign1)$/i] },
    { id: 'lab', patterns: [/^(lab|laboratory)$/i] },
  ];

  const findAssessmentColumns = (headers: string[]) => {
    const found: { id: string; key: string; max: number }[] = [];
    for (const header of headers) {
      const h = String(header).trim();
      if (!h) continue;
      const match = ASSESSMENT_COLUMN_PATTERNS.find((c) => c.patterns.some((p) => p.test(h)));
      if (match && !found.some((f) => f.id === match.id)) {
        found.push({ id: match.id, key: h, max: activeAssessments.find((a) => a.id === match.id)?.max ?? 50 });
      }
    }
    return found;
  };

  const handleExcelUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    parseExcelFile(file).then(async (rows) => {
      try {
        const headers = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
        const assessmentCols = findAssessmentColumns(headers);

        const rollKey = Object.keys(rows[0] ?? {}).find((k) =>
          /^(roll|id|usn|student\s*id|roll\s*no|roll\s*number|rollno)$/i.test(k)
        );

        // Legacy path: single-assessment upload into the currently selected assessment
        if (assessmentCols.length === 0) {
          if (!rollKey) throw new Error('No Roll No / USN column found');
          const scoreKey = Object.keys(rows[0] ?? {}).find((k) =>
            /^(mark|marks|score|cie|cie1|cie2|cie3|ia1|ia2|ia3|ia-1|ia-2|ia-3|assignment|lab)$/i.test(k) ||
            k.toLowerCase() === selectedAssessment.toLowerCase()
          );
          if (!scoreKey) throw new Error('No marks column found');

          const newMarks = { ...marks };
          let matchCount = 0;

          rows.forEach((row) => {
            const rollVal = String(row[rollKey]).trim().toUpperCase();
            const scoreVal = String(row[scoreKey]).trim();
            const scoreNum = parseFloat(scoreVal);

            const targetStudent = students.find((s) => s.usn?.toUpperCase() === rollVal || s.roll.toUpperCase() === rollVal);
            if (targetStudent && !isNaN(scoreNum) && scoreNum >= 0 && scoreNum <= assessment.max) {
              newMarks[targetStudent.roll] = String(scoreNum);
              matchCount++;
            }
          });

          setMarks(newMarks);
          setSaved(false);
          notify(`Successfully imported ${matchCount} student marks from Excel sheet!`, 'success');
          return;
        }

        // Multi-column path (e.g. re-upload of the exported sheet): save each
        // assessment column to its own mark type in the system.
        if (!rollKey) throw new Error('No Roll No / USN column found');

        const savedByType: Record<string, number> = {};
        for (const col of assessmentCols) {
          const records: { studentId: string; score: number }[] = [];

          rows.forEach((row) => {
            const rollVal = String(row[rollKey] ?? '').trim().toUpperCase();
            if (!rollVal) return;

            const targetStudent = students.find(
              (s) => s.usn?.toUpperCase() === rollVal || s.roll.toUpperCase() === rollVal
            );
            if (!targetStudent) return;

            const scoreNum = parseFloat(String(row[col.key] ?? '').trim());
            if (isNaN(scoreNum) || scoreNum < 0 || scoreNum > col.max) return;

            records.push({ studentId: targetStudent.roll, score: scoreNum });
          });

          if (records.length === 0) continue;

          await API.post('/marks/teacher', {
            subjectCode: currentSubject?.code,
            classGroup: currentSubject?.classGroup,
            type: col.id,
            maxScore: col.max,
            records,
          });

          savedByType[col.id] = records.length;
        }

        await fetchMarksRoster();

        const summary = Object.entries(savedByType)
          .map(([type, count]) => `${type}: ${count}`)
          .join(', ') || 'no matching columns';
        notify(`Marks imported and saved to the system (${summary}).`, 'success');
      } catch (err) {
        console.error('Error importing Excel marks:', err);
        notify('Failed to import marks. Ensure the sheet has Roll No / USN and recognized columns (CIE-1, CIE-2, CIE-3, Assignment, Lab).', 'error');
      }
      // Reset file input value to allow re-upload of same file
      e.target.value = '';
    }).catch((err) => {
      console.error('Error parsing Excel file:', err);
      notify('Failed to parse Excel file. Please ensure it has Roll No and Marks columns.', 'error');
      e.target.value = '';
    });
  };

  const handleExportExcel = async () => {
    if (!selectedClass || exporting) return;

    setExporting(true);
    try {
      const response = await API.get(
        `/marks/teacher/${encodeURIComponent(currentSubject?.code || '')}/export-excel?classGroup=${encodeURIComponent(currentSubject?.classGroup || '')}`,
        { responseType: 'blob' },
      );
      const blob = new Blob([response.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${selectedClass.replace(/[^a-z0-9]+/gi, '-')}-marks.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error exporting marks to Excel:', err);
      notify('Failed to export Excel sheet.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleSave = async () => {
    if (!selectedClass || saving || rosterLoading || !students.length) return;
    setSaving(true);
    try {
      const records = Object.entries(marks).map(([roll, scoreStr]) => ({
        studentId: roll,
        score: scoreStr === '' ? null : Number(scoreStr),
      }));

      await API.post('/marks/teacher', {
        subjectCode: currentSubject?.code,
        classGroup: currentSubject?.classGroup,
        type: selectedAssessment,
        maxScore: assessment.max,
        records,
      });

      setSaved(true);
    } catch (err) {
      console.error('Error saving marks:', err);
      notify('Failed to save marks.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async () => {
    if (!selectedClass || exporting) return;

    setExporting(true);
    try {
      const response = await API.get(
        `/marks/teacher/${encodeURIComponent(currentSubject?.code || '')}/${encodeURIComponent(selectedAssessment)}/export?classGroup=${encodeURIComponent(currentSubject?.classGroup || '')}`,
        { responseType: 'blob' },
      );
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${selectedClass.replace(/[^a-z0-9]+/gi, '-')}-${selectedAssessment}-marks.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error exporting marks:', err);
      notify('Failed to export marks.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const filled = students.filter(s => marks[s.roll] !== undefined && marks[s.roll] !== '').length;
  const avg = (() => {
    const vals = students.map(s => parseInt(marks[s.roll] ?? '')).filter(v => !isNaN(v));
    return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length * 10) / 10 : null;
  })();

  if (error) return <ErrorState message={error} retry={() => {
    setError('');
    setAttempt(n => n + 1);
  }} />;
  if (loading || rosterLoading) {
    return <div className="p-6 text-center text-gray-500 font-medium">Loading subjects...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Update Internal Marks</h1>
        <p className="text-gray-500 text-sm mt-1">Enter marks for each student. Click a cell to edit.</p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Class</label>
            <div className="relative">
              <DropdownSelect ariaLabel="Class"
                value={selectedClass}
                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => { setSelectedClass(e.target.value); setSaved(false) }}
                className="w-full appearance-none px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-900 bg-gray-50 focus:outline-none focus:border-blue-500 pr-10"
              >
                {subjects.map(c => <option key={`${c.code}|${c.classGroup}`} value={`${c.code}|${c.classGroup}`}>{c.code} — {c.name} ({c.classGroup})</option>)}
              </DropdownSelect>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Assessment</label>
            <div className="flex gap-2 flex-wrap">
              {activeAssessments.map(a => (
                <button
                  key={a.id}
                  aria-pressed={a.id === selectedAssessment}
                  onClick={() => { setSelectedAssessment(a.id); setSaved(false) }}
                  className={`px-4 py-2 rounded-xl text-sm font-semibold border ${
                    selectedAssessment === a.id
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-gray-50 text-gray-600 border-gray-200 hover:border-blue-300'
                  }`}
                >
                  {a.label} <span className="opacity-60 text-xs">/{a.max}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-sm">
        <div className="bg-white rounded-xl border border-gray-100 px-4 py-3 shadow-sm">
          <span className="text-gray-500">Filled: </span>
          <span className="font-semibold text-gray-900">{filled}/{students.length}</span>
        </div>
        {avg !== null && (
          <div className="bg-white rounded-xl border border-gray-100 px-4 py-3 shadow-sm">
            <span className="text-gray-500">Class avg: </span>
            <span className="font-semibold text-gray-900">{avg}/{assessment.max}</span>
          </div>
        )}
        <div className="bg-white rounded-xl border border-gray-100 px-4 py-3 shadow-sm">
          <span className="text-gray-500">Max marks: </span>
          <span className="font-semibold text-gray-900">{assessment.max}</span>
        </div>
      </div>

      {/* Keep the mark actions above the roster so they stay easy to reach. */}
      <div className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:flex-row sm:flex-wrap sm:items-center">
        <button
          onClick={handleSave}
          disabled={saving || saved || rosterLoading || !students.length}
          className={`flex w-full items-center justify-center gap-2 rounded-xl border px-5 py-2.5 text-sm font-semibold transition-colors sm:w-auto ${
            saved
              ? 'border-emerald-200 bg-emerald-100 text-emerald-800'
              : 'border-blue-200 bg-blue-100 text-blue-800 hover:bg-blue-200 disabled:opacity-60'
          }`}
        >
          <Save size={16} />
          {saving ? 'Saving...' : saved ? 'Saved!' : 'Save Marks'}
        </button>
        <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-5 py-2.5 text-sm font-semibold text-amber-800 transition-colors hover:bg-amber-100 sm:w-auto">
          <Upload size={16} />
          Upload Marks Excel
          <input
            type="file"
            accept=".xlsx,.xls"
            onChange={handleExcelUpload}
            className="hidden"
          />
        </label>
        <button
          onClick={handleExport}
          disabled={exporting || !selectedClass}
          className="glossy-action flex w-full items-center justify-center gap-2 rounded-xl border border-blue-300 bg-blue-100 px-5 py-2.5 text-sm font-semibold text-blue-800 transition-colors hover:bg-blue-200 disabled:opacity-60 sm:w-auto"
        >
          <Download size={16} />
          {exporting ? 'Exporting...' : 'Export Marks PDF'}
        </button>
        <button
          onClick={handleExportExcel}
          disabled={exporting || !selectedClass}
          className="glossy-action flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-2.5 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:opacity-60 sm:w-auto"
        >
          <Download size={16} />
          {exporting ? 'Exporting...' : 'Export Excel'}
        </button>
        {saved && (
          <span role="status" className="flex items-center gap-1.5 text-sm font-medium text-green-700 sm:ml-auto">
            <CheckCircle2 size={14} />
            Marks updated successfully
          </span>
        )}
      </div>

      {/* Marks table */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <div>
            <span className="font-semibold text-gray-900">{assessment.label}</span>
            <span className="text-gray-400 text-sm ml-2">— out of {assessment.max}</span>
          </div>
        </div>
        <div className="divide-y divide-gray-100">
          {students.map((s, i) => {
            const val = marks[s.roll] ?? '';
            const num = parseInt(val);
            const pct = !isNaN(num) ? num / assessment.max : null;
            return (
              <div key={s.roll} className="flex flex-nowrap items-center gap-2 sm:gap-4 px-4 sm:px-6 py-4 hover:bg-gray-50">
                <span className="text-xs text-gray-400 w-5 flex-shrink-0 font-mono">{String(i + 1).padStart(2, '0')}</span>
                <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center overflow-hidden whitespace-nowrap text-xs font-bold text-blue-700 flex-shrink-0">
                  {getStudentInitials(s.name)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-gray-900 truncate">{s.name}</div>
                  <div className="text-xs text-gray-400 font-mono">{s.usn || '—'}</div>
                </div>
                <div className="flex items-center justify-end gap-2 sm:gap-3 flex-shrink-0">
                  {pct !== null && (
                    <div className="hidden sm:block w-20 h-1.5 bg-gray-100 rounded-full">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, pct * 100)}%`,
                          background: pct >= 0.8 ? '#16a34a' : pct >= 0.6 ? '#d97706' : '#dc2626'
                        }}
                      />
                    </div>
                  )}
                  <input
                    type="number"
                    aria-label={`${assessment.label} for ${s.name} (${s.roll})`}
                    min={0}
                    max={assessment.max}
                    value={val}
                    onChange={(e) => updateMark(s.roll, e.target.value)}
                    placeholder="—"
                    className="w-16 text-center px-2 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-900 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 bg-gray-50"
                  />
                  <span className="text-xs text-gray-400">/{assessment.max}</span>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  );
};
