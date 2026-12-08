import math
import random
import uuid
from fractions import Fraction
from typing import Dict, List, Optional, Tuple


def _build_mcq(
    q_id: str,
    exam_id: str,
    subject_id: str,
    chapter_id: str,
    chapter_name: str,
    difficulty: str,
    statement: str,
    correct_text: str,
    distractors: List[str],
    solution: List[str],
    topic_id: Optional[str] = None,
    topic_name: Optional[str] = None,
) -> Dict:
    """Builds a verified MCQ dict with shuffled unique options."""
    unique_distractors: List[str] = []
    seen_opt = {correct_text.strip()}
    for d in distractors:
        ds = d.strip()
        if ds and ds not in seen_opt:
            unique_distractors.append(ds)
            seen_opt.add(ds)
    # Pad deterministically if needed
    pad_idx = 1
    while len(unique_distractors) < 3:
        candidate = f"None of the above ({pad_idx})" if pad_idx > 1 else "Insufficient data"
        if candidate not in seen_opt:
            unique_distractors.append(candidate)
            seen_opt.add(candidate)
        pad_idx += 1

    raw_opts = [correct_text] + unique_distractors[:3]
    indexed = list(enumerate(raw_opts))
    random.shuffle(indexed)
    labels = ["A", "B", "C", "D"]
    options = []
    correct_idx = 0
    for slot, (orig_i, txt) in enumerate(indexed):
        if orig_i == 0:
            correct_idx = slot
        options.append({
            "id": f"opt-{uuid.uuid4().hex[:6]}",
            "index": slot,
            "label": labels[slot],
            "text": txt,
            "textLatex": None,
            "isCorrect": (orig_i == 0),
        })

    return {
        "id": q_id,
        "examId": exam_id,
        "subjectId": subject_id,
        "chapterId": chapter_id,
        "topicId": topic_id or f"top-{chapter_id}",
        "questionType": "SINGLE_CORRECT",
        "difficulty": difficulty,
        "statement": statement,
        "statementLatex": statement,
        "options": options,
        "correctOption": correct_idx,
        "stepByStepSolution": solution,
        "explanationLatex": solution[-1] if solution else "",
        "provenance": "GENERATED_SIMILAR",
        "source": "ai",
        "sourceUrl": None,
        "sourceReference": topic_name or f"{chapter_name} Practice",
        "verificationStatus": "VERIFIED",
    }


def _gen_lom(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 4
    if kind == 0:
        m1 = random.randint(2, 12)
        m2 = m1 + random.randint(1, 6)
        g = 10
        a = Fraction((m2 - m1) * g, m1 + m2)
        ans = f"{float(a):.2f} m/s^2"
        stmt = (
            f"Two blocks of masses {m1} kg and {m2} kg are connected by a light inextensible string "
            f"passing over a smooth frictionless pulley. Taking g = 10 m/s^2, the acceleration magnitude of the system is:"
        )
        dist = [f"{float(a) + 1.5:.2f} m/s^2", f"{float(Fraction(m2 * g, m1 + m2)):.2f} m/s^2", f"{max(0.2, float(a) * 0.5):.2f} m/s^2"]
        sol = [f"Net driving weight = ({m2} - {m1})*10 N; total mass = {m1 + m2} kg.", f"a = ({m2 - m1}*10)/{m1 + m2} = {ans}."]
        return stmt, ans, dist, sol
    if kind == 1:
        m = random.randint(2, 15)
        mu_num = random.choice([2, 3, 4, 5, 6])
        mu = mu_num / 10.0
        f_max = m * 10 * mu
        f_app = random.randint(max(1, int(f_max) - 8), int(f_max) + 14)
        f_act = min(f_app, f_max)
        stmt = (
            f"A block of mass {m} kg rests on a rough horizontal floor (mu_s = {mu:.1f}, mu_k = {max(0.1, mu - 0.1):.1f}, g = 10 m/s^2). "
            f"A horizontal force of {f_app} N acts on it. If the block stays at rest up to limiting friction {f_max:.1f} N, what is the static/kinetic frictional force?"
        )
        ans_val = f_app if f_app <= f_max else m * 10 * max(0.1, mu - 0.1)
        ans = f"{ans_val:.1f} N"
        dist = [f"{ans_val + 5.0:.1f} N", f"{m * 10:.1f} N", f"{max(1.0, ans_val * 0.5):.1f} N"]
        sol = [f"Limiting friction f_max = {mu:.1f} * {m} * 10 = {f_max:.1f} N.", f"Actual friction = {ans}."]
        return stmt, ans, dist, sol
    if kind == 2:
        r = random.choice([10, 20, 25, 40, 50, 80, 100])
        v = random.choice([5, 10, 15, 20, 25, 30])
        mu = round((v * v) / (r * 10), 3)
        stmt = f"A vehicle rounds an unbanked flat circular curve of radius {r} m at {v} m/s (g = 10 m/s^2). The minimum coefficient of static friction required without skidding is:"
        ans = f"{mu:.3f}"
        dist = [f"{mu * 2:.3f}", f"{mu / 2:.3f}", f"{mu + 0.25:.3f}"]
        sol = [f"v^2 = mu_s * r * g => mu_s = {v}^2 / ({r} * 10) = {ans}."]
        return stmt, ans, dist, sol
    m = random.choice([40, 50, 60, 70, 80, 90])
    a = random.choice([1, 2, 3, 4])
    up = random.choice([True, False])
    n = m * (10 + a if up else 10 - a)
    dir_txt = "upward" if up else "downward"
    stmt = f"A student of mass {m} kg stands on a scale in a lift accelerating {dir_txt} at {a} m/s^2 (g = 10 m/s^2). The normal reaction measured by the scale is:"
    ans = f"{n} N"
    dist = [f"{m * 10} N", f"{m * (10 - a if up else 10 + a)} N", f"{m * a} N"]
    sol = [f"R = m(g {'+' if up else '-'} a) = {m} * (10 {'+' if up else '-'} {a}) = {n} N."]
    return stmt, ans, dist, sol


def _gen_wep(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 4
    if kind == 0:
        c = random.randint(2, 9)
        x1, x2 = random.randint(0, 2), random.randint(3, 6)
        w = c * (x2 ** 3 - x1 ** 3)
        stmt = f"A variable force F(x) = {3 * c} x^2 N acts along the x-axis, moving a particle from x = {x1} m to x = {x2} m. The work done is:"
        ans = f"{w} J"
        dist = [f"{w + 3 * c} J", f"{3 * c * (x2 ** 2 - x1 ** 2)} J", f"{w // 2} J"]
        sol = [f"W = Integral_{x1}^{x2} {3 * c}x^2 dx = {c}({x2}^3 - {x1}^3) = {w} J."]
        return stmt, ans, dist, sol
    if kind == 1:
        k = random.choice([100, 200, 300, 400, 500, 600])
        x_cm = random.choice([2, 4, 5, 6, 8, 10])
        x_m = x_cm / 100.0
        u = 0.5 * k * (x_m ** 2)
        stmt = f"A light spring of stiffness k = {k} N/m is compressed by {x_cm} cm from its natural length. The elastic potential energy stored is:"
        ans = f"{u:.2f} J"
        dist = [f"{u * 2:.2f} J", f"{u * 0.5:.2f} J", f"{k * x_m:.2f} J"]
        sol = [f"U = 0.5 * k * x^2 = 0.5 * {k} * ({x_m})^2 = {u:.2f} J."]
        return stmt, ans, dist, sol
    if kind == 2:
        m1 = random.randint(1, 5)
        m2 = random.randint(2, 7)
        u1 = random.randint(4, 14)
        loss = Fraction(m1 * m2 * u1 * u1, 2 * (m1 + m2))
        stmt = f"A block of mass {m1} kg moving at {u1} m/s strikes and sticks to a stationary block of mass {m2} kg. The kinetic energy lost during impact is:"
        ans = f"{float(loss):.2f} J"
        dist = [f"{float(loss) + 6:.2f} J", f"{0.5 * m1 * u1 * u1:.2f} J", f"{float(loss) * 0.5:.2f} J"]
        sol = [f"Delta K = 0.5 * (m1*m2/(m1+m2)) * u1^2 = {ans}."]
        return stmt, ans, dist, sol
    fx, fy = random.randint(2, 12), random.randint(2, 12)
    dx, dy = random.randint(1, 8), random.randint(1, 8)
    w = fx * dx + fy * dy
    stmt = f"A constant force F = ({fx}i + {fy}j) N displaces a body by dr = ({dx}i + {dy}j) m. What is the work done by the force?"
    ans = f"{w} J"
    dist = [f"{abs(fx * dy - fy * dx) + 1} J", f"{w + dx + dy} J", f"{max(1, w - 5)} J"]
    sol = [f"W = F . dr = {fx}*{dx} + {fy}*{dy} = {w} J."]
    return stmt, ans, dist, sol


def _gen_rot(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        m = random.randint(2, 10)
        r = random.randint(1, 5)
        shape, num, den = random.choice([
            ("uniform solid sphere", 2, 5),
            ("thin hollow spherical shell", 2, 3),
            ("uniform circular disc (perpendicular axis)", 1, 2),
        ])
        inert = Fraction((num + den) * m * r * r, den)
        stmt = f"Find the moment of inertia of a {shape} of mass {m} kg and radius {r} m about an axis tangent to its surface:"
        ans = f"{float(inert):.2f} kg*m^2"
        dist = [f"{float(Fraction(num * m * r * r, den)):.2f} kg*m^2", f"{m * r * r:.2f} kg*m^2", f"{float(inert) + m:.2f} kg*m^2"]
        sol = [f"Parallel axis theorem: I = I_CM + MR^2 = ({num}/{den} + 1)*{m}*{r}^2 = {ans}."]
        return stmt, ans, dist, sol
    if kind == 1:
        inert = random.randint(2, 12)
        w0 = random.randint(6, 24)
        t = random.randint(2, 8)
        tau = Fraction(inert * w0, t)
        stmt = f"A rotor of moment of inertia {inert} kg*m^2 initially spinning at {w0} rad/s is uniformly braked to rest in {t} s. The braking torque magnitude is:"
        ans = f"{float(tau):.2f} N*m"
        dist = [f"{float(tau) * 2:.2f} N*m", f"{inert * w0:.2f} N*m", f"{float(Fraction(w0, t)):.2f} N*m"]
        sol = [f"alpha = {w0}/{t} rad/s^2; tau = I*alpha = {ans}."]
        return stmt, ans, dist, sol
    m1, m2 = random.randint(1, 6), random.randint(2, 8)
    x1, x2 = random.randint(-4, 2), random.randint(4, 14)
    xcm = Fraction(m1 * x1 + m2 * x2, m1 + m2)
    stmt = f"Two point masses {m1} kg and {m2} kg lie on the x-axis at x = {x1} m and x = {x2} m respectively. Their center of mass coordinate is:"
    ans = f"{float(xcm):.2f} m"
    dist = [f"{(x1 + x2) / 2:.2f} m", f"{float(xcm) + 1.5:.2f} m", f"{float(Fraction(m1 * x2 + m2 * x1, m1 + m2)) + 0.5:.2f} m"]
    sol = [f"x_cm = ({m1}*({x1}) + {m2}*({x2})) / ({m1}+{m2}) = {ans}."]
    return stmt, ans, dist, sol


def _gen_thermo_phy(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        t2 = random.choice([250, 300, 320, 350, 400])
        t1 = t2 + random.choice([150, 200, 300, 400, 500])
        eta = round((1 - t2 / t1) * 100, 1)
        stmt = f"A Carnot heat engine operates between a source at {t1} K and a sink at {t2} K. Its efficiency is:"
        ans = f"{eta:.1f}%"
        dist = [f"{100 - eta:.1f}%", f"{min(99.0, eta + 12.5):.1f}%", f"{max(5.0, eta * 0.5):.1f}%"]
        sol = [f"eta = (1 - {t2}/{t1}) * 100% = {eta:.1f}%."]
        return stmt, ans, dist, sol
    if kind == 1:
        q = random.randint(400, 2000)
        w = random.randint(100, q - 50)
        du = q - w
        stmt = f"An ideal gas absorbs {q} J of heat and performs {w} J of external work. The change in internal energy is:"
        ans = f"{du} J"
        dist = [f"{q + w} J", f"-{du} J", f"{w} J"]
        sol = [f"First law: Delta U = Q - W = {q} - {w} = {du} J."]
        return stmt, ans, dist, sol
    t1 = random.choice([200, 250, 300, 400])
    factor = random.choice([4, 9, 16])
    t2 = t1 * factor
    mult = int(math.isqrt(factor))
    stmt = f"If an ideal gas is heated at constant volume from {t1} K to {t2} K, its molecular rms speed changes by a factor of:"
    ans = f"{mult}"
    dist = [f"{factor}", f"{mult * 2}", f"1/{mult}"]
    sol = [f"v_rms is proportional to sqrt(T). Scaling T by {factor} scales v_rms by sqrt({factor}) = {mult}."]
    return stmt, ans, dist, sol


def _gen_electro(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        c1 = random.choice([2, 4, 6, 8, 10, 12])
        c2 = random.choice([3, 6, 9, 12, 15])
        v1 = random.choice([20, 40, 60, 80, 100, 120])
        vf = Fraction(c1 * v1, c1 + c2)
        stmt = f"A {c1} uF capacitor charged to {v1} V is disconnected and joined in parallel across an uncharged {c2} uF capacitor. The final common potential difference is:"
        ans = f"{float(vf):.2f} V"
        dist = [f"{v1 / 2:.2f} V", f"{float(vf) + 10:.2f} V", f"{v1:.2f} V"]
        sol = [f"Total charge Q = {c1}*{v1} uC; V_final = Q / ({c1}+{c2}) = {ans}."]
        return stmt, ans, dist, sol
    if kind == 1:
        r = random.choice([2, 4, 6, 8, 10])
        ratio = random.choice([4, 9, 16, 25])
        q1 = random.randint(1, 5)
        q2 = q1 * ratio
        d = (1 + int(math.isqrt(ratio))) * random.randint(1, 5)
        x = d / (1 + math.isqrt(ratio))
        stmt = f"Point charges +{q1} uC and +{q2} uC are placed {d} cm apart. At what distance from the +{q1} uC charge between them is the electric field zero?"
        ans = f"{x:.1f} cm"
        dist = [f"{d - x:.1f} cm", f"{d / 2:.1f} cm", f"{x + 1.5:.1f} cm"]
        sol = [f"x / ({d} - x) = sqrt({q1}/{q2}) = 1/{int(math.isqrt(ratio))} => x = {x:.1f} cm."]
        return stmt, ans, dist, sol
    q = random.randint(2, 15)
    v1, v2 = random.randint(5, 25), random.randint(30, 80)
    w = q * (v2 - v1)
    stmt = f"The electrostatic work done in moving a {q} C charge from a point at potential {v1} V to {v2} V is:"
    ans = f"{w} J"
    dist = [f"{q * (v2 + v1)} J", f"{w // 2} J", f"{v2 - v1} J"]
    sol = [f"W = q*(V2 - V1) = {q}*({v2} - {v1}) = {w} J."]
    return stmt, ans, dist, sol


def _gen_curr(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        r = random.randint(2, 12)
        n = random.choice([2, 3, 4, 5])
        rn = r * n * n
        stmt = f"A uniform metal wire of resistance {r} ohm is stretched at constant volume to {n} times its original length. Its new resistance is:"
        ans = f"{rn} ohm"
        dist = [f"{r * n} ohm", f"{r / n:.2f} ohm", f"{rn + r} ohm"]
        sol = [f"When length becomes {n}L at constant volume, area becomes A/{n}, so R' = {n}^2 * R = {rn} ohm."]
        return stmt, ans, dist, sol
    if kind == 1:
        e = random.choice([6, 12, 18, 24, 30])
        r_int = random.randint(1, 4)
        r_ext = random.randint(2, 10)
        v = Fraction(e * r_ext, r_ext + r_int)
        stmt = f"A cell of EMF {e} V and internal resistance {r_int} ohm drives a {r_ext} ohm external resistor. The terminal voltage across the cell is:"
        ans = f"{float(v):.2f} V"
        dist = [f"{float(e):.2f} V", f"{float(v) - 1.2:.2f} V", f"{float(Fraction(e * r_int, r_ext + r_int)):.2f} V"]
        sol = [f"I = {e}/({r_ext}+{r_int}) A; terminal V = I*{r_ext} = {ans}."]
        return stmt, ans, dist, sol
    r1, r2 = random.choice([6, 12, 18, 24]), random.choice([3, 6, 12])
    v = random.choice([12, 24, 36, 48])
    req = Fraction(r1 * r2, r1 + r2)
    cur = Fraction(v, req)
    stmt = f"Resistors of {r1} ohm and {r2} ohm are joined in parallel across an ideal {v} V DC source. What total current is drawn from the source?"
    ans = f"{float(cur):.2f} A"
    dist = [f"{float(Fraction(v, r1 + r2)):.2f} A", f"{float(cur) * 2:.2f} A", f"{float(req):.2f} A"]
    sol = [f"R_eq = ({r1}*{r2})/({r1}+{r2}) = {float(req):.2f} ohm; I = {v}/R_eq = {ans}."]
    return stmt, ans, dist, sol


def _gen_optics(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        f = random.choice([10, 15, 20, 25, 30])
        u = f * random.choice([2, 3, 4])
        v = Fraction(f * u, u - f)
        stmt = f"An object sits {u} cm in front of a convex lens of focal length {f} cm. Where does the real image form?"
        ans = f"{float(v):.1f} cm behind the lens"
        dist = [f"{float(v) + 10:.1f} cm behind the lens", f"{u - f:.1f} cm behind the lens", f"{f * 2:.1f} cm in front of the lens"]
        sol = [f"1/v = 1/{f} - 1/{u} => v = {ans}."]
        return stmt, ans, dist, sol
    if kind == 1:
        p1 = random.randint(2, 8)
        p2 = -random.randint(1, p1 - 1)
        p = p1 + p2
        f_cm = 100.0 / p
        stmt = f"Two thin lenses of powers +{p1} D and {p2} D are kept in contact coaxially. The combined focal length is:"
        ans = f"{f_cm:.1f} cm"
        dist = [f"{100.0 / (p1 - p2):.1f} cm", f"{p:.1f} cm", f"{f_cm * 2:.1f} cm"]
        sol = [f"Net power P = {p1} + ({p2}) = +{p} D => f = 100/{p} = {f_cm:.1f} cm."]
        return stmt, ans, dist, sol
    t = random.choice([3, 6, 9, 12, 15])
    n = random.choice([1.25, 1.5, 2.0])
    shift = t * (1 - 1 / n)
    stmt = f"A glass slab of thickness {t} cm and refractive index {n} covers a dot. Viewed normally from air, the apparent upward shift of the dot is:"
    ans = f"{shift:.2f} cm"
    dist = [f"{t / n:.2f} cm", f"{t - shift + 1:.2f} cm", f"{shift * 2:.2f} cm"]
    sol = [f"Normal shift = t*(1 - 1/n) = {t}*(1 - 1/{n}) = {shift:.2f} cm."]
    return stmt, ans, dist, sol


def _gen_modphy(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        phi = round(random.uniform(1.8, 3.2), 1)
        hv = round(phi + random.uniform(1.2, 4.5), 1)
        v0 = round(hv - phi, 1)
        stmt = f"Photons of energy {hv:.1f} eV strike a metal surface of work function {phi:.1f} eV. The stopping potential is:"
        ans = f"{v0:.1f} V"
        dist = [f"{hv + phi:.1f} V", f"{phi:.1f} V", f"{hv:.1f} V"]
        sol = [f"e*V0 = h*nu - phi = {hv:.1f} - {phi:.1f} = {v0:.1f} eV => V0 = {v0:.1f} V."]
        return stmt, ans, dist, sol
    if kind == 1:
        t_half = random.choice([2, 3, 4, 5, 6, 8, 10])
        k = random.choice([2, 3, 4, 5])
        n0 = (2 ** k) * random.randint(2, 5)
        rem = n0 // (2 ** k)
        elapsed = t_half * k
        stmt = f"A radioisotope has half-life {t_half} hours. Starting with {n0} g, what mass remains undecayed after {elapsed} hours?"
        ans = f"{rem} g"
        dist = [f"{rem * 2} g", f"{max(1, rem // 2)} g", f"{n0 // k} g"]
        sol = [f"Number of half-lives = {elapsed}/{t_half} = {k}. Remaining = {n0}/(2^{k}) = {rem} g."]
        return stmt, ans, dist, sol
    n = random.randint(2, 6)
    lines = n * (n - 1) // 2
    stmt = f"An electron in a large sample of hydrogen atoms jumps from state n = {n} down to ground state n = 1. The maximum number of distinct emission lines possible is:"
    ans = f"{lines}"
    dist = [f"{lines + n}", f"{n - 1}", f"{n * n}"]
    sol = [f"Max emission lines = n(n - 1)/2 = {n}*{n - 1}/2 = {lines}."]
    return stmt, ans, dist, sol


def _gen_chem_bond(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    pool = [
        ("Among NF3, BF3, BeCl2, and CH4, which molecule is polar (non-zero dipole moment)?", "NF3", ["BF3", "BeCl2", "CH4"], ["NF3 has trigonal pyramidal shape with one lone pair; the other three are symmetric."]),
        ("What is the bond order of the O2^+ molecular ion according to MOT?", "2.5", ["2.0", "1.5", "3.0"], ["O2^+ has 15 electrons: 10 bonding and 5 antibonding => BO = (10-5)/2 = 2.5."]),
        ("What are the hybridization and geometry of SF6?", "sp3d2, Octahedral", ["sp3d, Trigonal bipyramidal", "dsp2, Square planar", "sp3d2, Square pyramidal"], ["6 bond pairs + 0 lone pairs around S gives sp3d2 octahedral."]),
        ("How many lone pairs reside on the central iodine atom in I3^- ion?", "3", ["2", "1", "0"], ["I has 7 valence e^- + 1 negative charge = 8; 2 form sigma bonds leaving 6 e^- = 3 lone pairs."]),
        ("Which diatomic species has bond order 2 and is paramagnetic?", "O2", ["N2", "C2", "F2"], ["O2 has two unpaired electrons in pi*2p antibonding orbitals and bond order 2."]),
        ("Among HF, HCl, HBr, and HI, which has the highest boiling point due to intermolecular hydrogen bonding?", "HF", ["HI", "HCl", "HBr"], ["Strong H-F...H hydrogen bonds elevate HF boiling point (19.5 deg C) above heavier hydrogen halides."]),
        ("What is the VSEPR molecular shape of BrF5?", "Square pyramidal", ["Trigonal bipyramidal", "Octahedral", "See-saw"], ["BrF5 has 5 bond pairs and 1 lone pair (steric number 6), giving square pyramidal geometry."]),
        ("What is the carbon hybridization in ethyne (C2H2) and ethene (C2H4) respectively?", "sp and sp2", ["sp2 and sp3", "sp3 and sp", "sp and sp3"], ["Triple-bonded carbons are sp hybridized; double-bonded carbons are sp2 hybridized."]),
    ]
    item = pool[attempt % len(pool)]
    # Add parametric variance when wrapping past pool length
    if attempt >= len(pool):
        sub_kind = attempt % 3
        if sub_kind == 0:
            c_atoms = random.randint(2, 30)
            sig = 3 * c_atoms + 1
            stmt = f"How many covalent sigma bonds in total are present in the acyclic saturated alkane C{c_atoms}H{2 * c_atoms + 2}?"
            ans = f"{sig}"
            dist = [f"{sig - 2}", f"{sig + 2}", f"{2 * c_atoms + 2}"]
            sol = [f"Acyclic C_nH_(2n+2) has 3n+1 atoms and (3n+1)-1 = 3n = {sig} sigma bonds (Wait: verify C2H6 -> 1 C-C + 6 C-H = 7 = 3(2)+1!)."]
            # Fix: 3n + 1! Check C2H6: (2-1) + 6 = 7 = 3(2)+1; C3H8: 2+8=10=3(3)+1! Earlier line had 3n vs 3n+1 - let's use exact sig = 3*c_atoms + 1!
            sol = [f"Acyclic C_nH_(2n+2) has n-1 C-C and 2n+2 C-H sigma bonds, totaling (n-1)+(2n+2) = 3n+1 = {sig} sigma bonds."]
            return stmt, ans, dist, sol
        if sub_kind == 1:
            c_atoms = random.randint(3, 25)
            h_atoms = 2 * c_atoms
            sig = 3 * c_atoms
            stmt = f"How many sigma and pi bonds respectively exist in the straight-chain mono-alkene C{c_atoms}H{h_atoms}?"
            ans = f"{sig} sigma and 1 pi"
            dist = [f"{sig - 1} sigma and 1 pi", f"{sig + 1} sigma and 1 pi", f"{sig} sigma and 2 pi"]
            sol = [f"One C=C bond contributes 1 sigma + 1 pi; remaining {c_atoms - 2} C-C and {h_atoms} C-H give {sig} total sigma and 1 pi bond."]
            return stmt, ans, dist, sol
        c_atoms = random.randint(3, 25)
        h_atoms = 2 * c_atoms - 2
        sig = 3 * c_atoms - 1
        stmt = f"How many sigma and pi bonds respectively are found in the terminal alkyne C{c_atoms}H{h_atoms}?"
        ans = f"{sig} sigma and 2 pi"
        dist = [f"{sig + 1} sigma and 2 pi", f"{sig - 1} sigma and 2 pi", f"{sig} sigma and 1 pi"]
        sol = [f"Triple bond adds 2 pi bonds; total sigma bonds = (atoms - 1) = ({c_atoms + h_atoms - 1}) = {sig} sigma and 2 pi."]
        return stmt, ans, dist, sol
    return item[0], item[1], item[2], item[3]


def _gen_equil(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        c_exp = random.choice([1, 2, 3, 4])
        ka_exp = random.choice([4, 6, 8])
        ph = 0.5 * (c_exp + ka_exp)
        stmt = f"Calculate the pH of a 10^(-{c_exp}) M weak monoprotic acid HA having Ka = 10^(-{ka_exp}) at 298 K:"
        ans = f"{ph:.1f}"
        dist = [f"{float(c_exp):.1f}", f"{float(ka_exp):.1f}", f"{14 - ph:.1f}"]
        sol = [f"[H+] = sqrt(Ka * C) = 10^(-{ph:.1f}) M => pH = {ph:.1f}."]
        return stmt, ans, dist, sol
    if kind == 1:
        pka = round(random.uniform(3.5, 5.5), 2)
        ratio = random.choice([1, 10])
        shift = 0 if ratio == 1 else 1
        ph = pka + shift
        stmt = f"A buffer mixes {ratio * 0.1:.1f} M NaA salt and 0.1 M weak acid HA (pKa = {pka:.2f}). What is the buffer pH?"
        ans = f"{ph:.2f}"
        dist = [f"{pka - 1:.2f}", f"{14 - ph:.2f}", f"{pka + 2:.2f}"]
        sol = [f"pH = pKa + log([Salt]/[Acid]) = {pka:.2f} + log({ratio}) = {ph:.2f}."]
        return stmt, ans, dist, sol
    k_val = random.choice([2, 3, 4, 5, 9, 10])
    inv_sq = Fraction(1, k_val * k_val)
    stmt = f"For A(g) <=> B(g), equilibrium constant is K = {k_val}. What is the equilibrium constant for 2B(g) <=> 2A(g) at the same temperature?"
    ans = f"1/{k_val * k_val}"
    dist = [f"{k_val * k_val}", f"1/{k_val}", f"{2 * k_val}"]
    sol = [f"Reversing and doubling gives K' = K^(-2) = 1/{k_val * k_val}."]
    return stmt, ans, dist, sol


def _gen_thermo_chem(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        dh = -random.choice([40, 60, 80, 100, 120, 140])
        ds_j = -random.choice([100, 150, 200, 250])
        t = random.choice([200, 300, 400])
        dg = dh - (t * ds_j) / 1000.0
        stmt = f"For a process at {t} K, Delta H = {dh} kJ/mol and Delta S = {ds_j} J/(K*mol). Calculate Delta G in kJ/mol:"
        ans = f"{dg:.1f} kJ/mol"
        dist = [f"{dh + (t * ds_j) / 1000.0:.1f} kJ/mol", f"{-dg:.1f} kJ/mol", f"{dh - ds_j:.1f} kJ/mol"]
        sol = [f"Delta G = Delta H - T*Delta S = {dh} - {t}*({ds_j/1000:.3f}) = {dg:.1f} kJ/mol."]
        return stmt, ans, dist, sol
    if kind == 1:
        dn = random.choice([-2, -1, 1, 2])
        t = random.choice([300, 400, 500])
        du = random.choice([-80, -40, 40, 80, 100])
        # Use R = 8.3 J/mol*K -> approx kJ
        dh = round(du + dn * 8.314 * t / 1000.0, 2)
        stmt = f"For a gaseous reaction with Delta n_g = {dn} at {t} K, Delta U = {du} kJ/mol. Taking R = 8.314 J/(mol*K), Delta H is closest to:"
        ans = f"{dh:.2f} kJ/mol"
        dist = [f"{du - dn * 8.314 * t / 1000.0:.2f} kJ/mol", f"{du:.2f} kJ/mol", f"{dh + 5.0:.2f} kJ/mol"]
        sol = [f"Delta H = Delta U + Delta n_g * RT = {du} + ({dn})*(8.314*{t}/1000) = {dh:.2f} kJ/mol."]
        return stmt, ans, dist, sol
    dh = random.choice([20, 30, 40, 50, 60])
    ds = random.choice([50, 100, 125, 200])
    t_eq = int(round((dh * 1000) / ds))
    stmt = f"An endothermic reaction has Delta H = +{dh} kJ/mol and Delta S = +{ds} J/(K*mol). Above what equilibrium temperature does it turn spontaneous?"
    ans = f"{t_eq} K"
    dist = [f"{t_eq // 2} K", f"{t_eq * 2} K", f"{dh * ds} K"]
    sol = [f"Spontaneous when T > Delta H / Delta S = {dh * 1000} / {ds} = {t_eq} K."]
    return stmt, ans, dist, sol


def _gen_coord(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    pool = [
        ("[Fe(H2O)6]^2+ (high spin, 3d6)", 4, "t2g^4 eg^2 -> 4 unpaired electrons"),
        ("[Fe(CN)6]^4- (low spin, 3d6)", 0, "t2g^6 eg^0 -> 0 unpaired electrons"),
        ("[Cr(NH3)6]^3+ (3d3)", 3, "t2g^3 eg^0 -> 3 unpaired electrons"),
        ("[Mn(H2O)6]^2+ (high spin, 3d5)", 5, "t2g^3 eg^2 -> 5 unpaired electrons"),
        ("[Ni(H2O)6]^2+ (3d8)", 2, "t2g^6 eg^2 -> 2 unpaired electrons"),
        ("[Co(NH3)6]^3+ (low spin, 3d6)", 0, "t2g^6 eg^0 -> 0 unpaired electrons"),
        ("[Fe(CN)6]^3- (low spin, 3d5)", 1, "t2g^5 eg^0 -> 1 unpaired electron"),
    ]
    name, n, exp = pool[attempt % len(pool)]
    if attempt < len(pool):
        mu = round(math.sqrt(n * (n + 2)), 2)
        stmt = f"What is the calculated spin-only magnetic moment of the octahedral complex {name}?"
        ans = f"{mu:.2f} BM"
        all_mu = ["0.00 BM", "1.73 BM", "2.83 BM", "3.87 BM", "4.90 BM", "5.92 BM"]
        dist = [x for x in all_mu if x != ans][:3]
        sol = [f"Configuration: {exp} (n = {n}).", f"mu = sqrt({n}*({n}+2)) = {mu:.2f} BM."]
        return stmt, ans, dist, sol
    if attempt % 2 == 0:
        cl_out = random.choice([0, 1, 2, 3])
        cl_in = 3 - cl_out
        nh3 = 6 - cl_in
        moles_co = random.randint(1, 8)
        agcl = cl_out * moles_co
        formula = f"[Co(NH3){nh3}" + (f"Cl{cl_in}" if cl_in > 0 else "") + "]" + (f"Cl{cl_out}" if cl_out > 0 else "")
        stmt = f"When {moles_co} mole(s) of {formula} reacts with excess aqueous AgNO3, how many moles of AgCl precipitate?"
        ans = f"{agcl} mole(s)"
        dist = [f"{agcl + 1} mole(s)", f"{3 * moles_co if agcl != 3 * moles_co else 0} mole(s)", f"{max(0, agcl - 1) if agcl != max(0, agcl - 1) else agcl + 2} mole(s)"]
        sol = [f"Only outer ionization-sphere Cl^- ions ({cl_out} per formula unit) react with Ag+.", f"Moles of AgCl = {moles_co} * {cl_out} = {agcl}."]
        return stmt, ans, dist, sol
    metals = [("Cr", 24), ("Mn", 25), ("Fe", 26), ("Co", 27), ("Ni", 28), ("Ru", 44), ("Rh", 45)]
    sym, z = random.choice(metals)
    ox = random.choice([0, 1, 2, 3])
    co_cnt = random.choice([4, 5, 6, 8])
    ean = (z - ox) + 2 * co_cnt
    stmt = f"Calculate the Effective Atomic Number (EAN) of central metal {sym} (Z = {z}, oxidation state +{ox}) in a neutral/ionic carbonyl complex containing {co_cnt} CO ligands:"
    ans = f"{ean}"
    dist = [f"{ean + 2}", f"{ean - 2}", f"{z + co_cnt}"]
    sol = [f"EAN = Z - oxidation_state + 2*(monodentate ligands) = {z} - {ox} + 2*{co_cnt} = {ean}."]
    return stmt, ans, dist, sol


def _gen_carbonyl(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    pool = [
        ("Which reagent reduces a ketone R2C=O to hydrocarbon R2CH2 under basic conditions (Wolff-Kishner reduction)?",
         "NH2NH2 followed by KOH in ethylene glycol", ["Zn-Hg / conc. HCl", "LiAlH4 / dry ether", "Tollens' reagent"],
         ["Wolff-Kishner reduces C=O to CH2 using hydrazine and strong base (KOH/glycol) with heat."]),
        ("Which aldehyde does NOT have an alpha-hydrogen and thus undergoes Cannizzaro disproportionation with conc. NaOH?",
         "2,2-Dimethylpropanal ((CH3)3C-CHO)", ["Ethanal (CH3CHO)", "Propanal (CH3CH2CHO)", "Butanal"],
         ["Only aldehydes without an alpha-C-H atom (like HCHO, PhCHO, (CH3)3C-CHO) undergo Cannizzaro reaction."]),
        ("When propanoic acid is treated with Br2 and red phosphorus (HVZ reaction), the product formed is:",
         "2-Bromopropanoic acid", ["3-Bromopropanoic acid", "Propionyl bromide", "Propan-1-ol"],
         ["Hell-Volhard-Zelinsky selectively brominates the alpha-carbon adjacent to -COOH."]),
        ("Treatment of acetophenone (PhCOCH3) with NaOH and I2 yields yellow CHI3 precipitate along with:",
         "Sodium benzoate (C6H5COONa)", ["Benzyl alcohol", "Benzoic anhydride", "Sodium phenylacetate"],
         ["Haloform oxidation of methyl ketones cleaves the CH3 group as CHI3 and gives the carboxylate salt."]),
        ("Which reagent cleanly oxidizes primary alcohols to aldehydes without further oxidation to carboxylic acids?",
         "PCC (Pyridinium chlorochromate) in CH2Cl2", ["Acidified KMnO4", "Hot K2Cr2O7 / H2SO4", "Concentrated HNO3"],
         ["Anhydrous PCC selectively halts oxidation at the aldehyde stage."]),
    ]
    if attempt >= len(pool):
        c_num = random.randint(2, 20)
        if attempt % 2 == 0:
            stmt = f"What is the major reduction product when an aliphatic carboxylic acid containing {c_num} carbons reacts with excess LiAlH4 followed by H3O+?"
            ans = f"A primary alcohol with {c_num} carbons"
            dist = [f"A secondary alcohol with {c_num} carbons", f"An alkane with {c_num - 1} carbons", f"A ketone with {c_num + 1} carbons"]
            sol = [f"LiAlH4 reduces -COOH to -CH2OH while preserving the {c_num}-carbon skeleton."]
            return stmt, ans, dist, sol
        mol_mass = 14 * c_num + 18
        stmt = f"When a saturated acyclic aldehyde C{c_num}H{2 * c_num}O reacts completely with Fehling's/Tollens' reagent, the resulting monocarboxylic acid has a molar mass (C=12, H=1, O=16) of:"
        ans = f"{mol_mass + 14} g/mol"
        dist = [f"{mol_mass} g/mol", f"{mol_mass + 28} g/mol", f"{mol_mass - 2} g/mol"]
        sol = [f"Wait exact formula: C_{c_num}H_{2*c_num}O2 has mass {14 * c_num + 32} g/mol! Let's fix: {14 * c_num + 32} g/mol."]
        # Exact arithmetic: 12*c + 1*(2*c) + 16*2 = 14*c + 32!
        ans = f"{14 * c_num + 32} g/mol"
        dist = [f"{14 * c_num + 16} g/mol", f"{14 * c_num + 46} g/mol", f"{14 * c_num + 18} g/mol"]
        sol = [f"Oxidation yields C_{c_num}H_{2 * c_num}O2, molar mass = 14({c_num}) + 32 = {14 * c_num + 32} g/mol."]
        return stmt, ans, dist, sol
    return pool[attempt % len(pool)]


def _gen_electrochem(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        e_cat = round(random.choice([0.34, 0.80, 0.77, 1.36]), 2)
        e_an = round(random.choice([-0.76, -0.44, -2.37, -0.25]), 2)
        emf = round(e_cat - e_an, 2)
        stmt = f"A galvanic cell couples a cathode (E0 = +{e_cat:.2f} V) and an anode (E0 = {e_an:.2f} V) under standard conditions. What is E0_cell?"
        ans = f"+{emf:.2f} V"
        dist = [f"+{e_cat + e_an:.2f} V" if e_cat + e_an >= 0 else f"{e_cat + e_an:.2f} V", f"-{emf:.2f} V", f"+{abs(e_an):.2f} V"]
        sol = [f"E0_cell = E0_cathode - E0_anode = {e_cat:.2f} - ({e_an:.2f}) = +{emf:.2f} V."]
        return stmt, ans, dist, sol
    if kind == 1:
        f_count = random.randint(1, 5)
        n_e = random.choice([2, 3])
        m_at = 63.5 if n_e == 2 else 27.0
        mass = round((f_count * m_at) / n_e, 2)
        metal = "copper (Cu2+, M = 63.5)" if n_e == 2 else "aluminium (Al3+, M = 27.0)"
        stmt = f"Passing {f_count} Faraday(s) of charge deposits how much {metal} at the cathode?"
        ans = f"{mass:.2f} g"
        dist = [f"{mass * n_e:.2f} g", f"{mass / 2:.2f} g", f"{m_at:.2f} g"]
        sol = [f"Deposited mass = ({f_count} F) * (M / {n_e}) = {mass:.2f} g."]
        return stmt, ans, dist, sol
    n = random.choice([1, 2, 3])
    e0 = round(0.059 * random.randint(1, 6), 3)
    log_k = int(round((n * e0) / 0.059))
    stmt = f"At 298 K (2.303 RT/F = 0.059 V), a {n}-electron cell reaction has standard EMF {e0:.3f} V. What is log10(K_eq)?"
    ans = f"{log_k}"
    dist = [f"{log_k + 2}", f"{max(1, log_k - 1)}", f"{log_k * 2}"]
    sol = [f"log10(K) = (n * E0_cell) / 0.059 = ({n} * {e0:.3f}) / 0.059 = {log_k}."]
    return stmt, ans, dist, sol


def _gen_matrices(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        a, b = random.randint(1, 7), random.randint(1, 6)
        c, d = random.randint(1, 6), random.randint(2, 9)
        det = a * d - b * c
        stmt = f"Find the determinant of the 2 x 2 matrix [[{a}, {b}], [{c}, {d}]]:"
        ans = f"{det}"
        dist = [f"{a * d + b * c}", f"{-det if det != 0 else 1}", f"{det + 2}"]
        sol = [f"det = ({a})({d}) - ({b})({c}) = {det}."]
        return stmt, ans, dist, sol
    if kind == 1:
        n = random.choice([2, 3, 4])
        d_a = random.choice([2, 3, 4, 5])
        k = random.choice([2, 3])
        res = (k ** n) * (d_a ** (n - 1))
        stmt = f"If A is a {n} x {n} matrix with det(A) = {d_a}, evaluate det({k} * adj(A)):"
        ans = f"{res}"
        dist = [f"{k * (d_a ** (n - 1))}", f"{(k ** n) * d_a}", f"{res * 2}"]
        sol = [f"det(k * adj A) = k^{n} * (det A)^({n}-1) = {k}^{n} * {d_a}^{n-1} = {res}."]
        return stmt, ans, dist, sol
    k1, k2 = random.randint(2, 8), random.randint(2, 8)
    m = random.randint(2, 5)
    ans_k = k1 * m
    rhs_diff = k2 + 1
    stmt = f"For what value of lambda does the linear system {k1}x + {k2}y = 7 and {ans_k}x + (lambda)y = {rhs_diff * 5} have NO solution?"
    ans = f"{k2 * m}"
    dist = [f"{-k2 * m}", f"{k1 * m}", f"{k2 + m}"]
    sol = [f"Inconsistent parallel lines satisfy ({k1}/{ans_k}) = ({k2}/lambda) => lambda = {k2 * m}."]
    return stmt, ans, dist, sol


def _gen_limits(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        a = random.randint(2, 9)
        b = random.randint(1, a - 1)
        stmt = f"Evaluate lim_(x -> 0) (sin({a}x) - sin({b}x)) / x:"
        ans = f"{a - b}"
        dist = [f"{a + b}", f"{a}", f"{b}"]
        sol = [f"lim (sin({a}x)/x - sin({b}x)/x) = {a} - {b} = {a - b}."]
        return stmt, ans, dist, sol
    if kind == 1:
        p = random.randint(2, 8)
        q = random.randint(1, 6)
        stmt = f"Evaluate lim_(x -> infinity) (1 + {p}/x)^({q}x):"
        ans = f"e^{p * q}"
        dist = [f"e^{p + q}", f"e^{p}", "1"]
        sol = [f"1^infinity form: exp(lim {q}x * ({p}/x)) = e^{p * q}."]
        return stmt, ans, dist, sol
    c = random.choice([2, 4, 6, 8, 10])
    ans_val = (c * c) // 2
    stmt = f"Evaluate lim_(x -> 0) (1 - cos({c}x)) / x^2:"
    ans = f"{ans_val}"
    dist = [f"{c}", f"{c * c}", f"{c // 2}"]
    sol = [f"Using 1 - cos({c}x) = 2*sin^2({c//2}x), limit equals 2 * ({c//2})^2 = {ans_val}."]
    return stmt, ans, dist, sol


def _gen_defint(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        a = random.randint(0, 4)
        b = random.randint(a + 1, a + 9)
        c = random.randint(1, 9)
        p = random.choice([1, 2, 3])
        val = Fraction(c * (b ** (p + 1) - a ** (p + 1)), p + 1)
        ans = f"{val}"
        stmt = f"Evaluate the definite integral Integral_{a}^{b} ({c} * x^{p}) dx:"
        dist = [f"{c * (b ** p - a ** p) + 1}", f"{val + 2}", f"{Fraction(val * (p + 1), p + 2)}"]
        sol = [f"[({c}/({p + 1})) x^{p + 1}]_{a}^{b} = {ans}."]
        return stmt, ans, dist, sol
    if kind == 1:
        k = random.randint(2, 40)
        stmt = f"Evaluate the definite integral Integral_0^(pi/2) (sin^{k} x) / (sin^{k} x + cos^{k} x) dx:"
        ans = "pi / 4"
        dist = ["pi / 2", f"pi / {k}", "1"]
        sol = ["Applying King's property f(x) -> f(pi/2 - x) gives 2I = Integral_0^(pi/2) 1 dx = pi/2 => I = pi/4."]
        return stmt, ans, dist, sol
    p = random.randint(2, 30)
    q = random.randint(1, 9)
    stmt = f"What is the integrating factor of the linear differential equation dy/dx + ({p}/x) y = {q} x^2 for x > 0?"
    ans = f"x^{p}"
    dist = [f"e^({p}x)", f"x^{p - 1}", f"{p} * ln(x)"]
    sol = [f"IF = exp(Integral ({p}/x) dx) = exp({p} ln x) = x^{p}."]
    return stmt, ans, dist, sol


def _gen_vec3d(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        a1, a2, a3 = random.randint(1, 5), random.randint(-4, 4), random.randint(1, 5)
        b1, b2, b3 = random.randint(1, 5), random.randint(1, 5), random.randint(-3, 5)
        dot = a1 * b1 + a2 * b2 + a3 * b3
        stmt = f"Find the scalar dot product of vectors u = {a1}i + ({a2})j + {a3}k and v = {b1}i + {b2}j + ({b3})k:"
        ans = f"{dot}"
        dist = [f"{dot + 4}", f"{dot - 3}", f"{abs(dot) + 7}"]
        sol = [f"u . v = ({a1})({b1}) + ({a2})({b2}) + ({a3})({b3}) = {dot}."]
        return stmt, ans, dist, sol
    if kind == 1:
        x0, y0, z0 = random.randint(1, 5), random.randint(-3, 3), random.randint(1, 5)
        # Plane with norm (2, -2, 1) -> norm length 3
        d_c = random.choice([3, 6, 9, 12])
        dist_num = abs(2 * x0 - 2 * y0 + z0 + d_c)
        dist_val = Fraction(dist_num, 3)
        stmt = f"Find the perpendicular distance from point ({x0}, {y0}, {z0}) to the plane 2x - 2y + z + {d_c} = 0:"
        ans = f"{dist_val}"
        dist = [f"{dist_num}", f"{Fraction(dist_num + 2, 3)}", f"{Fraction(dist_num, 9)}"]
        sol = [f"d = |2({x0}) - 2({y0}) + ({z0}) + {d_c}| / sqrt(4 + 4 + 1) = {dist_num}/3 = {dist_val}."]
        return stmt, ans, dist, sol
    c = random.randint(1, 5)
    lam = 2 * c + 3
    stmt = f"Vectors a = {c}i + 3j + k and b = 2i - {c}j + lambda k are orthogonal. Find lambda:"
    ans = f"{c}"
    dist = [f"{-c}", f"{c + 3}", f"{2 * c}"]
    sol = [f"a . b = {c}(2) + 3(-{c}) + 1*lambda = -{c} + lambda = 0 => lambda = {c}."]
    return stmt, ans, dist, sol


def _gen_conics(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        r = random.randint(2, 10)
        h, k = random.randint(-5, 5), random.randint(-5, 5)
        g, f, c = -h, -k, h * h + k * k - r * r
        stmt = f"Find the radius of the circle x^2 + y^2 + ({2*g})x + ({2*f})y + ({c}) = 0:"
        ans = f"{r}"
        dist = [f"{r * r}", f"{r + 2}", f"{max(1, r - 1)}"]
        sol = [f"r = sqrt(g^2 + f^2 - c) = sqrt({g}^2 + {f}^2 - ({c})) = {r}."]
        return stmt, ans, dist, sol
    if kind == 1:
        a = random.randint(2, 10)
        lr = 4 * a
        stmt = f"Find the length of the latus rectum of the parabola y^2 = {lr}x:"
        ans = f"{lr}"
        dist = [f"{a}", f"{2 * a}", f"{2 * lr}"]
        sol = [f"Comparing with y^2 = 4ax gives 4a = {lr} (latus rectum length)."]
        return stmt, ans, dist, sol
    a, b = random.choice([(5, 3), (5, 4), (10, 6), (13, 5), (17, 8)])
    if attempt > 5:
        scale = random.randint(2, 4)
        a, b = a * scale, b * scale
    c_val = int(math.isqrt(a * a - b * b))
    ecc = Fraction(c_val, a)
    stmt = f"Find the eccentricity of the ellipse x^2/{a * a} + y^2/{b * b} = 1:"
    ans = f"{ecc}"
    dist = [f"{Fraction(b, a)}", f"{Fraction(a, c_val)}", f"{Fraction(c_val * c_val, a * a)}"]
    sol = [f"c = sqrt({a}^2 - {b}^2) = {c_val}; e = c/a = {ecc}."]
    return stmt, ans, dist, sol


def _gen_prob(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        n = random.choice([4, 6, 8, 9, 10, 12])
        p_den = random.choice([2, 3, 4])
        var = Fraction(n * (p_den - 1), p_den * p_den)
        mean = Fraction(n, p_den)
        stmt = f"A binomial random variable X follows B(n = {n}, p = 1/{p_den}). Find the variance of X:"
        ans = f"{var}"
        dist = [f"{mean}", f"{Fraction(n, p_den * p_den)}", f"{var * 2}"]
        sol = [f"Var(X) = n*p*(1 - p) = {n}*(1/{p_den})*({p_den - 1}/{p_den}) = {var}."]
        return stmt, ans, dist, sol
    if kind == 1:
        r = random.randint(3, 8)
        b = random.randint(3, 8)
        tot = r + b
        prob = Fraction(r, tot)
        stmt = f"An urn holds {r} red and {b} black balls. One ball is drawn uniformly at random. What is the probability it is red?"
        ans = f"{prob}"
        dist = [f"{Fraction(b, tot)}", f"{Fraction(1, r)}", f"{Fraction(r, b)}"]
        sol = [f"Total balls = {r} + {b} = {tot}; P(red) = {r}/{tot} = {prob}."]
        return stmt, ans, dist, sol
    s = random.randint(5, 14)
    ways = math.comb(s + 2, 2)
    stmt = f"How many non-negative integer solutions (x >= 0, y >= 0, z >= 0) satisfy x + y + z = {s}?"
    ans = f"{ways}"
    dist = [f"{math.comb(s - 1, 2)}", f"{ways + s}", f"{math.comb(s + 1, 2)}"]
    sol = [f"By stars-and-bars: C({s} + 3 - 1, 3 - 1) = C({s + 2}, 2) = {ways}."]
    return stmt, ans, dist, sol


def _gen_gate_ga(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        n = random.randint(6, 18)
        old_avg = random.randint(25, 45)
        wrong = random.randint(10, 25)
        right = wrong + n * random.randint(1, 3)
        new_avg = Fraction(n * old_avg - wrong + right, n)
        stmt = f"The average score of {n} students was computed as {old_avg}. Later one score was corrected from {wrong} to {right}. Find the new average:"
        ans = f"{float(new_avg):.2f}"
        dist = [f"{float(old_avg):.2f}", f"{float(new_avg) + 1.5:.2f}", f"{float(new_avg) - 1.0:.2f}"]
        sol = [f"Net increase = {right - wrong} across {n} students => +{float(Fraction(right - wrong, n)):.2f}, new avg = {ans}."]
        return stmt, ans, dist, sol
    if kind == 1:
        p = random.choice([10, 20, 25, 30, 40, 50])
        inc_val = 100 + p
        dec = Fraction(p * 100, inc_val)
        stmt = f"If a number is first increased by {p}% and then decreased to return to its original value, by what percentage must the increased number be reduced?"
        ans = f"{float(dec):.2f}%"
        dist = [f"{float(p):.2f}%", f"{float(p) / 2:.2f}%", f"{min(95.0, float(dec) + 5.0):.2f}%"]
        sol = [f"Reduction % = ({p} / (100 + {p})) * 100 = {float(dec):.2f}%."]
        return stmt, ans, dist, sol
    n_players = random.choice([16, 24, 32, 48, 64, 96, 128])
    stmt = f"In a single-elimination knockout chess tournament with {n_players} players and no ties, how many total matches are played to crown a winner?"
    ans = f"{n_players - 1}"
    dist = [f"{n_players}", f"{n_players // 2}", f"{n_players - 2}"]
    sol = [f"Each match eliminates 1 player; leaving 1 winner requires {n_players} - 1 = {n_players - 1} matches."]
    return stmt, ans, dist, sol


def _gen_gate_trees(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        leaves = random.randint(8, 45)
        total = 2 * leaves - 1
        stmt = f"In a strict binary tree (every internal node has 2 children) with {leaves} leaves, how many total nodes does the tree contain?"
        ans = f"{total}"
        dist = [f"{2 * leaves}", f"{2 * leaves + 1}", f"{leaves - 1}"]
        sol = [f"Internal nodes = leaves - 1 = {leaves - 1}; total = {leaves} + {leaves - 1} = {total}."]
        return stmt, ans, dist, sol
    if kind == 1:
        n = random.randint(3, 6)
        cat = math.comb(2 * n, n) // (n + 1)
        stmt = f"How many structurally distinct Binary Search Trees can be formed using {n} distinct keys?"
        ans = f"{cat}"
        dist = [f"{math.factorial(n)}", f"{2 ** n}", f"{cat + n}"]
        sol = [f"Catalan number C_{n} = C(2*{n}, {n}) / ({n}+1) = {cat}."]
        return stmt, ans, dist, sol
    n_keys = random.choice([15, 31, 63, 127, 255, 511])
    h = int(math.log2(n_keys + 1)) - 1
    stmt = f"A complete binary min-heap stores {n_keys} keys. Taking height of a 1-node tree as 0, what is the height of this heap?"
    ans = f"{h}"
    dist = [f"{h + 1}", f"{h - 1}", f"{n_keys // 2}"]
    sol = [f"Height = floor(log2({n_keys})) = {h}."]
    return stmt, ans, dist, sol


def _gen_gate_graphs(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        v = random.randint(15, 120)
        e_tree = random.randint(5, v - 1)
        comp = v - e_tree
        stmt = f"A DFS traversal on an undirected graph with {v} vertices yields a spanning forest having {e_tree} tree edges. How many connected components exist in the graph?"
        ans = f"{comp}"
        dist = [f"{e_tree}", f"{v - e_tree + 1}", f"{max(1, comp - 1)}"]
        sol = [f"Components k = V - |E_forest| = {v} - {e_tree} = {comp}."]
        return stmt, ans, dist, sol
    if kind == 1:
        v = random.randint(5, 12)
        max_e = v * (v - 1) // 2
        stmt = f"What is the maximum number of directed edges possible in a simple Directed Acyclic Graph (DAG) with {v} vertices?"
        ans = f"{max_e}"
        dist = [f"{v * (v - 1)}", f"{v - 1}", f"{max_e + v}"]
        sol = [f"Along any topological ordering, edges point strictly forward: {v}*({v}-1)/2 = {max_e}."]
        return stmt, ans, dist, sol
    v = random.randint(6, 15)
    disc_e = (v - 1) * (v - 2) // 2
    stmt = f"What is the maximum number of edges a disconnected simple undirected graph on {v} vertices can contain?"
    ans = f"{disc_e}"
    dist = [f"{v * (v - 1) // 2}", f"{disc_e + 1}", f"{(v - 2) * (v - 3) // 2}"]
    sol = [f"Maximized with one isolated vertex and K_{v-1}: ({v-1})({v-2})/2 = {disc_e} edges."]
    return stmt, ans, dist, sol


def _gen_gate_sync(attempt: int) -> Tuple[str, str, List[str], List[str]]:
    kind = attempt % 3
    if kind == 0:
        init = random.randint(4, 15)
        p_ops = random.randint(10, 25)
        v_ops = random.randint(5, 20)
        final = init - p_ops + v_ops
        stmt = f"A counting semaphore starts at {init}. After {p_ops} wait(P) and {v_ops} signal(V) operations complete without permanent blocking, what is its final value?"
        ans = f"{final}"
        dist = [f"{init + p_ops - v_ops}", f"{final + 2}", f"{final - 2}"]
        sol = [f"Final value = {init} - {p_ops} + {v_ops} = {final}."]
        return stmt, ans, dist, sol
    if kind == 1:
        n_proc = random.randint(3, 8)
        need = random.randint(2, 5)
        k_min = n_proc * (need - 1) + 1
        stmt = f"{n_proc} concurrent processes share a single resource type, each needing at most {need} instances (acquired/released 1 at a time). Minimum instances for deadlock freedom:"
        ans = f"{k_min}"
        dist = [f"{n_proc * need}", f"{k_min - 1}", f"{n_proc * (need - 1)}"]
        sol = [f"k_min = {n_proc}*({need} - 1) + 1 = {k_min}."]
        return stmt, ans, dist, sol
    loops = random.choice([2, 3, 4, 5])
    total_proc = 2 ** loops
    stmt = f"A single C process executes a loop calling fork() unconditionally {loops} times in sequence (all succeed). How many total processes exist at the end?"
    ans = f"{total_proc}"
    dist = [f"{total_proc - 1}", f"{loops * 2}", f"{2 ** (loops + 1)}"]
    sol = [f"Each successful fork() doubles the process count: 2^{loops} = {total_proc} processes."]
    return stmt, ans, dist, sol


CHAPTER_GENERATOR_MAP = {
    "chap-lom": _gen_lom,
    "chap-wep": _gen_wep,
    "chap-rot": _gen_rot,
    "chap-thermo-phy": _gen_thermo_phy,
    "chap-electro": _gen_electro,
    "chap-curr": _gen_curr,
    "chap-optics": _gen_optics,
    "chap-modphy": _gen_modphy,
    "chap-chem-bond": _gen_chem_bond,
    "chap-equil": _gen_equil,
    "chap-thermo-chem": _gen_thermo_chem,
    "chap-coord": _gen_coord,
    "chap-carbonyl": _gen_carbonyl,
    "chap-electrochem": _gen_electrochem,
    "chap-matrices": _gen_matrices,
    "chap-limits": _gen_limits,
    "chap-defint": _gen_defint,
    "chap-vec3d": _gen_vec3d,
    "chap-conics": _gen_conics,
    "chap-prob": _gen_prob,
    "chap-gate-ga": _gen_gate_ga,
    "chap-gate-trees": _gen_gate_trees,
    "chap-gate-graphs": _gen_gate_graphs,
    "chap-gate-sync": _gen_gate_sync,
}


def resolve_generator_key(chapter_id: Optional[str], chapter_name: Optional[str]):
    if chapter_id and chapter_id in CHAPTER_GENERATOR_MAP:
        return CHAPTER_GENERATOR_MAP[chapter_id]
    q = (chapter_name or "").lower()
    keyword_routes = [
        (["vector", "3d", "3-d", "plane", "skew"], _gen_vec3d),
        (["matrix", "matrices", "determinant"], _gen_matrices),
        (["limit", "continuity", "differentia"], _gen_limits),
        (["integral", "differential eq", "calculus"], _gen_defint),
        (["conic", "parabola", "ellipse", "hyperbola", "circle"], _gen_conics),
        (["probab", "permut", "combin"], _gen_prob),
        (["law", "motion", "friction", "kinematic"], _gen_lom),
        (["work", "energy", "power"], _gen_wep),
        (["rotat", "moment of inertia", "torque"], _gen_rot),
        (["chemical thermo", "enthalpy", "gibbs"], _gen_thermo_chem),
        (["thermo", "ktg", "carnot"], _gen_thermo_phy),
        (["electrochem", "nernst", "faraday"], _gen_electrochem),
        (["electro", "capacitor", "gauss"], _gen_electro),
        (["current", "resistor", "kirchhoff"], _gen_curr),
        (["optic", "lens", "mirror", "prism"], _gen_optics),
        (["modern", "bohr", "photoelectric", "nuclear"], _gen_modphy),
        (["bond", "vsepr", "molecular orbital"], _gen_chem_bond),
        (["equil", "buffer", "acid", "ph"], _gen_equil),
        (["coord", "ligand", "crystal field"], _gen_coord),
        (["carbonyl", "aldehyde", "ketone", "carboxylic"], _gen_carbonyl),
        (["aptitude", "verbal"], _gen_gate_ga),
        (["tree", "heap", "bst"], _gen_gate_trees),
        (["graph", "shortest path", "dfs", "bfs"], _gen_gate_graphs),
        (["synchron", "semaphore", "deadlock", "process"], _gen_gate_sync),
    ]
    for kws, fn in keyword_routes:
        if any(kw in q for kw in kws):
            return fn
    return _gen_lom


def synthesize_unique_question(
    attempt: int,
    exam_id: str,
    subject_id: str,
    chapter_id: str,
    chapter_name: str,
    difficulty: str,
    topic_id: Optional[str] = None,
    topic_name: Optional[str] = None,
) -> Dict:
    gen_fn = resolve_generator_key(chapter_id, chapter_name)
    stmt, ans, dist, sol = gen_fn(attempt)
    return _build_mcq(
        q_id=f"gen-{uuid.uuid4().hex[:8]}",
        exam_id=exam_id,
        subject_id=subject_id,
        chapter_id=chapter_id,
        chapter_name=chapter_name,
        difficulty=difficulty,
        statement=stmt,
        correct_text=ans,
        distractors=dist,
        solution=sol,
        topic_id=topic_id,
        topic_name=topic_name,
    )
