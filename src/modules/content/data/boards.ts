import type { Board, GradeId } from "../types";

export const boards: Board[] = [
  { id: "CBSE", name: "CBSE", fullName: "Central Board of Secondary Education" },
  { id: "SSC", name: "SSC", fullName: "State Secondary Certificate" },
  { id: "ICSE", name: "ICSE", fullName: "Indian Certificate of Secondary Education" },
];

export const grades: GradeId[] = [6, 7, 8, 9, 10];
