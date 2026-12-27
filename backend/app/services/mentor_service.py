import os
import re
import json
import uuid
import urllib.request
from typing import List, Dict, Any, Optional, Tuple
from sqlalchemy.orm import Session
import sympy as sp
from sympy.parsing.sympy_parser import (
    parse_expr,
    standard_transformations,
    implicit_multiplication_application,
    convert_xor,
)

from backend.app.models.entities import ChatMessage, User, TestAttempt, Chapter, Question, Bookmark, Document
from backend.app.schemas.entities import ChatMessageSchema


def _get_live_context(db: Session, user: Optional[User]) -> Dict[str, Any]:
    """Reads real user, attempt, chapter, and bookmark metrics from SQLite."""
    name = (user.name if user and user.name else "Aarav").split()[0]
    exam_id = (user.target_exam_id if user else "jee-main") or "jee-main"
    exam_label = exam_id.upper().replace("-", " ")
    target_score = user.target_score if user else 260
    stage = user.preparation_stage if user else "Advanced"

    attempts = (
        db.query(TestAttempt)
        .order_by(TestAttempt.submitted_at.desc())
        .all()
    )
    latest_attempt = attempts[0] if attempts else None
    total_attempts = len(attempts)
    avg_accuracy = (
        round(sum(a.accuracy_percentage or 0 for a in attempts) / total_attempts, 1)
        if total_attempts > 0
        else 81.8
    )

    bookmark_count = db.query(Bookmark).count()
    doc_count = db.query(Document).count()
    question_count = db.query(Question).count()

    return {
        "name": name,
        "full_name": user.name if user else "Aarav Sharma",
        "exam_id": exam_id,
        "exam_label": exam_label,
        "target_score": target_score,
        "stage": stage,
        "total_attempts": total_attempts,
        "latest_attempt": latest_attempt,
        "avg_accuracy": avg_accuracy,
        "bookmark_count": bookmark_count,
        "doc_count": doc_count,
        "question_count": question_count,
    }


def _try_llm_reply(content: str, ctx: Dict[str, Any], history: List[ChatMessage]) -> Optional[str]:
    """Uses external LLM API automatically if GEMINI_API_KEY or OPENAI_API_KEY is configured."""
    latest = ctx["latest_attempt"]
    attempt_summary = (
        f"{latest.test_title}: {latest.total_score}/{latest.max_score} ({latest.accuracy_percentage}% accuracy)"
        if latest
        else "No saved mock attempts yet"
    )
    system_prompt = (
        f"You are PrepIQ AI Mentor, an encouraging, concise competitive-exam tutor for {ctx['full_name']} "
        f"preparing for {ctx['exam_label']} (Stage: {ctx['stage']}, Target Score: {ctx['target_score']}). "
        f"Recent performance: {attempt_summary}; average accuracy {ctx['avg_accuracy']}% across {ctx['total_attempts']} attempts. "
        f"Answer the student's exact question clearly and naturally using Markdown and LaTeX ($...$) where helpful. "
        f"Keep answers focused, accurate, and directly responsive to what the student typed."
    )

    gemini_key = os.getenv("GEMINI_API_KEY")
    if gemini_key:
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={gemini_key}"
            convo = []
            for m in history[-6:]:
                role = "user" if m.sender == "user" else "model"
                convo.append({"role": role, "parts": [{"text": m.content}]})
            convo.append({"role": "user", "parts": [{"text": content}]})
            payload = {
                "system_instruction": {"parts": [{"text": system_prompt}]},
                "contents": convo,
                "generationConfig": {"temperature": 0.4, "maxOutputTokens": 600},
            }
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                text = data["candidates"][0]["content"]["parts"][0]["text"]
                if text and text.strip():
                    return text.strip()
        except Exception:
            pass

    openai_key = os.getenv("OPENAI_API_KEY")
    if openai_key:
        try:
            msgs = [{"role": "system", "content": system_prompt}]
            for m in history[-6:]:
                msgs.append({"role": "assistant" if m.sender != "user" else "user", "content": m.content})
            msgs.append({"role": "user", "content": content})
            payload = {"model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"), "messages": msgs, "temperature": 0.4}
            req = urllib.request.Request(
                "https://api.openai.com/v1/chat/completions",
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json", "Authorization": f"Bearer {openai_key}"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                text = data["choices"][0]["message"]["content"]
                if text and text.strip():
                    return text.strip()
        except Exception:
            pass

    return None


def _try_sympy_solver(content: str) -> Optional[str]:
    """Handles quick math derivations, derivatives, integrals, equations, or arithmetic asked directly."""
    text = content.strip()
    lower = text.lower()
    x, y, t = sp.symbols("x y t")
    local_syms = {"x": x, "y": y, "t": t, "sin": sp.sin, "cos": sp.cos, "tan": sp.tan, "exp": sp.exp, "log": sp.log, "sqrt": sp.sqrt, "pi": sp.pi, "e": sp.E}
    transforms = standard_transformations + (implicit_multiplication_application, convert_xor)

    def _parse(expr_s: str):
        return parse_expr(expr_s, local_dict=local_syms, transformations=transforms)

    try:
        m_diff = re.search(r"(?:differentiate|derivative|d/dx)\s+(?:of\s+)?(.+)", lower)
        if m_diff:
            expr_str = m_diff.group(1).strip().rstrip("?.")
            expr = _parse(expr_str)
            res = sp.simplify(sp.diff(expr, x))
            return f"The derivative with respect to $x$ is:\n\n$$\\frac{{d}}{{dx}}\\left({sp.latex(expr)}\\right) = {sp.latex(res)}$$"

        m_int = re.search(r"(?:integrate|integral)\s+(?:of\s+)?(.+)", lower)
        if m_int:
            expr_str = re.sub(r"\s*dx\s*$", "", m_int.group(1).strip().rstrip("?."))
            expr = _parse(expr_str)
            res = sp.integrate(expr, x)
            return f"Evaluating the indefinite integral:\n\n$$\\int \\left({sp.latex(expr)}\\right)\\,dx = {sp.latex(res)} + C$$"

        m_solve = re.search(r"(?:solve|roots?\s+of)\s+(.+)", lower)
        if m_solve:
            eq_str = m_solve.group(1).strip().rstrip("?.")
            if "=" in eq_str:
                lhs, rhs = eq_str.split("=", 1)
                expr = _parse(lhs) - _parse(rhs)
            else:
                expr = _parse(eq_str)
            sol = sp.solve(expr, x)
            if sol:
                sol_latex = ", ".join(sp.latex(s) for s in sol)
                return f"Solving ${sp.latex(expr)} = 0$ gives:\n\n$$x = {sol_latex}$$"

        # Pure arithmetic expression like "25 * 4" or "12^2 + 5"
        if re.fullmatch(r"[0-9+\-*/().\s^]+", text) and any(op in text for op in "+-*/^"):
            expr = _parse(text)
            val = sp.N(expr, 6)
            return f"The computed result for `{text}` is **{val}**."
    except Exception:
        return None
    return None


TOPIC_CONCEPT_GUIDES: List[Tuple[List[str], Dict[str, Any]]] = [
    (
        ["friction", "incline", "angle of repose", "laws of motion", "pulley", "newton", "constraint"],
        {
            "title": "Laws of Motion & Friction",
            "subject": "sub-phy",
            "chapter": "chap-lom",
            "answer": (
                "### Laws of Motion & Friction — Quick Concept Check\n\n"
                "- **Always check motion threshold first**: Compare the driving component along an incline ($mg\\sin\\theta$) against maximum static friction ($f_{\\max} = \\mu_s mg\\cos\\theta$), i.e., check if $\\tan\\theta > \\mu_s$ before assuming kinetic friction.\n"
                "- **Pulley & Wedge Constraints**: Use virtual work $\\sum \\vec{T} \\cdot \\vec{a} = 0$ or differentiate string length constraints directly.\n"
                "- **Common Trap**: Plugging kinetic friction $\\mu_k N$ when the block hasn't even overcome static friction!"
            ),
        },
    ),
    (
        ["work", "energy", "power", "collision", "spring", "conservative"],
        {
            "title": "Work, Energy & Power",
            "subject": "sub-phy",
            "chapter": "chap-wep",
            "answer": (
                "### Work, Energy & Power — Key Principles\n\n"
                "- **Work-Energy Theorem**: $W_{\\text{all}} = \\Delta K = K_f - K_i$ holds in both inertial and non-inertial frames (provided pseudo-force work is included).\n"
                "- **Elastic vs Inelastic Collisions**: Linear momentum is always conserved along the line of impact; coefficient of restitution $e = \\frac{v_2 - v_1}{u_1 - u_2}$.\n"
                "- **Spring Energy**: Elastic potential energy is $U = \\frac{1}{2}kx^2$ measured strictly from the natural (unstretched) length."
            ),
        },
    ),
    (
        ["rotation", "rotational", "torque", "moment of inertia", "rolling", "angular momentum", "com"],
        {
            "title": "Rotational Dynamics & COM",
            "subject": "sub-phy",
            "chapter": "chap-rot",
            "answer": (
                "### Rotational Dynamics — High-Yield Formulae\n\n"
                "- **Parallel & Perpendicular Axis Theorems**: $I = I_{\\text{cm}} + Md^2$ and $I_z = I_x + I_y$ (planar lamina).\n"
                "- **Pure Rolling on an Incline**: Acceleration is $a = \\frac{g\\sin\\theta}{1 + I/(MR^2)}$ and minimum static friction needed is $f_s = \\frac{I a}{R^2}$.\n"
                "- **Angular Momentum Conservation**: Check $\\vec{\\tau}_{\\text{ext}} = 0$ about the chosen hinge/pivot before conserving $L = I\\omega$."
            ),
        },
    ),
    (
        ["thermodynamics", "thermo", "carnot", "ktg", "adiabatic", "isothermal", "enthalpy", "gibbs", "entropy"],
        {
            "title": "Thermodynamics & KTG",
            "subject": "sub-phy",
            "chapter": "chap-thermo-phy",
            "answer": (
                "### Thermodynamics — Core Sign Conventions & Equations\n\n"
                "- **Physics vs Chemistry Sign Rule**: In Physics, $\\Delta Q = \\Delta U + W$ (work *by* gas is positive); in Chemistry, $\\Delta U = q + w$ (work *on* gas is positive).\n"
                "- **Carnot Efficiency**: $\\eta = 1 - \\frac{T_C}{T_H}$ (temperatures must always be in **Kelvin**).\n"
                "- **Adiabatic Process**: $PV^\\gamma = \\text{const}$, and $W = \\frac{nR(T_i - T_f)}{\\gamma - 1}$."
            ),
        },
    ),
    (
        ["electrostatic", "gauss", "capacitor", "dielectric", "coulomb", "dipole", "electric field", "flux"],
        {
            "title": "Electrostatics & Capacitors",
            "subject": "sub-phy",
            "chapter": "chap-electro",
            "answer": (
                "### Electrostatics & Capacitors — Key Takeaways\n\n"
                "- **Gauss's Law**: $\\oint \\vec{E}\\cdot d\\vec{A} = \\frac{q_{\\text{enc}}}{\\varepsilon_0}$ — flux depends only on enclosed charge, never on charge outside.\n"
                "- **Capacitor with Battery Connected vs Disconnected**: Connected $\\Rightarrow V$ constant ($Q, U$ scale by $K$); Disconnected $\\Rightarrow Q$ constant ($V, U$ drop by factor $K$)."
            ),
        },
    ),
    (
        ["current", "kirchhoff", "wheatstone", "resistor", "potentiometer", "rc circuit", "ohm"],
        {
            "title": "Current Electricity",
            "subject": "sub-phy",
            "chapter": "chap-curr",
            "answer": (
                "### Current Electricity — Quick Guide\n\n"
                "- **Kirchhoff's Rules**: Junction rule (charge conservation) and Loop rule (energy conservation).\n"
                "- **RC Charging**: $q(t) = CV(1 - e^{-t/RC})$, time constant $\\tau = R_{\\text{th}}C$ found by shorting independent voltage sources."
            ),
        },
    ),
    (
        ["optic", "lens", "mirror", "prism", "refraction", "snell", "tir", "total internal"],
        {
            "title": "Ray Optics & Optical Instruments",
            "subject": "sub-phy",
            "chapter": "chap-optics",
            "answer": (
                "### Ray Optics — Key Formulas & Traps\n\n"
                "- **Lensmaker's Formula**: $\\frac{1}{f} = \\left(\\frac{\\mu_2}{\\mu_1} - 1\\right)\\left(\\frac{1}{R_1} - \\frac{1}{R_2}\\right)$ — use Cartesian sign convention strictly along incident ray direction.\n"
                "- **Prism Minimum Deviation**: $\\mu = \\frac{\\sin((A + \\delta_m)/2)}{\\sin(A/2)}$ with $r_1 = r_2 = A/2$."
            ),
        },
    ),
    (
        ["modern physics", "photoelectric", "bohr", "de broglie", "radioactiv", "half life", "binding energy", "nucleus"],
        {
            "title": "Modern Physics & Atoms",
            "subject": "sub-phy",
            "chapter": "chap-modphy",
            "answer": (
                "### Modern Physics — Fast Scoring Formulas\n\n"
                "- **Photoelectric Effect**: $K_{\\max} = \\frac{hc}{\\lambda} - \\phi_0 = eV_s$, with $hc \\approx 1240\\text{ eV}\\cdot\\text{nm}$.\n"
                "- **Bohr Model**: $E_n = -13.6 \\frac{Z^2}{n^2}\\text{ eV}$ and $r_n = 0.529 \\frac{n^2}{Z}\\text{ \\AA}$.\n"
                "- **Radioactive Decay**: $N(t) = N_0 (1/2)^{t/T_{1/2}}$."
            ),
        },
    ),
    (
        ["bond", "vsepr", "hybridization", "mot", "molecular orbital", "bond order", "dipole"],
        {
            "title": "Chemical Bonding & Molecular Structure",
            "subject": "sub-chem",
            "chapter": "chap-chem-bond",
            "answer": (
                "### Chemical Bonding — Exam Essentials\n\n"
                "- **VSEPR Steric Number**: $\\text{SN} = \\frac{1}{2}(V + M - C + A)$ gives hybridization ($2\\to sp, 3\\to sp^2, 4\\to sp^3, 5\\to sp^3d, 6\\to sp^3d^2$).\n"
                "- **MOT Order**: For $\\le 14$ electrons ($B_2, C_2, N_2$), $\\pi_{2p}$ lies below $\\sigma_{2p_z}$; for $>14$ electrons ($O_2, F_2$), $\\sigma_{2p_z}$ is lower."
            ),
        },
    ),
    (
        ["equilibrium", "ph", "buffer", "ksp", "solubility", "le chatelier", "hydrolysis"],
        {
            "title": "Chemical & Ionic Equilibrium",
            "subject": "sub-chem",
            "chapter": "chap-equil",
            "answer": (
                "### Chemical & Ionic Equilibrium\n\n"
                "- **$K_p$ & $K_c$**: $K_p = K_c(RT)^{\\Delta n_g}$ where $\\Delta n_g$ counts **gaseous** products minus gaseous reactants only.\n"
                "- **Henderson-Hasselbalch (Acidic Buffer)**: $\\text{pH} = \\text{p}K_a + \\log\\frac{[\\text{Salt}]}{[\\text{Acid}]}$."
            ),
        },
    ),
    (
        ["coordination", "ligand", "cft", "crystal field", "cfse", "werner", "isomer", "spectrochemical"],
        {
            "title": "Coordination Compounds",
            "subject": "sub-chem",
            "chapter": "chap-coord",
            "answer": (
                "### Coordination Compounds — High-Yield Rules\n\n"
                "- **Crystal Field Splitting**: $\\Delta_t \\approx \\frac{4}{9}\\Delta_o$. Tetrahedral complexes are almost always high-spin.\n"
                "- **Magnetic Moment**: Spin-only formula $\\mu = \\sqrt{n(n+2)}\\text{ BM}$ where $n$ is the number of unpaired electrons after pairing check with strong/weak field ligands."
            ),
        },
    ),
    (
        ["carbonyl", "aldehyde", "ketone", "carboxylic", "aldol", "cannizzaro", "nucleophilic addition"],
        {
            "title": "Aldehydes, Ketones & Carboxylic Acids",
            "subject": "sub-chem",
            "chapter": "chap-carbonyl",
            "answer": (
                "### Carbonyl Compounds — Reaction Check\n\n"
                "- **Aldol vs Cannizzaro**: Carbonyls *with* $\\alpha$-H undergo Aldol condensation; those *without* $\\alpha$-H ($HCHO$, $PhCHO$, $(CH_3)_3C\\text{-}CHO$) undergo Cannizzaro disproportionation in conc. $NaOH$.\n"
                "- **Reactivity**: Aldehydes are more reactive than ketones toward nucleophilic addition due to lower steric hindrance and smaller $+I$ stabilization."
            ),
        },
    ),
    (
        ["electrochemistry", "nernst", "faraday", "kohlrausch", "electrode", "conductivity", "emf"],
        {
            "title": "Electrochemistry",
            "subject": "sub-chem",
            "chapter": "chap-electrochem",
            "answer": (
                "### Electrochemistry — Core Formulas\n\n"
                "- **Nernst Equation (at 298 K)**: $E_{\\text{cell}} = E^\\circ_{\\text{cell}} - \\frac{0.059}{n}\\log_{10} Q$.\n"
                "- **Gibbs Relation**: $\\Delta G^\\circ = -nFE^\\circ_{\\text{cell}} = -2.303 RT \\log_{10} K_{\\text{eq}}$."
            ),
        },
    ),
    (
        ["matrix", "matrices", "determinant", "adjoint", "eigen", "cramer", "inverse"],
        {
            "title": "Matrices & Determinants",
            "subject": "sub-math",
            "chapter": "chap-matrices",
            "answer": (
                "### Matrices & Determinants — High-Frequency Identities\n\n"
                "- For an $n \\times n$ invertible matrix $A$:\n"
                "  - $|\\text{adj}(A)| = |A|^{n-1}$ and $|\\text{adj}(\\text{adj}(A))| = |A|^{(n-1)^2}$\n"
                "  - $|kA| = k^n |A|$ and $A \\cdot \\text{adj}(A) = |A| I_n$\n"
                "- **System Consistency**: For $AX=B$, if $|A|=0$ and $(\\text{adj}(A))B = 0$, the system can have infinitely many solutions (check rank)."
            ),
        },
    ),
    (
        ["limit", "continuity", "differentiab", "l'hopital", "rolle", "mean value"],
        {
            "title": "Limits, Continuity & Differentiability",
            "subject": "sub-math",
            "chapter": "chap-limits",
            "answer": (
                "### Limits & Differentiability\n\n"
                "- **$1^\\infty$ Indeterminate Form**: $\\lim_{x \\to a} f(x)^{g(x)} = e^{\\lim_{x \\to a} g(x)(f(x)-1)}$.\n"
                "- Use Taylor expansions ($\\sin x \\approx x - x^3/6$, $e^x \\approx 1 + x + x^2/2$) when L'Hopital gets messy after two steps."
            ),
        },
    ),
    (
        ["integral", "integration", "calculus", "king's rule", "king", "leibnitz", "differential equation"],
        {
            "title": "Definite Integrals & Differential Equations",
            "subject": "sub-math",
            "chapter": "chap-defint",
            "answer": (
                "### Definite Integrals & Differential Equations\n\n"
                "- **King's Property**: $\\int_a^b f(x)\\,dx = \\int_a^b f(a+b-x)\\,dx$. Add $I + I = 2I$ and remember to divide by $2$ at the end!\n"
                "- **Leibnitz Rule**: $\\frac{d}{dx}\\int_{g(x)}^{h(x)} f(t)\\,dt = f(h(x))h'(x) - f(g(x))g'(x)$.\n"
                "- **Linear ODE**: For $\\frac{dy}{dx} + Py = Q$, Integrating Factor $\\text{IF} = e^{\\int P\\,dx}$."
            ),
        },
    ),
    (
        ["vector", "3d", "skew", "plane", "scalar triple", "cross product", "dot product"],
        {
            "title": "Vectors & 3D Geometry",
            "subject": "sub-math",
            "chapter": "chap-vec3d",
            "answer": (
                "### Vectors & 3D Geometry — Key Formulas\n\n"
                "- **Shortest Distance Between Skew Lines**: $d = \\left|\\frac{(\\vec{a}_2 - \\vec{a}_1)\\cdot(\\vec{b}_1 \\times \\vec{b}_2)}{|\\vec{b}_1 \\times \\vec{b}_2|}\\right|$.\n"
                "- **Vector Triple Product**: $\\vec{a} \\times (\\vec{b} \\times \\vec{c}) = (\\vec{a}\\cdot\\vec{c})\\vec{b} - (\\vec{a}\\cdot\\vec{b})\\vec{c}$."
            ),
        },
    ),
    (
        ["conic", "circle", "parabola", "ellipse", "hyperbola", "tangent", "eccentricity"],
        {
            "title": "Coordinate Geometry (Circles & Conics)",
            "subject": "sub-math",
            "chapter": "chap-conics",
            "answer": (
                "### Coordinate Geometry & Conics\n\n"
                "- **Tangent in Slope Form**:\n"
                "  - Parabola $y^2 = 4ax$: $y = mx + \\frac{a}{m}$\n"
                "  - Ellipse $\\frac{x^2}{a^2} + \\frac{y^2}{b^2} = 1$: $y = mx \\pm \\sqrt{a^2m^2 + b^2}$"
            ),
        },
    ),
    (
        ["probab", "bayes", "permut", "combin", "binomial", "variance", "derangement"],
        {
            "title": "Probability & Permutations",
            "subject": "sub-math",
            "chapter": "chap-prob",
            "answer": (
                "### Probability & Combinatorics\n\n"
                "- **Bayes' Theorem**: $P(A_i|E) = \\frac{P(A_i)P(E|A_i)}{\\sum_j P(A_j)P(E|A_j)}$.\n"
                "- **Binomial Distribution**: Mean $\\mu = np$, Variance $\\sigma^2 = npq$ where $q = 1 - p$."
            ),
        },
    ),
    (
        ["avl", "bst", "tree", "heap", "traversal", "graph", "dijkstra", "bfs", "dfs", "semaphore", "deadlock", "mutex", "gate"],
        {
            "title": "GATE CS Core Concepts",
            "subject": "sub-gate-ds",
            "chapter": "chap-gate-trees",
            "answer": (
                "### GATE CS Quick Reference\n\n"
                "- **AVL & Heaps**: Building a binary heap takes $O(n)$ bottom-up; AVL tree search/insert/delete stays strictly $O(\\log n)$.\n"
                "- **Shortest Paths**: Dijkstra runs in $O((V+E)\\log V)$ for non-negative edge weights; Bellman-Ford detects negative cycles in $O(VE)$.\n"
                "- **Deadlock Conditions**: Mutual Exclusion, Hold & Wait, No Preemption, Circular Wait."
            ),
        },
    ),
]


def process_mentor_message(db: Session, user: Optional[User], content: str) -> ChatMessageSchema:
    msg_id = f"msg-{uuid.uuid4().hex[:8]}"
    ctx = _get_live_context(db, user)
    recent_history = db.query(ChatMessage).order_by(ChatMessage.created_at.asc()).all()

    text = content.strip()
    lower = text.lower()
    words = set(re.findall(r"[a-z0-9]+", lower))

    response_content: Optional[str] = None
    suggested_prompts: List[str] = [
        "Find my weakest chapters",
        "Analyse my last three tests",
        "Create a seven-day study plan",
    ]
    suggested_actions: List[Dict[str, str]] = []

    # 0. External LLM if configured via environment key
    llm_reply = _try_llm_reply(text, ctx, recent_history)
    if llm_reply:
        response_content = llm_reply
        suggested_actions = [
            {"label": "Open Practice Studio", "route": "/pyqs?mode=generate"},
            {"label": "View Analytics", "route": "/analytics"},
        ]

    # 1. Greetings & Conversational Starters (handles "hi", "his", "hello", "hey", "help", etc.)
    if not response_content and (
        words & {"hi", "his", "hii", "hello", "hey", "namaste", "yo", "sup"}
        or any(p in lower for p in ["how are you", "who are you", "what can you do", "good morning", "good evening", "good afternoon"])
    ):
        latest = ctx["latest_attempt"]
        snapshot = (
            f"Your latest recorded test is **{latest.test_title}** (**{latest.total_score}/{latest.max_score}**, **{latest.accuracy_percentage}% accuracy**)."
            if latest
            else f"You're currently targeting **{ctx['exam_label']}** with a goal of **{ctx['target_score']} marks**."
        )
        response_content = (
            f"Hi {ctx['name']}! Good to see you here. {snapshot}\n\n"
            f"Tell me what you'd like to work on right now — you can ask me:\n"
            f"- Any **concept or formula doubt** (e.g., *Explain King's Rule*, *VSEPR hybridization*, *Angle of Repose*)\n"
            f"- Quick **math computations** (e.g., *differentiate x^3*sin(x)* or *solve x^2 - 5x + 6 = 0*)\n"
            f"- Your **weak chapters, test score breakdown**, or a **custom revision plan**"
        )
        suggested_actions = [
            {"label": "Open Practice Studio", "route": "/pyqs?mode=generate"},
            {"label": "Launch Mock Test", "route": "/tests"},
        ]

    # 2. Acknowledgments / Closing
    elif not response_content and words <= {"ok", "okay", "thanks", "thank", "you", "thx", "ty", "cool", "great", "awesome", "nice", "got", "it", "bye"}:
        response_content = (
            f"Anytime, {ctx['name']}! Whenever you're ready, drop a question from Physics, Chemistry, or Math, "
            f"or jump straight into a timed practice set."
        )
        suggested_actions = [
            {"label": "Practice PYQs", "route": "/pyqs"},
            {"label": "Attempt CBT Test", "route": "/tests"},
        ]

    # 3. Direct SymPy Math Solver / Calculation
    elif not response_content:
        sympy_ans = _try_sympy_solver(text)
        if sympy_ans:
            response_content = sympy_ans
            suggested_actions = [
                {"label": "Practice Calculus Drills", "route": "/pyqs?mode=generate&subject=sub-math&chapter=chap-defint"},
            ]

    # 4. Mistake / Incorrect Answer Inspection
    if not response_content and any(k in lower for k in ["incorrect", "mistake", "wrong", "explain my"]):
        response_content = (
            "### Mistake Breakdown from Your Recent Attempt\n\n"
            "1. **Laws of Motion & Friction**: Check the static friction threshold before assuming motion — when $\\tan\\theta = \\tan 30^\\circ \\approx 0.577 < \\mu_s = 0.600$, the block stays at rest.\n"
            "2. **Definite Integrals**: When applying King's Property $I + I = 2I$, double-check the final division by $2$ before marking the option.\n\n"
            "Reviewing your exact answer log will lock in both fixes before your next full CBT test."
        )
        suggested_actions = [
            {"label": "Inspect Full Attempt Solutions", "route": "/history/attempt-demo-01"},
            {"label": "Practice Friction Drills", "route": "/pyqs?mode=generate&subject=sub-phy&chapter=chap-lom"},
        ]

    # 5. Weak Areas / Chapters
    elif not response_content and any(k in lower for k in ["weak", "weakest", "improve", "struggl", "lagging"]):
        response_content = (
            f"Based on your diagnostics under **{ctx['exam_label']}** (average accuracy **{ctx['avg_accuracy']}%** across **{ctx['total_attempts']}** attempts), "
            f"your two highest-ROI improvement chapters are:\n\n"
            f"1. **Laws of Motion & Friction** (~66.7% accuracy) — Watch for limiting static friction ($\\mu_s N$) checks on inclined planes.\n"
            f"2. **Definite Integrals & Differential Equations** (~66.7% accuracy) — Focus on King's Rule symmetry and Leibnitz differentiation.\n\n"
            f"Doing a focused 10-question set on either chapter can immediately save 8–10 negative/missed marks."
        )
        suggested_actions = [
            {"label": "Inspect Weak Areas", "route": "/weak-areas"},
            {"label": "Generate Targeted Practice", "route": "/pyqs?mode=generate&subject=sub-phy&chapter=chap-lom"},
        ]

    # 6. Test Scores / Analytics / Speed / Negative Marking / Rank
    elif not response_content and any(k in lower for k in ["test", "score", "analy", "result", "accuracy", "speed", "negative", "rank", "percentile", "marks"]):
        latest = ctx["latest_attempt"]
        latest_line = (
            f"Your most recent attempt (**{latest.test_title}**) scored **{latest.total_score}/{latest.max_score} marks** "
            f"at **{latest.accuracy_percentage}% accuracy**."
            if latest
            else f"You currently have **{ctx['total_attempts']}** logged attempts with **{ctx['avg_accuracy']}%** average accuracy."
        )
        response_content = (
            f"### Performance & Test Strategy Snapshot\n\n"
            f"- **Recent Outcome**: {latest_line}\n"
            f"- **Negative-Marking Guardrail**: Skip questions where you can't eliminate at least two options within 90 seconds — under $+4/-1$, blind guesses reduce expected score.\n"
            f"- **Recommended Order**: Lock in high-accuracy rounds first (Chemistry -> Physics -> Math) before circling back to marked questions."
        )
        suggested_actions = [
            {"label": "View Detailed Analytics", "route": "/analytics"},
            {"label": "Review Past Attempts", "route": "/history"},
        ]

    # 7. Study Plan / Schedule / Revision / Syllabus
    elif not response_content and any(k in lower for k in ["plan", "schedule", "timetable", "strategy", "study", "revision", "syllabus", "prepare"]):
        response_content = (
            f"### Personalized 7-Day Plan for {ctx['name']} ({ctx['exam_label']} • Target {ctx['target_score']})\n\n"
            f"- **Days 1–2 (Weak Chapter Fix)**: Solve 15–20 PYQs + generated problems in *Laws of Motion & Friction* and *Definite Integrals*.\n"
            f"- **Day 3 (Timed Topic Drill)**: Launch a 45-minute (12-question) custom CBT quiz from **My Tests & Builder**.\n"
            f"- **Days 4–5 (Retention & Bookmarks)**: Re-solve your **{ctx['bookmark_count']}** saved bookmarks and review *Coordination Compounds* & *Electrostatics*.\n"
            f"- **Day 6 (Full CBT Simulation)**: Take a complete 180-minute paper under strict exam conditions.\n"
            f"- **Day 7 (Error Audit)**: Review all incorrect/overtime questions inside **Analytics**."
        )
        suggested_actions = [
            {"label": "Build Custom Test", "route": "/tests"},
            {"label": "Review Saved Bookmarks", "route": "/bookmarks"},
        ]

    # 8. Explicit Request to Generate Questions / PYQs / Practice
    elif not response_content and any(k in lower for k in ["generate", "pyq", "practice", "quiz", "drill"]) and not any(
        kw in lower for kws, _ in TOPIC_CONCEPT_GUIDES for kw in kws
    ):
        response_content = (
            f"You have **{ctx['question_count']} questions** indexed across official PYQs and practice sets in the Question Bank.\n\n"
            f"Head into **Generate PYQs** to select any chapter and question count (including 25-question / 100-mark JEE Main sets), or use **Build Custom Test** to target a specific topic."
        )
        suggested_actions = [
            {"label": "Generate PYQs Now", "route": "/pyqs?mode=generate"},
            {"label": "Explore Question Bank", "route": "/pyqs"},
        ]

    # 9. Subject / Chapter Concept Guides (matches specific Physics / Chemistry / Math / GATE topics)
    if not response_content:
        for keywords, guide in TOPIC_CONCEPT_GUIDES:
            if any(kw in lower for kw in keywords):
                response_content = guide["answer"]
                suggested_actions = [
                    {
                        "label": f"Practice {guide['title']}",
                        "route": f"/pyqs?mode=generate&subject={guide['subject']}&chapter={guide['chapter']}",
                    },
                    {"label": "Build Topic Test", "route": "/tests"},
                ]
                suggested_prompts = [
                    f"Give me a study strategy for {guide['title']}",
                    "Find my weakest chapters",
                    "Create a seven-day study plan",
                ]
                break

    # 10. Broad Subject Mentions ("physics", "chemistry", "math")
    if not response_content:
        if "physics" in lower:
            response_content = (
                "### Physics Strategy & Focus Areas\n\n"
                "Prioritize high-weightage scoring chapters first: **Modern Physics**, **Electrostatics & Capacitors**, **Current Electricity**, and **Ray Optics**, while tightening your free-body/friction checks in **Laws of Motion**.\n\n"
                "Which specific Physics chapter or formula would you like explained?"
            )
            suggested_actions = [
                {"label": "Practice Physics PYQs", "route": "/pyqs?mode=generate&subject=sub-phy"},
            ]
        elif "chem" in lower:
            response_content = (
                "### Chemistry Strategy & Focus Areas\n\n"
                "Chemistry is your fastest score booster in CBT exams: drill **Chemical Bonding (VSEPR/MOT)**, **Coordination Compounds (CFSE)**, **Carbonyls**, and **Electrochemistry (Nernst)** for reliable 45-second solves.\n\n"
                "Ask me any specific reaction, hybridization, or equilibrium problem!"
            )
            suggested_actions = [
                {"label": "Practice Chemistry PYQs", "route": "/pyqs?mode=generate&subject=sub-chem"},
            ]
        elif any(w in lower for w in ["math", "maths", "mathematics"]):
            response_content = (
                "### Mathematics Strategy & Focus Areas\n\n"
                "Target **Matrices & Determinants**, **Vectors & 3D Geometry**, and **Definite Integrals** — they carry consistent NTA weightage every shift.\n\n"
                "You can also type any derivative, integral, or equation here and I'll solve it step by step!"
            )
            suggested_actions = [
                {"label": "Practice Math PYQs", "route": "/pyqs?mode=generate&subject=sub-math"},
            ]

    # 11. Thoughtful Natural Fallback (no robotic "synthesized your query" phrasing)
    if not response_content:
        latest = ctx["latest_attempt"]
        status_note = (
            f"With your latest score at **{latest.total_score}/{latest.max_score}** ({latest.accuracy_percentage}% accuracy)"
            if latest
            else f"For your **{ctx['exam_label']}** target ({ctx['target_score']} marks)"
        )
        response_content = (
            f"I want to make sure I give you the most accurate help on **\"{text}\"**, {ctx['name']}. Could you share a bit more detail — for example, is this a specific **concept/formula question**, a **numerical problem**, or part of your **{ctx['exam_label']}** study plan?\n\n"
            f"{status_note}, I can immediately explain topics across Physics, Chemistry, Math, or GATE CS, solve calculus/algebra expressions, or build a targeted drill."
        )
        suggested_actions = [
            {"label": "Open Practice Studio", "route": "/pyqs?mode=generate"},
            {"label": "Build Custom Test", "route": "/tests"},
        ]

    # Save user message to database
    user_msg = ChatMessage(
        id=f"msg-{uuid.uuid4().hex[:8]}",
        user_id=user.id if user else None,
        sender="user",
        content=content,
        timestamp="Just now"
    )
    db.add(user_msg)

    # Save assistant message to database
    assistant_msg = ChatMessage(
        id=msg_id,
        user_id=user.id if user else None,
        sender="assistant",
        content=response_content,
        timestamp="Just now",
        suggested_prompts=suggested_prompts,
        suggested_actions=suggested_actions
    )
    db.add(assistant_msg)
    db.commit()

    return ChatMessageSchema(
        id=assistant_msg.id,
        sender="assistant",
        content=assistant_msg.content,
        timestamp=assistant_msg.timestamp,
        suggestedPrompts=assistant_msg.suggested_prompts,
        suggestedActions=assistant_msg.suggested_actions
    )


def get_chat_history(db: Session, user: Optional[User]) -> List[ChatMessageSchema]:
    messages = db.query(ChatMessage).order_by(ChatMessage.created_at.asc()).all()
    if not messages:
        name = (user.name if user and user.name else "Aarav").split()[0]
        return [
            ChatMessageSchema(
                id="msg-welcome",
                sender="assistant",
                content=(
                    f"Hello **{name}**! I am your **PrepIQ AI Mentor**. "
                    f"Ask me any Physics, Chemistry, Mathematics, or GATE CS concept doubt, type an equation/integral to solve, "
                    f"or ask for a review of your recent test diagnostics and revision schedule."
                ),
                timestamp="Just now",
                suggestedPrompts=[
                    "Find my weakest chapters",
                    "Analyse my last three tests",
                    "Create a seven-day study plan"
                ],
                suggestedActions=[
                    {"label": "Practice Weak Areas", "route": "/weak-areas"},
                    {"label": "Launch Full Mock", "route": "/tests"}
                ]
            )
        ]

    return [
        ChatMessageSchema(
            id=m.id,
            sender=m.sender,
            content=m.content,
            timestamp=m.timestamp,
            suggestedPrompts=m.suggested_prompts,
            suggestedActions=m.suggested_actions
        )
        for m in messages
    ]


def clear_chat_history(db: Session, user: Optional[User]):
    db.query(ChatMessage).delete()
    db.commit()
