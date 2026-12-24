import { Request, Response } from 'express';
import prisma from '../prisma/client';
import { AuthRequest } from '../types';

export const getSemesters = async (_req: Request, res: Response) => {
  try {
    const semesters = await prisma.semester.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return res.status(200).json(semesters);
  } catch (error) {
    console.error('Error fetching semesters:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const createSemester = async (req: AuthRequest, res: Response) => {
  const { code, name, startDate, endDate, status } = req.body;
  try {
    const semester = await prisma.semester.create({
      data: {
        code,
        name,
        startDate,
        endDate,
        status: status as 'ACTIVE' | 'UPCOMING' | 'ARCHIVED',
      },
    });
    return res.status(201).json(semester);
  } catch (error) {
    console.error('Error creating semester:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const updateSemester = async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  const { name, startDate, endDate, status } = req.body;
  try {
    const semester = await prisma.semester.update({
      where: { id: id as string },
      data: {
        name,
        startDate,
        endDate,
        status: status as 'ACTIVE' | 'UPCOMING' | 'ARCHIVED',
      },
    });
    return res.status(200).json(semester);
  } catch (error: any) {
    console.error('Error updating semester:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
};

export const getSemesterById = async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  try {
    const semester = await prisma.semester.findUnique({
      where: { id: id as string },
      include: {
        attendanceSessions: { include: { records: true } },
        marks: true,
        timetableSlots: true,
      },
    });
    if (!semester) {
      return res.status(404).json({ error: 'Semester not found' });
    }
    return res.status(200).json(semester);
  } catch (error) {
    console.error('Error fetching semester by id:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const copySemester = async (req: AuthRequest, res: Response) => {
  const { sourceSemesterId } = req.body;
  const { code, name, startDate, endDate, status } = req.body; // new semester data
  const tx = await prisma.$transaction(async (prisma) => {
    // 1. create new semester
    const newSem = await prisma.semester.create({
      data: {
        code,
        name,
        startDate,
        endDate,
        status: status as 'ACTIVE' | 'UPCOMING' | 'ARCHIVED',
      },
    });
    // 2. copy attendance sessions from source semester
    const sourceSessions = await prisma.attendanceSession.findMany({
      where: { semesterId: sourceSemesterId },
      include: { records: true },
    });
    for (const sess of sourceSessions) {
      // Skip sessions without assignmentId
      if (sess.assignmentId === null) {
        continue;
      }

      // Get the assignment directly from the session's assignmentId
      const assignment = await prisma.subjectSectionAssignment.findUnique({
        where: { id: sess.assignmentId },
        include: { subject: true }
      });

      if (!assignment) {
        throw new Error(`No assignment found for id ${sess.assignmentId}`);
      }

      // Verify that the assignment's classGroup matches the session's classGroup for data consistency
      if (assignment.classGroup !== sess.classGroup) {
        throw new Error(`Assignment classGroup (${assignment.classGroup}) does not match session classGroup (${sess.classGroup}) for assignment id ${sess.assignmentId}`);
      }

      const newSess = await prisma.attendanceSession.create({
        data: {
          assignmentId: assignment.id,
          date: sess.date,
          classGroup: sess.classGroup,
          semesterId: newSem.id,
          startTime: sess.startTime,
          endTime: sess.endTime,
          room: sess.room,
          updatedAt: new Date(),
        },
      });
      // copy records
      for (const rec of sess.records) {
        await prisma.attendanceRecord.create({
          data: {
            sessionId: newSess.id,
            studentId: rec.studentId,
            status: rec.status,
          },
        });
      }
    }
    // 3. copy marks
    const sourceMarks = await prisma.mark.findMany({
      where: { semesterId: sourceSemesterId },
    });
    for (const m of sourceMarks) {
      // For marks, we don't have classGroup, so we need to get it from the student's enrollment
      const enrollment = await prisma.studentEnrollment.findFirst({
        where: {
          studentId: m.studentId,
          semesterId: sourceSemesterId
        }
      });

      if (!enrollment) {
        throw new Error(`No enrollment found for student ${m.studentId} in semester ${sourceSemesterId}`);
      }

      // Skip marks without assignmentId
      if (m.assignmentId === null) {
        continue;
      }

      // Get the assignment directly from the mark's assignmentId
      const assignment = await prisma.subjectSectionAssignment.findUnique({
        where: { id: m.assignmentId },
        include: { subject: true }
      });

      if (!assignment) {
        throw new Error(`No assignment found for id ${m.assignmentId}`);
      }

      // Verify that the assignment's classGroup matches the student's enrollment classGroup
      if (assignment.classGroup !== enrollment.classGroup) {
        throw new Error(`Assignment classGroup (${assignment.classGroup}) does not match enrollment classGroup (${enrollment.classGroup}) for mark ${m.id}`);
      }

      await prisma.mark.create({
        data: {
          studentId: m.studentId,
          assignmentId: assignment.id,
          type: m.type,
          score: m.score,
          maxScore: m.maxScore,
          semesterId: newSem.id,
        },
      });
    }
    // 4. copy timetable slots
    const sourceSlots = await prisma.timetableSlot.findMany({
      where: { semesterId: sourceSemesterId },
    });
    for (const s of sourceSlots) {
      // Skip timetable slots without an assignment
      if (!s.assignmentId) {
        continue;
      }

      // Get the assignment directly from the timetable slot's assignmentId
      const assignment = await prisma.subjectSectionAssignment.findUnique({
        where: { id: s.assignmentId },
        include: { subject: true }
      });

      if (!assignment) {
        throw new Error(`No assignment found for id ${s.assignmentId}`);
      }

      // Determine the batch year for this new semester and class group
      const batchYearRecord = await prisma.studentEnrollment.findFirst({
        where: {
          semesterId: newSem.id,
          classGroup: s.classGroup
        },
        select: {
          student: {
            select: {
              batchStartYear: true
            }
          }
        }
      });

      const batchYear = batchYearRecord?.student?.batchStartYear ?? null;

      if (s.studentSemesterNumber !== null) {
        await prisma.timetableSlot.upsert({
          where: { 
            classGroup_day_slotIndex_semesterId_studentSemesterNumber: { 
              classGroup: s.classGroup, 
              day: s.day, 
              slotIndex: s.slotIndex, 
              semesterId: newSem.id, 
              studentSemesterNumber: s.studentSemesterNumber 
            } 
          },
          update: { 
            assignmentId: s.assignmentId, 
            room: s.room, 
            teacherId: s.teacherId, 
            subjectCode: s.subjectCode,
            batchYear: s.batchYear ?? batchYear, 
          },
          create: {
            day: s.day,
            slotIndex: s.slotIndex,
            assignmentId: s.assignmentId,
            room: s.room,
            classGroup: s.classGroup,
            teacherId: s.teacherId,
            semesterId: newSem.id,
            subjectCode: s.subjectCode,
            batchYear: s.batchYear ?? batchYear,
            studentSemesterNumber: s.studentSemesterNumber
          },
        });
      } else {
        const existingSlot = await prisma.timetableSlot.findFirst({
          where: {
            classGroup: s.classGroup,
            day: s.day,
            slotIndex: s.slotIndex,
            semesterId: newSem.id,
            studentSemesterNumber: null,
          },
        });
        if (existingSlot) {
          await prisma.timetableSlot.update({
            where: { id: existingSlot.id },
            data: {
              assignmentId: s.assignmentId,
              room: s.room,
              teacherId: s.teacherId,
              subjectCode: s.subjectCode,
              batchYear: s.batchYear ?? batchYear,
            },
          });
        } else {
          await prisma.timetableSlot.create({
            data: {
              day: s.day,
              slotIndex: s.slotIndex,
              assignmentId: s.assignmentId,
              room: s.room,
              classGroup: s.classGroup,
              teacherId: s.teacherId,
              semesterId: newSem.id,
              subjectCode: s.subjectCode,
              batchYear: s.batchYear ?? batchYear,
              studentSemesterNumber: null,
            },
          });
        }
      }
    }
    return newSem;
  });
  return res.status(201).json(tx);
};

export const promoteStudentsToSemester = async (req: AuthRequest, res: Response) => {
  const targetSemesterId = String(req.params.id);
  const { sourceSemesterId } = req.body as { sourceSemesterId?: string };

  try {
    const result = await prisma.$transaction(async (tx) => {
      // 1. Resolve and validate the target semester
      const targetSemester = await tx.semester.findUnique({ where: { id: targetSemesterId } });
      if (!targetSemester) {
        throw new Error('Target semester not found');
      }
      if (targetSemester.status !== 'UPCOMING') {
        throw new Error(`Target semester must be in UPCOMING status (currently ${targetSemester.status})`);
      }

      // 2. Resolve and validate the source semester
      const sourceSemester = sourceSemesterId
        ? await tx.semester.findUnique({ where: { id: sourceSemesterId } })
        : await tx.semester.findFirst({
            where: { status: 'ACTIVE' },
          });
      if (!sourceSemester) {
        throw new Error('No ACTIVE source semester found to promote from');
      }
      if (sourceSemester.id === targetSemester.id) {
        throw new Error('Source and target semesters must be different');
      }
      if (sourceSemester.status !== 'ACTIVE') {
        throw new Error(`Source semester must be ACTIVE (currently ${sourceSemester.status})`);
      }

      // 3. Safeguard: target must not already have enrollments (prevents double promotion)
      const existingTargetEnrollments = await tx.studentEnrollment.count({
        where: { semesterId: targetSemester.id },
      });
      if (existingTargetEnrollments > 0) {
        throw new Error(
          `Target semester already has ${existingTargetEnrollments} enrollment(s). Aborting to prevent double promotion.`,
        );
      }

      // 4. Safeguard: only one ACTIVE semester at a time
      const activeCount = await tx.semester.count({ where: { status: 'ACTIVE' } });
      if (activeCount > 1) {
        throw new Error('Multiple ACTIVE semesters exist. Resolve before promoting.');
      }

      // 5. Fetch all enrollments from the source semester
      const enrollments = await tx.studentEnrollment.findMany({
        where: { semesterId: sourceSemester.id },
        include: { student: true },
      });
      if (enrollments.length === 0) {
        throw new Error('No student enrollments found in the source semester');
      }

      let promoted = 0;
      let completed = 0;
      const errors: string[] = [];

      for (const enrollment of enrollments) {
        const nextSemesterNumber = enrollment.semesterNumber + 1;

        // Semester 8 → graduate (deactivate student)
        if (nextSemesterNumber > 8) {
          await tx.user.update({
            where: { id: enrollment.studentId },
            data: { isActive: false },
          });
          completed++;
          continue;
        }

        try {
          // Create enrollment in target semester
          await tx.studentEnrollment.create({
            data: {
              studentId: enrollment.studentId,
              semesterId: targetSemester.id,
              semesterNumber: nextSemesterNumber,
              program: enrollment.program,
              classGroup: enrollment.classGroup,
            },
          });

          // Update the student's current semester reference (preserve department)
          await tx.user.update({
            where: { id: enrollment.studentId },
            data: {
              semesterId: targetSemester.id,
              program: enrollment.program,
              classGroup: enrollment.classGroup,
              isActive: true,
            },
          });
          promoted++;
        } catch (err: any) {
          errors.push(`Student ${enrollment.studentId}: ${err.message}`);
        }
      }

      // 6. Transition semester statuses: source → ARCHIVED, target → ACTIVE
      await tx.semester.update({
        where: { id: sourceSemester.id },
        data: { status: 'ARCHIVED' },
      });
      await tx.semester.update({
        where: { id: targetSemester.id },
        data: { status: 'ACTIVE' },
      });

      return {
        sourceSemester: sourceSemester.name,
        targetSemester: targetSemester.name,
        promoted,
        completed,
        errors,
        skipped: errors.length,
      };
    });

    const hasErrors = result.errors.length > 0;
    return res.status(hasErrors ? 207 : 200).json({
      message: hasErrors
        ? `Promotion completed with ${result.skipped} error(s): ${result.promoted} students enrolled in ${result.targetSemester}; ${result.completed} students graduated (semester 8).`
        : `${result.promoted} students enrolled in ${result.targetSemester}; ${result.completed} students completed semester 8 and were deactivated.`,
      ...result,
    });
  } catch (error: any) {
    console.error('Error promoting students to semester:', error);
    const message = error.message || 'Internal server error';
    const status = message.includes('not found') || message.includes('No student') || message.includes('already') || message.includes('Multiple') ? 400 : 500;
    return res.status(status).json({ error: message });
  }
};

// NEW ENDPOINTS FOR TIMETABLE MANAGEMENT CASCADING SELECTORS
export const getSemesterEnrollmentsPreview = async (req: AuthRequest, res: Response) => {
  const semesterId = String(req.params.id);

  try {
    const enrollments = await prisma.studentEnrollment.findMany({
      where: { semesterId },
      select: { studentId: true, semesterNumber: true, classGroup: true, program: true },
    });

    const bySection = new Map<string, { promote: number; graduate: number }>();
    let willPromote = 0;
    let willGraduate = 0;

    for (const e of enrollments) {
      const nextSemesterNumber = e.semesterNumber + 1;
      if (!bySection.has(e.classGroup)) {
        bySection.set(e.classGroup, { promote: 0, graduate: 0 });
      }
      const bucket = bySection.get(e.classGroup)!;
      if (nextSemesterNumber > 8) {
        bucket.graduate += 1;
        willGraduate += 1;
      } else {
        bucket.promote += 1;
        willPromote += 1;
      }
    }

    return res.status(200).json({
      semesterId,
      totalStudents: enrollments.length,
      willPromote,
      willGraduate,
      bySection: Array.from(bySection.entries()).map(([classGroup, b]) => ({
        classGroup,
        promote: b.promote,
        graduate: b.graduate,
      })),
    });
  } catch (error: any) {
    console.error('Error fetching semester enrollments preview:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const getStudentSemestersForSemester = async (req: AuthRequest, res: Response) => {
  let { semesterId } = req.params;
  if (Array.isArray(semesterId)) semesterId = semesterId[0];

  if (!semesterId) {
    return res.status(400).json({ error: 'Semester ID is required' });
  }

  try {
    // Get distinct student semester numbers for the given semester
    const studentSemesters = await prisma.studentEnrollment.findMany({
      where: { semesterId },
      select: { semesterNumber: true },
      distinct: ['semesterNumber'],
      orderBy: { semesterNumber: 'asc' },
    });

    // Format as array of objects with id and name for frontend compatibility
    const formatted = studentSemesters.map(ss => ({
      id: ss.semesterNumber.toString(),
      name: `${ss.semesterNumber}${getOrdinalSuffix(ss.semesterNumber)} Semester`
    }));

    return res.status(200).json(formatted);
  } catch (error) {
    console.error('Error fetching student semesters for semester:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const getProgramsForSemesterAndStudentSemester = async (req: AuthRequest, res: Response) => {
  let { semesterId, studentSemesterId } = req.params;
  if (Array.isArray(semesterId)) semesterId = semesterId[0];
  if (Array.isArray(studentSemesterId)) studentSemesterId = studentSemesterId[0];


  try {
    const semesterNumber = parseInt(studentSemesterId, 10);
    if (isNaN(semesterNumber)) {
      return res.status(400).json({ error: 'Invalid student semester number' });
    }

    // Get distinct programs for the given semester and student semester number
    const programs = await prisma.studentEnrollment.findMany({
      where: {
        semesterId,
        semesterNumber
      },
      select: { program: true },
      distinct: ['program'],
      orderBy: { program: 'asc' },
    });

    // Format as array of strings for frontend compatibility
    const formatted = programs.map(p => p.program);

    return res.status(200).json(formatted);
  } catch (error) {
    console.error('Error fetching programs for semester and student semester:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

export const getSectionsForSemesterStudentSemesterAndProgram = async (req: AuthRequest, res: Response) => {
  let { semesterId, studentSemesterId, program } = req.params;
  if (Array.isArray(semesterId)) semesterId = semesterId[0];
  if (Array.isArray(studentSemesterId)) studentSemesterId = studentSemesterId[0];
  if (Array.isArray(program)) program = program[0];

  if (!semesterId || !studentSemesterId || !program) {
    return res.status(400).json({ error: 'Semester ID, Student Semester ID, and Program are required' });
  }

  try {
    const semesterNumber = parseInt(studentSemesterId, 10);
    if (isNaN(semesterNumber)) {
      return res.status(400).json({ error: 'Invalid student semester number' });
    }

    // Get distinct classGroups (sections) for the given semester, student semester number, and program
    const sections = await prisma.studentEnrollment.findMany({
      where: {
        semesterId,
        semesterNumber,
        program
      },
      select: { classGroup: true },
      distinct: ['classGroup'],
      orderBy: { classGroup: 'asc' },
    });

    // Format as array of strings for frontend compatibility
    const formatted = sections.map(s => s.classGroup);

    return res.status(200).json(formatted);
  } catch (error) {
    console.error('Error fetching sections for semester, student semester, and program:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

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
