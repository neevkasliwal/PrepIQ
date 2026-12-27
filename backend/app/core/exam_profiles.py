"""
Modular Competitive Examination Configuration & Compatibility Registry.

Supported examinations (strictly scoped):
1. jee-main  — JEE (Main)
2. jee-adv   — JEE (Advanced)
3. comedk    — COMEDK UGET
4. mht-cet   — MHT-CET (PCM & PCB)
5. neet      — NEET (UG)
6. gate      — GATE CSE (Computer Science & Information Technology ONLY)
"""

from typing import Dict, List, Optional, Any


SUPPORTED_EXAM_IDS = ("jee-main", "jee-adv", "comedk", "mht-cet", "neet", "gate")


# Canonical subject catalog enforcing the central cross-exam compatibility matrix
CANONICAL_SUBJECTS: Dict[str, Dict[str, Any]] = {
    "physics": {
        "id": "physics",
        "name": "Physics",
        "slug": "physics",
        "color": "#3b82f6",
        "icon_name": "Atom",
        "compatible_exams": ["jee-main", "jee-adv", "comedk", "mht-cet", "neet"],
        "exam_subject_ids": {
            "jee-main": "sub-phy",
            "jee-adv": "sub-phy",
            "comedk": "sub-comedk-phy",
            "mht-cet": "sub-mht-phy",
            "neet": "sub-neet-phy",
        },
        "keywords": ["physics", "mechanics", "kinematics", "thermodynamics", "optics", "electrostatics", "magnetism", "current", "modern physics", "hc verma", "waves", "gravitation", "rotational"],
    },
    "chemistry": {
        "id": "chemistry",
        "name": "Chemistry",
        "slug": "chemistry",
        "color": "#10b981",
        "icon_name": "FlaskConical",
        "compatible_exams": ["jee-main", "jee-adv", "comedk", "mht-cet", "neet"],
        "exam_subject_ids": {
            "jee-main": "sub-chem",
            "jee-adv": "sub-chem",
            "comedk": "sub-comedk-chem",
            "mht-cet": "sub-mht-chem",
            "neet": "sub-neet-chem",
        },
        "keywords": ["chemistry", "organic", "inorganic", "physical chemistry", "chemical bonding", "equilibrium", "coordination", "electrochemistry", "carbonyl", "aldehyde", "ketone", "thermochemistry", "joshi"],
    },
    "mathematics": {
        "id": "mathematics",
        "name": "Mathematics",
        "slug": "mathematics",
        "color": "#f59e0b",
        "icon_name": "Binary",
        "compatible_exams": ["jee-main", "jee-adv", "comedk", "mht-cet"],
        "exam_subject_ids": {
            "jee-main": "sub-math",
            "jee-adv": "sub-math",
            "comedk": "sub-comedk-math",
            "mht-cet": "sub-mht-math",
        },
        "keywords": ["mathematics", "math", "calculus", "algebra", "integral", "differential", "geometry", "vector", "3d", "coordinate", "trigonometry", "matrices", "determinant", "probability", "conics", "tewani"],
    },
    "biology": {
        "id": "biology",
        "name": "Biology",
        "slug": "biology",
        "color": "#22c55e",
        "icon_name": "Dna",
        "compatible_exams": ["mht-cet", "neet"],
        "exam_subject_ids": {
            "mht-cet": "sub-mht-bio",
            "neet": "sub-neet-bio",
        },
        "keywords": ["biology", "botany", "zoology", "genetics", "cell", "photosynthesis", "respiration", "ecology", "biotechnology", "physiology", "reproduction", "anatomy", "evolution", "biomolecules", "dna", "rna"],
    },
    # GATE CSE ONLY — 12 official CS/IT subjects
    "gate-engineering-mathematics": {
        "id": "gate-engineering-mathematics",
        "name": "Engineering Mathematics",
        "slug": "engineering-mathematics",
        "color": "#6366f1",
        "icon_name": "Sigma",
        "compatible_exams": ["gate"],
        "exam_subject_ids": {"gate": "sub-gate-em"},
        "keywords": ["engineering mathematics", "linear algebra", "eigenvalue", "calculus", "probability distribution", "bayes", "laplace", "matrix rank"],
    },
    "gate-discrete-mathematics": {
        "id": "gate-discrete-mathematics",
        "name": "Discrete Mathematics",
        "slug": "discrete-mathematics",
        "color": "#8b5cf6",
        "icon_name": "Binary",
        "compatible_exams": ["gate"],
        "exam_subject_ids": {"gate": "sub-gate-dm"},
        "keywords": ["discrete mathematics", "propositional logic", "first order logic", "poset", "lattice", "group theory", "graph theory", "generating function", "combinatorics", "relations", "set theory"],
    },
    "gate-digital-logic": {
        "id": "gate-digital-logic",
        "name": "Digital Logic",
        "slug": "digital-logic",
        "color": "#14b8a6",
        "icon_name": "Cpu",
        "compatible_exams": ["gate"],
        "exam_subject_ids": {"gate": "sub-gate-dl"},
        "keywords": ["digital logic", "boolean algebra", "k-map", "karnaugh", "flip flop", "multiplexer", "counter", "combinational", "sequential circuit", "ieee 754"],
    },
    "gate-coa": {
        "id": "gate-coa",
        "name": "Computer Organization and Architecture",
        "slug": "coa",
        "color": "#0ea5e9",
        "icon_name": "HardDrive",
        "compatible_exams": ["gate"],
        "exam_subject_ids": {"gate": "sub-gate-coa"},
        "keywords": ["computer organization", "architecture", "pipelining", "cache", "alu", "addressing mode", "instruction", "dma", "interrupt", "hazard", "microprogrammed"],
    },
    "gate-pds": {
        "id": "gate-pds",
        "name": "Programming and Data Structures",
        "slug": "pds",
        "color": "#06b6d4",
        "icon_name": "Code",
        "compatible_exams": ["gate"],
        "exam_subject_ids": {"gate": "sub-gate-ds"},
        "keywords": ["programming", "data structures", "c language", "pointer", "recursion", "stack", "queue", "linked list", "binary tree", "bst", "avl", "heap", "hashing"],
    },
    "gate-algorithms": {
        "id": "gate-algorithms",
        "name": "Algorithms",
        "slug": "algorithms",
        "color": "#0284c7",
        "icon_name": "Network",
        "compatible_exams": ["gate"],
        "exam_subject_ids": {"gate": "sub-gate-algo"},
        "keywords": ["algorithms", "asymptotic", "time complexity", "divide and conquer", "greedy", "dynamic programming", "dijkstra", "bellman", "mst", "kruskal", "prim", "np-complete"],
    },
    "gate-toc": {
        "id": "gate-toc",
        "name": "Theory of Computation",
        "slug": "toc",
        "color": "#a855f7",
        "icon_name": "GitBranch",
        "compatible_exams": ["gate"],
        "exam_subject_ids": {"gate": "sub-gate-toc"},
        "keywords": ["theory of computation", "automata", "dfa", "nfa", "regular expression", "context free grammar", "pda", "pushdown", "turing machine", "decidability", "pumping lemma"],
    },
    "gate-compiler-design": {
        "id": "gate-compiler-design",
        "name": "Compiler Design",
        "slug": "compiler-design",
        "color": "#d946ef",
        "icon_name": "Terminal",
        "compatible_exams": ["gate"],
        "exam_subject_ids": {"gate": "sub-gate-cd"},
        "keywords": ["compiler", "lexical analysis", "parsing", "ll(1)", "lr(0)", "slr", "lalr", "syntax directed translation", "three address code", "live variable", "register allocation"],
    },
    "gate-operating-systems": {
        "id": "gate-operating-systems",
        "name": "Operating Systems",
        "slug": "os",
        "color": "#ec4899",
        "icon_name": "Cpu",
        "compatible_exams": ["gate"],
        "exam_subject_ids": {"gate": "sub-gate-os"},
        "keywords": ["operating system", "process scheduling", "semaphore", "deadlock", "banker", "virtual memory", "paging", "tlb", "page fault", "thrashing", "disk scheduling", "threads"],
    },
    "gate-databases": {
        "id": "gate-databases",
        "name": "Databases",
        "slug": "dbms",
        "color": "#f97316",
        "icon_name": "Database",
        "compatible_exams": ["gate"],
        "exam_subject_ids": {"gate": "sub-gate-dbms"},
        "keywords": ["database", "dbms", "er model", "relational algebra", "sql", "bcnf", "normalization", "functional dependency", "transaction", "acid", "serializability", "b+ tree"],
    },
    "gate-computer-networks": {
        "id": "gate-computer-networks",
        "name": "Computer Networks",
        "slug": "computer-networks",
        "color": "#10b981",
        "icon_name": "Globe",
        "compatible_exams": ["gate"],
        "exam_subject_ids": {"gate": "sub-gate-cn"},
        "keywords": ["computer networks", "osi", "tcp", "udp", "ip addressing", "cidr", "subnet", "routing", "sliding window", "csma", "ethernet", "http", "dns", "crc"],
    },
    "gate-general-aptitude": {
        "id": "gate-general-aptitude",
        "name": "General Aptitude",
        "slug": "general-aptitude",
        "color": "#8b5cf6",
        "icon_name": "Brain",
        "compatible_exams": ["gate"],
        "exam_subject_ids": {"gate": "sub-gate-ga"},
        "keywords": ["general aptitude", "verbal aptitude", "quantitative aptitude", "analytical aptitude", "spatial aptitude", "syllogism", "ratio", "permutation"],
    },
}


# Lookup table from any subject ID / alias -> canonical subject key
SUBJECT_ALIAS_TO_CANONICAL: Dict[str, str] = {}
for _canon_id, _meta in CANONICAL_SUBJECTS.items():
    SUBJECT_ALIAS_TO_CANONICAL[_canon_id] = _canon_id
    SUBJECT_ALIAS_TO_CANONICAL[_meta["slug"]] = _canon_id
    SUBJECT_ALIAS_TO_CANONICAL[_meta["name"].lower()] = _canon_id
    for _sid in _meta["exam_subject_ids"].values():
        SUBJECT_ALIAS_TO_CANONICAL[_sid] = _canon_id

SUBJECT_ALIAS_TO_CANONICAL.update({
    "sub-bio": "biology",
    "bio": "biology",
    "phy": "physics",
    "chem": "chemistry",
    "math": "mathematics",
    "maths": "mathematics",
    "biology & zoology": "biology",
    "data structures & algorithms": "gate-pds",
    "operating systems": "gate-operating-systems",
})


EXAM_PROFILES: Dict[str, Dict[str, Any]] = {
    "jee-main": {
        "id": "jee-main",
        "name": "JEE (Main) — Joint Entrance Examination",
        "abbreviation": "JEE Main",
        "conducting_authority": "National Testing Agency (NTA)",
        "duration_minutes": 180,
        "total_marks": 300,
        "total_questions": 90,
        "allows_section_switching": True,
        "supported_canonical_subjects": ["physics", "chemistry", "mathematics"],
        "supported_mcq_formats": ["SINGLE_CORRECT"],
        "default_mcq_format": "SINGLE_CORRECT",
        "marking": {"positive": 4, "negative": 1},
        "difficulty_profile": "Moderate to challenging national undergraduate engineering level; balanced conceptual clarity, formula application, and numerical calculation presented as 4-option MCQs.",
        "syllabus_focus": "NCERT Class 11 & 12 Physics, Chemistry, and Mathematics with multi-step quantitative problem solving.",
        "generation_instructions": (
            "Write a JEE Main standard 4-option single-correct MCQ (+4/-1). Include conceptual, application-based, "
            "formula-based, or calculation-heavy questions with plausible distractors reflecting common sign, unit, "
            "or algebraic slip mistakes. All 4 options must be distinct and strictly single-correct."
        ),
    },
    "jee-adv": {
        "id": "jee-adv",
        "name": "JEE (Advanced) — Indian Institutes of Technology",
        "abbreviation": "JEE Advanced",
        "conducting_authority": "IIT Joint Admission Board (JAB)",
        "duration_minutes": 180,
        "total_marks": 180,
        "total_questions": 51,
        "allows_section_switching": True,
        "supported_canonical_subjects": ["physics", "chemistry", "mathematics"],
        "supported_mcq_formats": ["SINGLE_CORRECT", "MULTIPLE_CORRECT"],
        "default_mcq_format": "SINGLE_CORRECT",
        "marking": {"positive": 4, "negative": 2, "partial": True},
        "difficulty_profile": "Elite IIT entrance level requiring deep multi-concept synthesis, limiting cases, coupled physical/chemical principles, and rigorous mathematical reasoning — NOT merely verbose wording.",
        "syllabus_focus": "JEE Advanced Physics, Chemistry, and Mathematics analytical and multi-concept syllabus.",
        "generation_instructions": (
            "Write a JEE Advanced caliber MCQ combining at least two underlying principles or edge-case checks from the source material. "
            "Avoid trivial plug-and-chug formulas. For MULTIPLE_CORRECT format, ensure two or more options are genuinely true and clearly explain why each correct option holds and distractors fail."
        ),
    },
    "comedk": {
        "id": "comedk",
        "name": "COMEDK UGET — Under Graduate Entrance Test",
        "abbreviation": "COMEDK",
        "conducting_authority": "Consortium of Medical, Engineering and Dental Colleges of Karnataka",
        "duration_minutes": 180,
        "total_marks": 180,
        "total_questions": 180,
        "allows_section_switching": True,
        "supported_canonical_subjects": ["physics", "chemistry", "mathematics"],
        "supported_mcq_formats": ["SINGLE_CORRECT"],
        "default_mcq_format": "SINGLE_CORRECT",
        "marking": {"positive": 1, "negative": 0},
        "difficulty_profile": "Fast-paced speed-and-accuracy engineering entrance (~1 minute per question); direct conceptual, standard formula, and crisp calculation MCQs.",
        "syllabus_focus": "CBSE/PUC Class 11 & 12 Physics, Chemistry, and Mathematics.",
        "generation_instructions": (
            "Write a concise, crisp COMEDK UGET 4-option single-correct MCQ solvable in ~60 seconds. "
            "Focus on core concepts, direct formula relationships, and clean calculation steps without needlessly long multi-paragraph setups."
        ),
    },
    "mht-cet": {
        "id": "mht-cet",
        "name": "MHT-CET — Maharashtra Common Entrance Test",
        "abbreviation": "MHT-CET",
        "conducting_authority": "State Common Entrance Test Cell, Maharashtra",
        "duration_minutes": 180,
        "total_marks": 200,
        "total_questions": 150,
        "allows_section_switching": False,
        "supported_canonical_subjects": ["physics", "chemistry", "mathematics", "biology"],
        "supported_mcq_formats": ["SINGLE_CORRECT"],
        "default_mcq_format": "SINGLE_CORRECT",
        "marking": {"positive": 1, "negative": 0},
        "difficulty_profile": "Maharashtra State HSC board-aligned entrance (20% Class 11, 80% Class 12 weightage); clear state-syllabus conceptual, application, and calculation MCQs.",
        "syllabus_focus": "Maharashtra State Board Class 11 & 12 Physics, Chemistry, Mathematics, and Biology.",
        "generation_instructions": (
            "Write a Maharashtra State HSC / MHT-CET aligned 4-option single-correct MCQ emphasizing textbook laws, "
            "standard definitions, direct applications, and clean numerical computations (+2 marks for Math, +1 for Physics/Chemistry/Biology, no negative marking)."
        ),
    },
    "neet": {
        "id": "neet",
        "name": "NEET (UG) — National Eligibility cum Entrance Test",
        "abbreviation": "NEET UG",
        "conducting_authority": "National Testing Agency (NTA)",
        "duration_minutes": 200,
        "total_marks": 720,
        "total_questions": 200,
        "allows_section_switching": True,
        "supported_canonical_subjects": ["physics", "chemistry", "biology"],
        "supported_mcq_formats": ["SINGLE_CORRECT"],
        "default_mcq_format": "SINGLE_CORRECT",
        "marking": {"positive": 4, "negative": 1},
        "difficulty_profile": "Strict NCERT-aligned national medical entrance; high factual precision and biological mechanism accuracy in Biology, NCERT conceptual & crisp numerical MCQs in Physics and Chemistry.",
        "syllabus_focus": "NCERT Class 11 & 12 Physics, Chemistry, and Biology (Botany & Zoology). Strictly NO Mathematics.",
        "generation_instructions": (
            "Write a NEET UG standard 4-option single-correct MCQ strictly aligned with NCERT accuracy. "
            "For Biology, test factual precision, physiological mechanisms, classification, or NCERT concept application without fabricating facts. "
            "For Physics and Chemistry, keep numericals crisp and grounded in standard formulas."
        ),
    },
    "gate": {
        "id": "gate",
        "name": "GATE CSE — Computer Science & Information Technology",
        "abbreviation": "GATE CS",
        "conducting_authority": "IISc & IITs (GATE CSE Committee)",
        "duration_minutes": 180,
        "total_marks": 100,
        "total_questions": 65,
        "allows_section_switching": True,
        "supported_canonical_subjects": [
            "gate-engineering-mathematics",
            "gate-discrete-mathematics",
            "gate-digital-logic",
            "gate-coa",
            "gate-pds",
            "gate-algorithms",
            "gate-toc",
            "gate-compiler-design",
            "gate-operating-systems",
            "gate-databases",
            "gate-computer-networks",
            "gate-general-aptitude",
        ],
        "supported_mcq_formats": ["SINGLE_CORRECT", "MULTIPLE_CORRECT"],
        "default_mcq_format": "SINGLE_CORRECT",
        "marking": {"positive": 2, "negative": 0.67},
        "difficulty_profile": "Rigorous GATE CSE analytical problem-solving, code/protocol/automata/OS scheduling trace, asymptotic analysis, and multi-concept reasoning. MCQ/MSQ only (NO NAT).",
        "syllabus_focus": "Official GATE Computer Science and Information Technology (CS) 12-subject syllabus ONLY. Strictly exclude other GATE branches.",
        "generation_instructions": (
            "Write an authentic GATE CSE technical MCQ (single-correct or multi-select when MULTIPLE_CORRECT is requested). "
            "Focus on analytical reasoning, corner cases, complexity, protocol behavior, formal properties, or execution tracing grounded in the passage. "
            "NEVER generate numerical-answer-type (NAT) open blanks; always provide 4 options A, B, C, D."
        ),
    },
}


def resolve_canonical_subject(subject_id_or_name: Optional[str], exam_id: Optional[str] = None) -> Optional[str]:
    if not subject_id_or_name:
        return None
    raw = subject_id_or_name.strip().lower()
    if raw in SUBJECT_ALIAS_TO_CANONICAL:
        return SUBJECT_ALIAS_TO_CANONICAL[raw]
    # Substring fallback matching across keywords
    for canon_id, meta in CANONICAL_SUBJECTS.items():
        if raw == meta["name"].lower() or any(kw in raw for kw in meta["keywords"]):
            if exam_id and exam_id in EXAM_PROFILES:
                if canon_id in EXAM_PROFILES[exam_id]["supported_canonical_subjects"]:
                    return canon_id
            else:
                return canon_id
    return None


def detect_canonical_subject_from_text(filename: str, text_sample: str = "", requested_subject: Optional[str] = None, exam_id: Optional[str] = None) -> str:
    """
    Determine canonical subject from explicit subject selection or PDF content/filename.
    Respects explicit valid user subject choice when text doesn't strongly contradict it.
    """
    explicit = resolve_canonical_subject(requested_subject, exam_id)
    combined = f"{filename} {text_sample[:4000]}".lower()

    # Check explicit non-default override vs text keyword scoring
    scores: Dict[str, int] = {}
    for canon_id, meta in CANONICAL_SUBJECTS.items():
        hits = sum(combined.count(kw) for kw in meta["keywords"])
        if hits > 0:
            scores[canon_id] = hits

    if explicit:
        # Only override explicit choice if the filename itself strongly indicates a different subject
        fname_lower = filename.lower()
        for canon_id, meta in CANONICAL_SUBJECTS.items():
            if any(kw in fname_lower for kw in meta["keywords"][:4]):
                return canon_id
        return explicit

    if scores:
        # Prefer subjects compatible with requested exam if provided
        if exam_id in EXAM_PROFILES:
            allowed = set(EXAM_PROFILES[exam_id]["supported_canonical_subjects"])
            compat_scores = {k: v for k, v in scores.items() if k in allowed}
            if compat_scores:
                return max(compat_scores, key=compat_scores.get)
        return max(scores, key=scores.get)

    if exam_id == "gate":
        return "gate-pds"
    return "physics"


def get_compatible_exams(canonical_subject_id: str) -> List[str]:
    meta = CANONICAL_SUBJECTS.get(canonical_subject_id)
    if not meta:
        return []
    return list(meta["compatible_exams"])


def is_subject_compatible_with_exam(canonical_subject_id: str, exam_id: str) -> bool:
    profile = EXAM_PROFILES.get(exam_id)
    if not profile:
        return False
    return canonical_subject_id in profile["supported_canonical_subjects"]


def get_exam_subject_id(canonical_subject_id: str, exam_id: str) -> Optional[str]:
    meta = CANONICAL_SUBJECTS.get(canonical_subject_id)
    if not meta:
        return None
    return meta["exam_subject_ids"].get(exam_id)


def get_all_subject_rows() -> List[Dict[str, Any]]:
    """Expand canonical subjects into exam-scoped Subject table seed rows."""
    rows: List[Dict[str, Any]] = []
    for canon_id, meta in CANONICAL_SUBJECTS.items():
        for exam_id, subj_id in meta["exam_subject_ids"].items():
            rows.append({
                "id": subj_id,
                "exam_id": exam_id,
                "name": meta["name"],
                "slug": meta["slug"],
                "color": meta["color"],
                "icon_name": meta["icon_name"],
                "canonical_subject_id": canon_id,
            })
    return rows
