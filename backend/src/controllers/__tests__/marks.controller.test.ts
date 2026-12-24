import assert from 'node:assert/strict';
import test from 'node:test';
import { Writable } from 'node:stream';
import { Workbook } from 'exceljs';
import prisma from '../../prisma/client';
import { getTeacherMarks, exportTeacherMarks, exportTeacherMarksExcel, saveTeacherMarks } from '../marks.controller';
import { AuthRequest } from '../../types';
import { semesterService } from '../../services/SemesterService';

class MockResponse extends Writable {
  statusCode = 200;
  headers: Record<string, string> = {};
  jsonBody: any = null;

  _write(_chunk: any, _encoding: string, callback: () => void) {
    callback();
  }
  status(code: number) {
    this.statusCode = code;
    return this;
  }
  json(body: any) {
    this.jsonBody = body;
    return this;
  }
  setHeader(name: string, value: string) {
    this.headers[name] = value;
  }
}

test('getTeacherMarks: returns student roll as UUID and canonical uppercase USN', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;
  const originalTimetableSlotFindFirst = prisma.timetableSlot.findFirst;
  const originalAssignmentFindFirst = prisma.subjectSectionAssignment.findFirst;
  const originalEnrollmentFindMany = prisma.studentEnrollment.findMany;
  const originalMarkFindMany = prisma.mark.findMany;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
    prisma.timetableSlot.findFirst = originalTimetableSlotFindFirst;
    prisma.subjectSectionAssignment.findFirst = originalAssignmentFindFirst;
    prisma.studentEnrollment.findMany = originalEnrollmentFindMany;
    prisma.mark.findMany = originalMarkFindMany;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    name: 'Odd 2026',
    status: 'ACTIVE',
    startDate: new Date(),
    endDate: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  }) as any;

  let capturedSlotWhere: any = null;
  prisma.timetableSlot.findFirst = (async (args: any) => {
    capturedSlotWhere = args.where;
    return {
      id: 'slot-1',
      subjectCode: 'BCS501',
      classGroup: 'CSE-A',
      semesterId: 'active-sem-uuid',
      teacherId: 'teacher@college.edu',
    };
  }) as any;

  prisma.subjectSectionAssignment.findFirst = (async () => ({
    id: 'assign-1',
    subject: { code: 'BCS501', name: 'Software Engineering', type: 'STANDALONE' },
    theoryFaculty: { name: 'Prof. Alan Turing' },
    labFaculty: null,
  })) as any;

  prisma.studentEnrollment.findMany = (async () => [
    {
      studentId: 'student-uuid-1',
      semesterId: 'active-sem-uuid',
      classGroup: 'CSE-A',
      student: {
        id: 'student-uuid-1',
        name: 'John Doe',
        email: '1hc24cs001',
        role: 'student',
      },
    },
    {
      studentId: 'student-uuid-2',
      semesterId: 'active-sem-uuid',
      classGroup: 'CSE-A',
      student: {
        id: 'student-uuid-2',
        name: 'Jane Smith',
        email: '1hc24cs002',
        role: 'student',
      },
    },
  ]) as any;

  prisma.mark.findMany = (async () => [
    { studentId: 'student-uuid-1', score: 45 },
  ]) as any;

  const req = {
    params: { subjectCode: 'BCS501', assessmentType: 'cie1' },
    query: { classGroup: 'CSE-A' },
    user: {
      id: 'teacher-uuid',
      email: 'teacher@college.edu',
      role: 'teacher',
    },
  } as unknown as AuthRequest;

  let statusCode = 200;
  let jsonResponse: any = null;
  const res = {
    status: (code: number) => {
      statusCode = code;
      return res;
    },
    json: (body: any) => {
      jsonResponse = body;
      return res;
    },
  } as any;

  await getTeacherMarks(req, res);

  assert.strictEqual(statusCode, 200);
  assert.strictEqual(jsonResponse.subjectCode, 'BCS501');
  assert.strictEqual(jsonResponse.classGroup, 'CSE-A');
  assert.strictEqual(jsonResponse.assessmentType, 'cie1');
  assert.strictEqual(jsonResponse.faculty, 'Prof. Alan Turing');
  assert.strictEqual(Array.isArray(jsonResponse.students), true);
  assert.strictEqual(jsonResponse.students.length, 2);

  // Student 1:
  assert.strictEqual(jsonResponse.students[0].roll, 'student-uuid-1', 'Internal UUID preserved in roll');
  assert.strictEqual(jsonResponse.students[0].usn, '1HC24CS001', 'Canonical USN uppercase formatted');
  assert.strictEqual(jsonResponse.students[0].name, 'John Doe');
  assert.strictEqual(jsonResponse.students[0].score, 45);

  // Student 2:
  assert.strictEqual(jsonResponse.students[1].roll, 'student-uuid-2', 'Internal UUID preserved in roll');
  assert.strictEqual(jsonResponse.students[1].usn, '1HC24CS002', 'Canonical USN uppercase formatted');
  assert.strictEqual(jsonResponse.students[1].name, 'Jane Smith');
  assert.strictEqual(jsonResponse.students[1].score, null);
});

test('getTeacherMarks: supervisor bypasses teacherId slot filter', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;
  const originalTimetableSlotFindFirst = prisma.timetableSlot.findFirst;
  const originalAssignmentFindFirst = prisma.subjectSectionAssignment.findFirst;
  const originalEnrollmentFindMany = prisma.studentEnrollment.findMany;
  const originalMarkFindMany = prisma.mark.findMany;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
    prisma.timetableSlot.findFirst = originalTimetableSlotFindFirst;
    prisma.subjectSectionAssignment.findFirst = originalAssignmentFindFirst;
    prisma.studentEnrollment.findMany = originalEnrollmentFindMany;
    prisma.mark.findMany = originalMarkFindMany;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    name: 'Odd 2026',
    status: 'ACTIVE',
  }) as any;

  let capturedSlotWhere: any = null;
  prisma.timetableSlot.findFirst = (async (args: any) => {
    capturedSlotWhere = args.where;
    return {
      id: 'slot-1',
      subjectCode: 'BCS501',
      classGroup: 'CSE-A',
      semesterId: 'active-sem-uuid',
      teacherId: 'other-teacher@college.edu',
    };
  }) as any;

  prisma.subjectSectionAssignment.findFirst = (async () => ({
    id: 'assign-1',
    subject: { code: 'BCS501', name: 'Software Engineering', type: 'STANDALONE' },
    theoryFaculty: { name: 'Prof. Alan Turing' },
  })) as any;

  prisma.studentEnrollment.findMany = (async () => []) as any;
  prisma.mark.findMany = (async () => []) as any;

  for (const supervisorRole of ['dean', 'principal', 'hod']) {
    capturedSlotWhere = null;
    const req = {
      params: { subjectCode: 'BCS501', assessmentType: 'cie1' },
      query: { classGroup: 'CSE-A' },
      user: {
        id: 'supervisor-uuid',
        email: `${supervisorRole}@college.edu`,
        role: supervisorRole,
        ...(supervisorRole === 'hod' ? { department: 'CSE' } : {}),
      },
    } as unknown as AuthRequest;

    let statusCode = 200;
    let jsonResponse: any = null;
    const res = {
      status: (code: number) => {
        statusCode = code;
        return res;
      },
      json: (body: any) => {
        jsonResponse = body;
        return res;
      },
    } as any;

    await getTeacherMarks(req, res);

    assert.strictEqual(statusCode, 200);
    assert.strictEqual(
      capturedSlotWhere.OR,
      undefined,
      `Supervisor ${supervisorRole} must bypass teacherId OR filter`
    );
  }
});

test('exportTeacherMarks: exporting CSE-A vs CSE-B for the same subject selects the requested section', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;
  const originalAssignmentFindFirst = prisma.subjectSectionAssignment.findFirst;
  const originalTimetableSlotFindFirst = prisma.timetableSlot.findFirst;
  const originalEnrollmentFindMany = prisma.studentEnrollment.findMany;
  const originalMarkFindMany = prisma.mark.findMany;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
    prisma.subjectSectionAssignment.findFirst = originalAssignmentFindFirst;
    prisma.timetableSlot.findFirst = originalTimetableSlotFindFirst;
    prisma.studentEnrollment.findMany = originalEnrollmentFindMany;
    prisma.mark.findMany = originalMarkFindMany;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  const capturedAssignmentWheres: any[] = [];
  prisma.subjectSectionAssignment.findFirst = (async (args: any) => {
    capturedAssignmentWheres.push(args.where);
    return {
      id: `assign-${args.where.classGroup}`,
      subject: { code: 'BCS501', name: 'Software Engineering', type: 'STANDALONE' },
      theoryFaculty: { name: 'Prof. Turing' },
      labFaculty: null,
    };
  }) as any;

  prisma.timetableSlot.findFirst = (async (args: any) => ({
    id: `slot-${args.where.classGroup}`,
    classGroup: args.where.classGroup,
  })) as any;

  prisma.studentEnrollment.findMany = (async () => []) as any;
  prisma.mark.findMany = (async () => []) as any;

  for (const section of ['CSE-A', 'CSE-B']) {
    const req = {
      params: { subjectCode: 'BCS501', assessmentType: 'cie1' },
      query: { classGroup: section },
      user: { id: 'dean-uuid', role: 'dean' },
    } as unknown as AuthRequest;

    const res = new MockResponse();
    await exportTeacherMarks(req, res as any);

    assert.strictEqual(res.statusCode, 200);
    assert.match(res.headers['Content-Disposition'] || '', /BCS501-cie1-marks\.pdf/);
  }

  assert.strictEqual(capturedAssignmentWheres[0].classGroup, 'CSE-A', 'First export must target CSE-A');
  assert.strictEqual(capturedAssignmentWheres[1].classGroup, 'CSE-B', 'Second export must target CSE-B');
});

test('exportTeacherMarks: ordinary teachers remain restricted to their authorized assignments', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;
  const originalAssignmentFindFirst = prisma.subjectSectionAssignment.findFirst;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
    prisma.subjectSectionAssignment.findFirst = originalAssignmentFindFirst;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  // Simulate assignment lookup returning null because teacherId does not match theoryFacultyId or labFacultyId
  prisma.subjectSectionAssignment.findFirst = (async (args: any) => {
    assert.strictEqual(args.where.classGroup, 'CSE-B');
    assert.ok(args.where.OR, 'Must filter by teacherId in assignment for non-supervisors');
    return null; // Teacher is not assigned to CSE-B
  }) as any;

  const req = {
    params: { subjectCode: 'BCS501', assessmentType: 'cie1' },
    query: { classGroup: 'CSE-B' },
    user: { id: 'teacher-A-uuid', role: 'teacher' },
  } as unknown as AuthRequest;

  const res = new MockResponse();
  await exportTeacherMarks(req, res as any);

  assert.strictEqual(res.statusCode, 404);
  assert.deepStrictEqual(res.jsonBody, { error: 'Subject section assignment not found' });
});

test('exportTeacherMarks: supervisors cannot export a nonexistent or out-of-scope assignment', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;
  const originalAssignmentFindFirst = prisma.subjectSectionAssignment.findFirst;
  const originalTimetableSlotFindFirst = prisma.timetableSlot.findFirst;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
    prisma.subjectSectionAssignment.findFirst = originalAssignmentFindFirst;
    prisma.timetableSlot.findFirst = originalTimetableSlotFindFirst;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  // Case 1: Assignment itself does not exist
  prisma.subjectSectionAssignment.findFirst = (async () => null) as any;

  const req1 = {
    params: { subjectCode: 'BCS501', assessmentType: 'cie1' },
    query: { classGroup: 'NONEXISTENT' },
    user: { id: 'principal-uuid', role: 'principal' },
  } as unknown as AuthRequest;

  const res1 = new MockResponse();
  await exportTeacherMarks(req1, res1 as any);

  assert.strictEqual(res1.statusCode, 404);
  assert.deepStrictEqual(res1.jsonBody, { error: 'Subject section assignment not found' });

  // Case 2: Assignment exists but timetable slot does not exist in active semester
  prisma.subjectSectionAssignment.findFirst = (async () => ({
    id: 'assign-1',
    subject: { code: 'BCS501', name: 'Software Engineering', type: 'STANDALONE' },
  })) as any;
  prisma.timetableSlot.findFirst = (async () => null) as any;

  const req2 = {
    params: { subjectCode: 'BCS501', assessmentType: 'cie1' },
    query: { classGroup: 'CSE-A' },
    user: { id: 'principal-uuid', role: 'principal' },
  } as unknown as AuthRequest;

  const res2 = new MockResponse();
  await exportTeacherMarks(req2, res2 as any);

  assert.strictEqual(res2.statusCode, 404);
  assert.deepStrictEqual(res2.jsonBody, { error: 'No timetable slot found for this subject and semester' });
});

test('saveTeacherMarks: an enrolled student can have marks saved successfully', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;
  const originalTimetableSlotFindFirst = prisma.timetableSlot.findFirst;
  const originalAssignmentFindFirst = prisma.subjectSectionAssignment.findFirst;
  const originalEnrollmentFindMany = prisma.studentEnrollment.findMany;
  const originalTransaction = prisma.$transaction;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
    prisma.timetableSlot.findFirst = originalTimetableSlotFindFirst;
    prisma.subjectSectionAssignment.findFirst = originalAssignmentFindFirst;
    prisma.studentEnrollment.findMany = originalEnrollmentFindMany;
    prisma.$transaction = originalTransaction;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  prisma.timetableSlot.findFirst = (async () => ({ id: 'slot-1' })) as any;
  prisma.subjectSectionAssignment.findFirst = (async () => ({ id: 'assign-1' })) as any;

  // Student is properly enrolled in active semester and CSE-A
  prisma.studentEnrollment.findMany = (async (args: any) => {
    assert.strictEqual(args.where.semesterId, 'active-sem-uuid');
    assert.strictEqual(args.where.classGroup, 'CSE-A');
    return [{ studentId: 'student-enrolled-uuid' }];
  }) as any;

  let transactionExecuted = false;
  prisma.$transaction = (async () => {
    transactionExecuted = true;
    return [];
  }) as any;

  const req = {
    body: {
      subjectCode: 'BCS501',
      classGroup: 'CSE-A',
      type: 'cie1',
      maxScore: 50,
      records: [{ studentId: 'student-enrolled-uuid', score: 45 }],
    },
    user: { id: 'teacher-uuid', email: 'teacher@college.edu', role: 'teacher' },
  } as unknown as AuthRequest;

  const res = new MockResponse();
  await saveTeacherMarks(req, res as any);

  assert.strictEqual(res.statusCode, 200);
  assert.strictEqual(transactionExecuted, true, 'Transaction must execute for enrolled student');
  assert.deepStrictEqual(res.jsonBody, { message: 'Internal marks saved successfully' });
});

test('saveTeacherMarks: a student from another section is rejected with zero writes', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;
  const originalTimetableSlotFindFirst = prisma.timetableSlot.findFirst;
  const originalAssignmentFindFirst = prisma.subjectSectionAssignment.findFirst;
  const originalEnrollmentFindMany = prisma.studentEnrollment.findMany;
  const originalTransaction = prisma.$transaction;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
    prisma.timetableSlot.findFirst = originalTimetableSlotFindFirst;
    prisma.subjectSectionAssignment.findFirst = originalAssignmentFindFirst;
    prisma.studentEnrollment.findMany = originalEnrollmentFindMany;
    prisma.$transaction = originalTransaction;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  prisma.timetableSlot.findFirst = (async () => ({ id: 'slot-1' })) as any;
  prisma.subjectSectionAssignment.findFirst = (async () => ({ id: 'assign-1' })) as any;

  // Only CSE-A students are returned; submitted student belongs to CSE-B
  prisma.studentEnrollment.findMany = (async () => [
    { studentId: 'student-cse-a-uuid' },
  ]) as any;

  let transactionExecuted = false;
  prisma.$transaction = (async () => {
    transactionExecuted = true;
    return [];
  }) as any;

  const req = {
    body: {
      subjectCode: 'BCS501',
      classGroup: 'CSE-A',
      type: 'cie1',
      maxScore: 50,
      records: [{ studentId: 'student-cse-b-uuid', score: 40 }],
    },
    user: { id: 'teacher-uuid', email: 'teacher@college.edu', role: 'teacher' },
  } as unknown as AuthRequest;

  const res = new MockResponse();
  await saveTeacherMarks(req, res as any);

  assert.strictEqual(res.statusCode, 400);
  assert.strictEqual(transactionExecuted, false, 'No database transaction must occur');
  assert.match(res.jsonBody.error, /not enrolled in class group CSE-A/);
});

test('saveTeacherMarks: a student from another institutional semester is rejected with zero writes', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;
  const originalTimetableSlotFindFirst = prisma.timetableSlot.findFirst;
  const originalAssignmentFindFirst = prisma.subjectSectionAssignment.findFirst;
  const originalEnrollmentFindMany = prisma.studentEnrollment.findMany;
  const originalTransaction = prisma.$transaction;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
    prisma.timetableSlot.findFirst = originalTimetableSlotFindFirst;
    prisma.subjectSectionAssignment.findFirst = originalAssignmentFindFirst;
    prisma.studentEnrollment.findMany = originalEnrollmentFindMany;
    prisma.$transaction = originalTransaction;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  prisma.timetableSlot.findFirst = (async () => ({ id: 'slot-1' })) as any;
  prisma.subjectSectionAssignment.findFirst = (async () => ({ id: 'assign-1' })) as any;

  // Enrollment query filters by active-sem-uuid; student was only enrolled in prior semester
  prisma.studentEnrollment.findMany = (async () => []) as any;

  let transactionExecuted = false;
  prisma.$transaction = (async () => {
    transactionExecuted = true;
    return [];
  }) as any;

  const req = {
    body: {
      subjectCode: 'BCS501',
      classGroup: 'CSE-A',
      type: 'cie1',
      maxScore: 50,
      records: [{ studentId: 'student-prior-sem-uuid', score: 35 }],
    },
    user: { id: 'teacher-uuid', email: 'teacher@college.edu', role: 'teacher' },
  } as unknown as AuthRequest;

  const res = new MockResponse();
  await saveTeacherMarks(req, res as any);

  assert.strictEqual(res.statusCode, 400);
  assert.strictEqual(transactionExecuted, false, 'No database transaction must occur');
  assert.match(res.jsonBody.error, /not enrolled in class group CSE-A/);
});

test('saveTeacherMarks: a mixed valid/invalid request produces zero writes', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;
  const originalTimetableSlotFindFirst = prisma.timetableSlot.findFirst;
  const originalAssignmentFindFirst = prisma.subjectSectionAssignment.findFirst;
  const originalEnrollmentFindMany = prisma.studentEnrollment.findMany;
  const originalTransaction = prisma.$transaction;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
    prisma.timetableSlot.findFirst = originalTimetableSlotFindFirst;
    prisma.subjectSectionAssignment.findFirst = originalAssignmentFindFirst;
    prisma.studentEnrollment.findMany = originalEnrollmentFindMany;
    prisma.$transaction = originalTransaction;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  prisma.timetableSlot.findFirst = (async () => ({ id: 'slot-1' })) as any;
  prisma.subjectSectionAssignment.findFirst = (async () => ({ id: 'assign-1' })) as any;

  // Only student-1 is enrolled; student-2 is not
  prisma.studentEnrollment.findMany = (async () => [
    { studentId: 'student-1-valid' },
  ]) as any;

  let transactionExecuted = false;
  prisma.$transaction = (async () => {
    transactionExecuted = true;
    return [];
  }) as any;

  const req = {
    body: {
      subjectCode: 'BCS501',
      classGroup: 'CSE-A',
      type: 'cie1',
      maxScore: 50,
      records: [
        { studentId: 'student-1-valid', score: 48 },
        { studentId: 'student-2-invalid', score: 42 },
      ],
    },
    user: { id: 'teacher-uuid', email: 'teacher@college.edu', role: 'teacher' },
  } as unknown as AuthRequest;

  const res = new MockResponse();
  await saveTeacherMarks(req, res as any);

  assert.strictEqual(res.statusCode, 400);
  assert.strictEqual(transactionExecuted, false, 'Mixed batch must fail atomically with zero writes');
  assert.match(res.jsonBody.error, /student-2-invalid/);
});

test('saveTeacherMarks: supervisor access does not bypass enrollment validation', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;
  const originalTimetableSlotFindFirst = prisma.timetableSlot.findFirst;
  const originalAssignmentFindFirst = prisma.subjectSectionAssignment.findFirst;
  const originalEnrollmentFindMany = prisma.studentEnrollment.findMany;
  const originalTransaction = prisma.$transaction;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
    prisma.timetableSlot.findFirst = originalTimetableSlotFindFirst;
    prisma.subjectSectionAssignment.findFirst = originalAssignmentFindFirst;
    prisma.studentEnrollment.findMany = originalEnrollmentFindMany;
    prisma.$transaction = originalTransaction;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  prisma.timetableSlot.findFirst = (async () => ({ id: 'slot-1' })) as any;
  prisma.subjectSectionAssignment.findFirst = (async () => ({ id: 'assign-1' })) as any;
  prisma.studentEnrollment.findMany = (async () => []) as any; // No students enrolled

  let transactionExecuted = false;
  prisma.$transaction = (async () => {
    transactionExecuted = true;
    return [];
  }) as any;

  for (const supervisorRole of ['dean', 'principal', 'hod']) {
    transactionExecuted = false;
    const req = {
      body: {
        subjectCode: 'BCS501',
        classGroup: 'CSE-A',
        type: 'cie1',
        maxScore: 50,
        records: [{ studentId: 'unauthorized-student', score: 40 }],
      },
      user: {
        id: 'supervisor-uuid',
        email: `${supervisorRole}@college.edu`,
        role: supervisorRole,
        ...(supervisorRole === 'hod' ? { department: 'CSE' } : {}),
      },
    } as unknown as AuthRequest;

    const res = new MockResponse();
    await saveTeacherMarks(req, res as any);

    assert.strictEqual(res.statusCode, 400);
    assert.strictEqual(transactionExecuted, false, `Supervisor ${supervisorRole} must not bypass student enrollment check`);
  }
});

test('getTeacherMarks: student with null or empty email returns usn as null, preserving UUID in roll', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;
  const originalTimetableSlotFindFirst = prisma.timetableSlot.findFirst;
  const originalAssignmentFindFirst = prisma.subjectSectionAssignment.findFirst;
  const originalEnrollmentFindMany = prisma.studentEnrollment.findMany;
  const originalMarkFindMany = prisma.mark.findMany;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
    prisma.timetableSlot.findFirst = originalTimetableSlotFindFirst;
    prisma.subjectSectionAssignment.findFirst = originalAssignmentFindFirst;
    prisma.studentEnrollment.findMany = originalEnrollmentFindMany;
    prisma.mark.findMany = originalMarkFindMany;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    name: 'Odd 2026',
    status: 'ACTIVE',
  }) as any;

  prisma.timetableSlot.findFirst = (async () => ({
    id: 'slot-1',
    subjectCode: 'BCS501',
    classGroup: 'CSE-A',
    semesterId: 'active-sem-uuid',
    teacherId: 'teacher@college.edu',
  })) as any;

  prisma.subjectSectionAssignment.findFirst = (async () => ({
    id: 'assign-1',
    subject: { code: 'BCS501', name: 'Software Engineering', type: 'STANDALONE' },
    theoryFaculty: { name: 'Prof. Turing' },
  })) as any;

  prisma.studentEnrollment.findMany = (async () => [
    {
      studentId: 'uuid-without-usn',
      semesterId: 'active-sem-uuid',
      classGroup: 'CSE-A',
      student: {
        id: 'uuid-without-usn',
        name: 'No USN Student',
        email: null,
        role: 'student',
      },
    },
  ]) as any;

  prisma.mark.findMany = (async () => []) as any;

  const req = {
    params: { subjectCode: 'BCS501', assessmentType: 'cie1' },
    query: { classGroup: 'CSE-A' },
    user: { id: 'teacher-uuid', email: 'teacher@college.edu', role: 'teacher' },
  } as unknown as AuthRequest;

  let statusCode = 200;
  let jsonResponse: any = null;
  const res = {
    status: (code: number) => { statusCode = code; return res; },
    json: (body: any) => { jsonResponse = body; return res; },
  } as any;

  await getTeacherMarks(req, res);

  assert.strictEqual(statusCode, 200);
  assert.strictEqual(jsonResponse.students[0].roll, 'uuid-without-usn');
  assert.strictEqual(jsonResponse.students[0].usn, null, 'Missing email/USN must return null, not fall back to UUID');
});

test('getTeacherMarks: ordinary teachers cannot retrieve marks for unassigned subjects (404)', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;
  const originalTimetableSlotFindFirst = prisma.timetableSlot.findFirst;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
    prisma.timetableSlot.findFirst = originalTimetableSlotFindFirst;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  // Teacher has no slot for this subject/section
  prisma.timetableSlot.findFirst = (async () => null) as any;

  const req = {
    params: { subjectCode: 'BCS501', assessmentType: 'cie1' },
    query: { classGroup: 'CSE-A' },
    user: { id: 'teacher-uuid', email: 'teacher@college.edu', role: 'teacher' },
  } as unknown as AuthRequest;

  let statusCode = 200;
  let jsonResponse: any = null;
  const res = {
    status: (code: number) => { statusCode = code; return res; },
    json: (body: any) => { jsonResponse = body; return res; },
  } as any;

  await getTeacherMarks(req, res);

  assert.strictEqual(statusCode, 404);
  assert.deepStrictEqual(jsonResponse, { error: 'No matching faculty timetable slot found for this class' });
});

test('getTeacherMarks: HOD cannot access another department marks (403)', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  const req = {
    params: { subjectCode: 'BIS501', assessmentType: 'cie1' },
    query: { classGroup: 'ISE-A' },
    user: { id: 'hod-cse-uuid', email: 'hod_cse@college.edu', role: 'hod', department: 'CSE' },
  } as unknown as AuthRequest;

  let statusCode = 200;
  let jsonResponse: any = null;
  const res = {
    status: (code: number) => { statusCode = code; return res; },
    json: (body: any) => { jsonResponse = body; return res; },
  } as any;

  await getTeacherMarks(req, res);

  assert.strictEqual(statusCode, 403);
  assert.match(jsonResponse.error, /HOD can only access classes for their own department \(CSE\)/);
});

test('getTeacherMarks: HOD with missing or invalid department fails closed (403)', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  for (const dept of [null, undefined, '', 'INVALID_UNKNOWN']) {
    const req = {
      params: { subjectCode: 'BCS501', assessmentType: 'cie1' },
      query: { classGroup: 'CSE-A' },
      user: { id: 'hod-uuid', email: 'hod@college.edu', role: 'hod', department: dept as any },
    } as unknown as AuthRequest;

    let statusCode = 200;
    let jsonResponse: any = null;
    const res = {
      status: (code: number) => { statusCode = code; return res; },
      json: (body: any) => { jsonResponse = body; return res; },
    } as any;

    await getTeacherMarks(req, res);

    assert.strictEqual(statusCode, 403, `HOD with department=${dept} must fail closed with 403`);
    assert.deepStrictEqual(jsonResponse, { error: 'HOD lacks a valid department assignment' });
  }
});

test('exportTeacherMarks: HOD cannot export another department marks (403)', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  const req = {
    params: { subjectCode: 'BIS501', assessmentType: 'cie1' },
    query: { classGroup: 'ISE-A' },
    user: { id: 'hod-cse-uuid', email: 'hod_cse@college.edu', role: 'hod', department: 'CSE' },
  } as unknown as AuthRequest;

  const res = new MockResponse();
  await exportTeacherMarks(req, res as any);

  assert.strictEqual(res.statusCode, 403);
  assert.match(res.jsonBody.error, /HOD can only access classes for their own department \(CSE\)/);
});

test('exportTeacherMarks: HOD with missing or invalid department fails closed (403)', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  const req = {
    params: { subjectCode: 'BCS501', assessmentType: 'cie1' },
    query: { classGroup: 'CSE-A' },
    user: { id: 'hod-uuid', email: 'hod@college.edu', role: 'hod', department: '' },
  } as unknown as AuthRequest;

  const res = new MockResponse();
  await exportTeacherMarks(req, res as any);

  assert.strictEqual(res.statusCode, 403);
  assert.deepStrictEqual(res.jsonBody, { error: 'HOD lacks a valid department assignment' });
});

test('exportTeacherMarks: missing USN renders placeholder instead of UUID without error', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;
  const originalAssignmentFindFirst = prisma.subjectSectionAssignment.findFirst;
  const originalTimetableSlotFindFirst = prisma.timetableSlot.findFirst;
  const originalEnrollmentFindMany = prisma.studentEnrollment.findMany;
  const originalMarkFindMany = prisma.mark.findMany;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
    prisma.subjectSectionAssignment.findFirst = originalAssignmentFindFirst;
    prisma.timetableSlot.findFirst = originalTimetableSlotFindFirst;
    prisma.studentEnrollment.findMany = originalEnrollmentFindMany;
    prisma.mark.findMany = originalMarkFindMany;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  prisma.subjectSectionAssignment.findFirst = (async () => ({
    id: 'assign-1',
    subject: { code: 'BCS501', name: 'Software Engineering', type: 'STANDALONE' },
    theoryFaculty: { name: 'Prof. Turing' },
  })) as any;

  prisma.timetableSlot.findFirst = (async () => ({
    id: 'slot-1',
    classGroup: 'CSE-A',
  })) as any;

  prisma.studentEnrollment.findMany = (async () => [
    {
      studentId: 'student-no-email-uuid',
      student: { id: 'student-no-email-uuid', name: 'Null Email Student', email: null, role: 'student' },
    },
  ]) as any;

  prisma.mark.findMany = (async () => []) as any;

  const req = {
    params: { subjectCode: 'BCS501', assessmentType: 'cie1' },
    query: { classGroup: 'CSE-A' },
    user: { id: 'teacher-uuid', role: 'teacher' },
  } as unknown as AuthRequest;

  const res = new MockResponse();
  await exportTeacherMarks(req, res as any);

  assert.strictEqual(res.statusCode, 200);
  assert.match(res.headers['Content-Type'] || '', /pdf/);
});

test('saveTeacherMarks: ordinary teachers cannot save marks against another teacher assignment (404)', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;
  const originalTimetableSlotFindFirst = prisma.timetableSlot.findFirst;
  const originalTransaction = prisma.$transaction;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
    prisma.timetableSlot.findFirst = originalTimetableSlotFindFirst;
    prisma.$transaction = originalTransaction;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  prisma.timetableSlot.findFirst = (async () => null) as any;

  let transactionExecuted = false;
  prisma.$transaction = (async () => {
    transactionExecuted = true;
    return [];
  }) as any;

  const req = {
    body: {
      subjectCode: 'BCS501',
      classGroup: 'CSE-A',
      type: 'cie1',
      maxScore: 50,
      records: [{ studentId: 'student-1', score: 45 }],
    },
    user: { id: 'other-teacher-uuid', email: 'other@college.edu', role: 'teacher' },
  } as unknown as AuthRequest;

  const res = new MockResponse();
  await saveTeacherMarks(req, res as any);

  assert.strictEqual(res.statusCode, 404);
  assert.strictEqual(transactionExecuted, false, 'No database transaction must execute');
  assert.deepStrictEqual(res.jsonBody, { error: 'No matching faculty timetable slot found for this class' });
});

test('saveTeacherMarks: HOD cannot save marks for another department (403)', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;
  const originalTransaction = prisma.$transaction;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
    prisma.$transaction = originalTransaction;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  let transactionExecuted = false;
  prisma.$transaction = (async () => {
    transactionExecuted = true;
    return [];
  }) as any;

  const req = {
    body: {
      subjectCode: 'BIS501',
      classGroup: 'ISE-A',
      type: 'cie1',
      maxScore: 50,
      records: [{ studentId: 'student-1', score: 45 }],
    },
    user: { id: 'hod-cse-uuid', email: 'hod_cse@college.edu', role: 'hod', department: 'CSE' },
  } as unknown as AuthRequest;

  const res = new MockResponse();
  await saveTeacherMarks(req, res as any);

  assert.strictEqual(res.statusCode, 403);
  assert.strictEqual(transactionExecuted, false);
  assert.match(res.jsonBody.error, /HOD can only access classes for their own department \(CSE\)/);
});

test('saveTeacherMarks: HOD with missing or invalid department fails closed (403)', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;
  const originalTransaction = prisma.$transaction;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
    prisma.$transaction = originalTransaction;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  let transactionExecuted = false;
  prisma.$transaction = (async () => {
    transactionExecuted = true;
    return [];
  }) as any;

  const req = {
    body: {
      subjectCode: 'BCS501',
      classGroup: 'CSE-A',
      type: 'cie1',
      maxScore: 50,
      records: [{ studentId: 'student-1', score: 45 }],
    },
    user: { id: 'hod-uuid', email: 'hod@college.edu', role: 'hod', department: null },
  } as unknown as AuthRequest;

  const res = new MockResponse();
  await saveTeacherMarks(req, res as any);

  assert.strictEqual(res.statusCode, 403);
  assert.strictEqual(transactionExecuted, false);
  assert.deepStrictEqual(res.jsonBody, { error: 'HOD lacks a valid department assignment' });
});

test('saveTeacherMarks: dean and principal retain institution-wide access (200)', async (t) => {
  const originalGetActiveSemester = semesterService.getActiveSemester;
  const originalTimetableSlotFindFirst = prisma.timetableSlot.findFirst;
  const originalAssignmentFindFirst = prisma.subjectSectionAssignment.findFirst;
  const originalEnrollmentFindMany = prisma.studentEnrollment.findMany;
  const originalTransaction = prisma.$transaction;

  t.after(() => {
    semesterService.getActiveSemester = originalGetActiveSemester;
    prisma.timetableSlot.findFirst = originalTimetableSlotFindFirst;
    prisma.subjectSectionAssignment.findFirst = originalAssignmentFindFirst;
    prisma.studentEnrollment.findMany = originalEnrollmentFindMany;
    prisma.$transaction = originalTransaction;
  });

  semesterService.getActiveSemester = async () => ({
    id: 'active-sem-uuid',
    status: 'ACTIVE',
  }) as any;

  prisma.timetableSlot.findFirst = (async () => ({ id: 'slot-1' })) as any;
  prisma.subjectSectionAssignment.findFirst = (async () => ({ id: 'assign-1' })) as any;
  prisma.studentEnrollment.findMany = (async () => [{ studentId: 'student-1' }]) as any;

  for (const role of ['dean', 'principal']) {
    let transactionExecuted = false;
    prisma.$transaction = (async () => {
      transactionExecuted = true;
      return [];
    }) as any;

    const req = {
      body: {
        subjectCode: 'BCS501',
        classGroup: 'CSE-A',
        type: 'cie1',
        maxScore: 50,
        records: [{ studentId: 'student-1', score: 49 }],
      },
      user: { id: `${role}-uuid`, email: `${role}@college.edu`, role },
    } as unknown as AuthRequest;

    const res = new MockResponse();
    await saveTeacherMarks(req, res as any);

    assert.strictEqual(res.statusCode, 200, `Role ${role} must be authorized to save marks`);
    assert.strictEqual(transactionExecuted, true);
  }
});

class ExcelResponse extends Writable {
  chunks: Buffer[] = [];
  statusCode = 200;
  headers: Record<string, string> = {};
  _write(chunk: any, _encoding: string, callback: () => void) {
    const buf = Buffer.isBuffer(chunk)
      ? chunk
      : typeof chunk === 'string'
        ? Buffer.from(chunk)
        : Buffer.from(String(chunk));
    this.chunks.push(buf);
    callback();
  }
  status(code: number) {
    this.statusCode = code;
    return this;
  }
  setHeader(name: string, value: string) {
    this.headers[name] = String(value);
    return this;
  }
  jsonBody: any = null;
  json(body: any) {
    this.jsonBody = body;
    return this;
  }
}

async function readExportedSheet(res: ExcelResponse) {
  const buf = Buffer.concat(res.chunks);
  const workbook = new Workbook();
  await workbook.xlsx.load(buf as any);
  return workbook.getWorksheet('Marks')!;
}


test('exportTeacherMarksExcel', async (t) => {
  await t.test('empty roster downloads a header-only Excel sheet', async (t) => {
    const originalGetActiveSemester = semesterService.getActiveSemester;
    const originalAssignmentFindFirst = prisma.subjectSectionAssignment.findFirst;
    const originalTimetableSlotFindFirst = prisma.timetableSlot.findFirst;
    const originalEnrollmentFindMany = prisma.studentEnrollment.findMany;
    const originalMarkFindMany = prisma.mark.findMany;
  
    t.after(() => {
      semesterService.getActiveSemester = originalGetActiveSemester;
      prisma.subjectSectionAssignment.findFirst = originalAssignmentFindFirst;
      prisma.timetableSlot.findFirst = originalTimetableSlotFindFirst;
      prisma.studentEnrollment.findMany = originalEnrollmentFindMany;
      prisma.mark.findMany = originalMarkFindMany;
    });
  
    semesterService.getActiveSemester = async () => ({
      id: 'active-sem-uuid',
      name: 'Odd 2026',
      status: 'ACTIVE',
    }) as any;
  
    prisma.subjectSectionAssignment.findFirst = (async () => ({
      id: 'assign-1',
      subject: { code: 'BCS501', name: 'Software Engineering', type: 'STANDALONE' },
      theoryFaculty: { name: 'Prof. Turing' },
    })) as any;
  
    prisma.timetableSlot.findFirst = (async () => ({ id: 'slot-1', classGroup: 'CSE-A' })) as any;
    prisma.studentEnrollment.findMany = (async () => []) as any; // No students enrolled yet
    prisma.mark.findMany = (async () => []) as any;
  
    const req = {
      params: { subjectCode: 'BCS501' },
      query: { classGroup: 'CSE-A' },
      user: { id: 'teacher-uuid', email: 'teacher@college.edu', role: 'teacher' },
    } as unknown as AuthRequest;
  
    const res = new ExcelResponse();
    await exportTeacherMarksExcel(req, res as any);
  
    assert.strictEqual(res.statusCode, 200, 'Empty roster must still export successfully');
    assert.match(res.headers['Content-Type'] || '', /spreadsheetml/);
    assert.match(res.headers['Content-Disposition'] || '', /BCS501_Software_Engineering_5_sem_CSE_A\.xlsx/);
  
    const sheet = await readExportedSheet(res);
    const headers = (sheet.getRow(1).values as unknown[]).slice(1);
    assert.deepStrictEqual(headers, ['USN', 'Name', 'CIE-1', 'CIE-2', 'CIE-3', 'Assignment']);
    assert.strictEqual(sheet.rowCount, 1, 'Empty roster must yield a header-only sheet');
  });
  

  await t.test('populates marks and leaves missing marks empty', async (t) => {
    const originalGetActiveSemester = semesterService.getActiveSemester;
    const originalAssignmentFindFirst = prisma.subjectSectionAssignment.findFirst;
    const originalTimetableSlotFindFirst = prisma.timetableSlot.findFirst;
    const originalEnrollmentFindMany = prisma.studentEnrollment.findMany;
    const originalMarkFindMany = prisma.mark.findMany;
  
    t.after(() => {
      semesterService.getActiveSemester = originalGetActiveSemester;
      prisma.subjectSectionAssignment.findFirst = originalAssignmentFindFirst;
      prisma.timetableSlot.findFirst = originalTimetableSlotFindFirst;
      prisma.studentEnrollment.findMany = originalEnrollmentFindMany;
      prisma.mark.findMany = originalMarkFindMany;
    });
  
    semesterService.getActiveSemester = async () => ({
      id: 'active-sem-uuid',
      name: 'Odd 2026',
      status: 'ACTIVE',
    }) as any;
  
    prisma.subjectSectionAssignment.findFirst = (async () => ({
      id: 'assign-1',
      subject: { code: 'BCS501', name: 'Software Engineering', type: 'STANDALONE' },
      theoryFaculty: { name: 'Prof. Turing' },
    })) as any;
  
    prisma.timetableSlot.findFirst = (async () => ({ id: 'slot-1', classGroup: 'CSE-A' })) as any;
  
    prisma.studentEnrollment.findMany = (async () => [
      {
        studentId: 'student-uuid-1',
        semesterId: 'active-sem-uuid',
        classGroup: 'CSE-A',
        student: { id: 'student-uuid-1', name: 'John Doe', email: '1hc24cs001', role: 'student' },
      },
      {
        studentId: 'student-uuid-2',
        semesterId: 'active-sem-uuid',
        classGroup: 'CSE-A',
        student: { id: 'student-uuid-2', name: 'Jane Smith', email: null, role: 'student' },
      },
    ]) as any;
  
    prisma.mark.findMany = (async () => [
      { studentId: 'student-uuid-1', type: 'cie1', score: 40 },
      { studentId: 'student-uuid-1', type: 'assignment', score: 20 },
    ]) as any;
  
    const req = {
      params: { subjectCode: 'BCS501' },
      query: { classGroup: 'CSE-A' },
      user: { id: 'teacher-uuid', email: 'teacher@college.edu', role: 'teacher' },
    } as unknown as AuthRequest;
  
    const res = new ExcelResponse();
    await exportTeacherMarksExcel(req, res as any);
  
    assert.strictEqual(res.statusCode, 200);
  
    const sheet = await readExportedSheet(res);
    assert.strictEqual(sheet.rowCount, 3, 'Header plus two student rows');
  
    const john = sheet.getRow(2);
    assert.strictEqual(john.getCell(1).value, '1HC24CS001');
    assert.strictEqual(john.getCell(2).value, 'John Doe');
    assert.strictEqual(john.getCell(3).value, 40);   // CIE-1
    assert.strictEqual(john.getCell(6).value, 20);   // Assignment
    assert.ok(john.getCell(4).value == null);        // CIE-2 empty
    assert.ok(john.getCell(5).value == null);        // CIE-3 empty

    const jane = sheet.getRow(3);
    assert.strictEqual(jane.getCell(1).value, '—');
    assert.strictEqual(jane.getCell(2).value, 'Jane Smith');
    for (const col of [3, 4, 5, 6]) {
      assert.ok(jane.getCell(col).value == null, `Jane cell ${col} should be empty`);
    }
  });
  

  await t.test('HOD cannot export another department marks (403)', async (t) => {
    const originalGetActiveSemester = semesterService.getActiveSemester;
  
    t.after(() => {
      semesterService.getActiveSemester = originalGetActiveSemester;
    });
  
    semesterService.getActiveSemester = async () => ({
      id: 'active-sem-uuid',
      name: 'Odd 2026',
      status: 'ACTIVE',
    }) as any;
  
    const req = {
      params: { subjectCode: 'BCS501' },
      query: { classGroup: 'ISE-A' },
      user: { id: 'hod-cse-uuid', email: 'hod_cse@college.edu', role: 'hod', department: 'CSE' },
    } as unknown as AuthRequest;
  
    const res = new ExcelResponse();
    await exportTeacherMarksExcel(req, res as any);
  
    assert.strictEqual(res.statusCode, 403);
    assert.match(res.jsonBody.error, /HOD can only access classes for their own department \(CSE\)/);
  });

});
