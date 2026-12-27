import { Subject } from "@/types";

export const SUBJECTS: Subject[] = [
  // JEE Main & JEE Advanced Subjects (Physics, Chemistry, Mathematics)
  { id: "sub-phy", examId: "jee-main", name: "Physics", slug: "physics", color: "#3b82f6", iconName: "Atom" },
  { id: "sub-chem", examId: "jee-main", name: "Chemistry", slug: "chemistry", color: "#10b981", iconName: "FlaskConical" },
  { id: "sub-math", examId: "jee-main", name: "Mathematics", slug: "mathematics", color: "#f59e0b", iconName: "Binary" },

  // COMEDK Subjects (Physics, Chemistry, Mathematics)
  { id: "sub-comedk-phy", examId: "comedk", name: "Physics", slug: "physics", color: "#3b82f6", iconName: "Atom" },
  { id: "sub-comedk-chem", examId: "comedk", name: "Chemistry", slug: "chemistry", color: "#10b981", iconName: "FlaskConical" },
  { id: "sub-comedk-math", examId: "comedk", name: "Mathematics", slug: "mathematics", color: "#f59e0b", iconName: "Binary" },

  // MHT-CET Subjects (Physics, Chemistry, Mathematics, Biology)
  { id: "sub-mht-phy", examId: "mht-cet", name: "Physics", slug: "physics", color: "#3b82f6", iconName: "Atom" },
  { id: "sub-mht-chem", examId: "mht-cet", name: "Chemistry", slug: "chemistry", color: "#10b981", iconName: "FlaskConical" },
  { id: "sub-mht-math", examId: "mht-cet", name: "Mathematics", slug: "mathematics", color: "#f59e0b", iconName: "Binary" },
  { id: "sub-mht-bio", examId: "mht-cet", name: "Biology", slug: "biology", color: "#22c55e", iconName: "Dna" },

  // NEET UG Subjects (Physics, Chemistry, Biology — NO Mathematics)
  { id: "sub-neet-phy", examId: "neet", name: "Physics", slug: "physics", color: "#3b82f6", iconName: "Atom" },
  { id: "sub-neet-chem", examId: "neet", name: "Chemistry", slug: "chemistry", color: "#10b981", iconName: "FlaskConical" },
  { id: "sub-neet-bio", examId: "neet", name: "Biology", slug: "biology", color: "#22c55e", iconName: "Dna" },

  // GATE CSE Subjects (All 12 CS/IT subjects ONLY)
  { id: "sub-gate-em", examId: "gate", name: "Engineering Mathematics", slug: "engineering-mathematics", color: "#6366f1", iconName: "Sigma" },
  { id: "sub-gate-dm", examId: "gate", name: "Discrete Mathematics", slug: "discrete-mathematics", color: "#8b5cf6", iconName: "Binary" },
  { id: "sub-gate-dl", examId: "gate", name: "Digital Logic", slug: "digital-logic", color: "#14b8a6", iconName: "Cpu" },
  { id: "sub-gate-coa", examId: "gate", name: "Computer Organization and Architecture", slug: "coa", color: "#0ea5e9", iconName: "HardDrive" },
  { id: "sub-gate-ds", examId: "gate", name: "Programming and Data Structures", slug: "pds", color: "#06b6d4", iconName: "Code" },
  { id: "sub-gate-algo", examId: "gate", name: "Algorithms", slug: "algorithms", color: "#0284c7", iconName: "Network" },
  { id: "sub-gate-toc", examId: "gate", name: "Theory of Computation", slug: "toc", color: "#a855f7", iconName: "GitBranch" },
  { id: "sub-gate-cd", examId: "gate", name: "Compiler Design", slug: "compiler-design", color: "#d946ef", iconName: "Terminal" },
  { id: "sub-gate-os", examId: "gate", name: "Operating Systems", slug: "os", color: "#ec4899", iconName: "Cpu" },
  { id: "sub-gate-dbms", examId: "gate", name: "Databases", slug: "dbms", color: "#f97316", iconName: "Database" },
  { id: "sub-gate-cn", examId: "gate", name: "Computer Networks", slug: "computer-networks", color: "#10b981", iconName: "Globe" },
  { id: "sub-gate-ga", examId: "gate", name: "General Aptitude", slug: "general-aptitude", color: "#8b5cf6", iconName: "Brain" },
];
