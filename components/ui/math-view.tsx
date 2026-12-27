"use client";

import React, { useMemo } from "react";
import katex from "katex";

interface MathViewProps {
  content: string;
  className?: string;
  inline?: boolean;
}

const KNOWN_LATEX_CMD =
  /\\(?:frac|dfrac|tfrac|sqrt|sin|cos|tan|cot|sec|csc|log|ln|exp|lim|sum|prod|int|iint|oint|infty|partial|nabla|cdot|times|div|pm|mp|approx|equiv|neq|leq|geq|ll|gg|propto|rightarrow|leftarrow|Rightarrow|Leftarrow|leftrightarrow|to|in|notin|subset|cup|cap|forall|exists|alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Phi|Psi|Omega|vec|hat|bar|tilde|overline|underline|text|mathrm|mathbf|mathit|left|right|degree|circ|angle|perp|parallel|triangle)\b/;

const GREEK_WORDS: Record<string, string> = {
  alpha: "\\alpha",
  beta: "\\beta",
  gamma: "\\gamma",
  delta: "\\delta",
  Delta: "\\Delta",
  epsilon: "\\varepsilon",
  varepsilon: "\\varepsilon",
  theta: "\\theta",
  Theta: "\\Theta",
  lambda: "\\lambda",
  Lambda: "\\Lambda",
  mu: "\\mu",
  nu: "\\nu",
  pi: "\\pi",
  Pi: "\\Pi",
  rho: "\\rho",
  sigma: "\\sigma",
  Sigma: "\\Sigma",
  tau: "\\tau",
  phi: "\\phi",
  Phi: "\\Phi",
  omega: "\\omega",
  Omega: "\\Omega",
  infinity: "\\infty",
};

const CHEM_FORMULAS: Record<string, string> = {
  H2O: "\\text{H}_2\\text{O}",
  CO2: "\\text{CO}_2",
  CO3: "\\text{CO}_3",
  O2: "\\text{O}_2",
  O3: "\\text{O}_3",
  N2: "\\text{N}_2",
  H2: "\\text{H}_2",
  Cl2: "\\text{Cl}_2",
  Br2: "\\text{Br}_2",
  I2: "\\text{I}_2",
  CH4: "\\text{CH}_4",
  NH3: "\\text{NH}_3",
  NO2: "\\text{NO}_2",
  SO2: "\\text{SO}_2",
  SO3: "\\text{SO}_3",
  SO4: "\\text{SO}_4",
  HCO3: "\\text{HCO}_3",
  H2SO4: "\\text{H}_2\\text{SO}_4",
  HNO3: "\\text{HNO}_3",
  H2CO3: "\\text{H}_2\\text{CO}_3",
  CH3COO: "\\text{CH}_3\\text{COO}",
  CH3COOH: "\\text{CH}_3\\text{COOH}",
  C6H6: "\\text{C}_6\\text{H}_6",
  C2H5OH: "\\text{C}_2\\text{H}_5\\text{OH}",
  K2Cr2O7: "\\text{K}_2\\text{Cr}_2\\text{O}_7",
  KMnO4: "\\text{KMnO}_4",
  FeF6: "\\text{FeF}_6",
  CoF6: "\\text{CoF}_6",
  NiCl4: "\\text{NiCl}_4",
};

/**
 * Normalize double-escaped LaTeX delimiters and commands produced by LLM JSON strings.
 */
function normalizeLatexInput(raw: string): string {
  let s = raw;
  s = s
    .replace(/\\\\\(/g, "\\(")
    .replace(/\\\\\)/g, "\\)")
    .replace(/\\\\\[/g, "\\[")
    .replace(/\\\\\]/g, "\\]");
  s = s.replace(/\\\\([a-zA-Z]+)/g, "\\$1");
  return s;
}

/**
 * Wrap standalone bare LaTeX fragments (e.g. `\frac{1}{2}`, `\mu_s N`) inside $...$
 * only when they appear outside existing math delimiters.
 */
function wrapBareLatex(segment: string): string {
  if (!KNOWN_LATEX_CMD.test(segment)) return segment;
  const barePattern =
    /\\(?:frac|dfrac|tfrac|sqrt|sin|cos|tan|cot|sec|csc|log|ln|exp|lim|sum|prod|int|iint|oint|infty|partial|nabla|cdot|times|div|pm|mp|approx|equiv|neq|leq|geq|ll|gg|propto|rightarrow|leftarrow|Rightarrow|Leftarrow|leftrightarrow|to|in|notin|subset|cup|cap|forall|exists|alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Phi|Psi|Omega|vec|hat|bar|tilde|overline|underline|text|mathrm|mathbf|mathit|left|right|degree|circ|angle|perp|parallel|triangle)(?:\s*\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\})*(?:\s*[_^](?:\{[^{}]*\}|[a-zA-Z0-9]))*/g;
  return segment.replace(barePattern, (match) => `$${match}$`);
}

function asciiSubExprToLatex(expr: string): string {
  return expr
    .replace(/\binfinity\b/g, "\\infty")
    .replace(/\binf\b/g, "\\infty")
    .replace(/\s*->\s*/g, " \\to ")
    .replace(/\s*<=\s*/g, " \\le ")
    .replace(/\s*>=\s*/g, " \\ge ")
    .replace(/\s*!=\s*/g, " \\neq ")
    .replace(/\b(alpha|beta|gamma|delta|Delta|epsilon|varepsilon|theta|Theta|lambda|Lambda|mu|nu|pi|Pi|rho|sigma|Sigma|tau|phi|Phi|omega|Omega)\b/g, (w) => GREEK_WORDS[w] || w);
}

function formatMatrixToLatex(raw: string): string {
  // Matches [[1, 2], [3, 4]] or [[1,1,1],[0,1,2],[0,2,5]]
  const inner = raw.slice(1, -1);
  const rows = inner.match(/\[[^\[\]]+\]/g);
  if (!rows || rows.length < 2) return raw;
  const latexRows = rows.map((row) =>
    row
      .slice(1, -1)
      .split(",")
      .map((cell) => asciiSubExprToLatex(cell.trim()))
      .join(" & ")
  );
  return `\\begin{bmatrix} ${latexRows.join(" \\\\ ")} \\end{bmatrix}`;
}

function formatCoordComplexToLatex(raw: string): string {
  // e.g. [Ni(CN)4]^2- -> [\text{Ni(CN)}_4]^{2-}
  const chargeMatch = raw.match(/^(\[[^\]]+\])(?:\^(\(?[0-9]*[+\-]\)?|\{[^}]+\}))?$/);
  if (!chargeMatch) return raw;
  const body = chargeMatch[1]
    .replace(/([A-Za-z\)])(\d+)/g, "$1_{$2}")
    .replace(/([A-Z][a-z]?)/g, (m) => `\\text{${m}}`);
  if (chargeMatch[2]) {
    const ch = chargeMatch[2].replace(/^[\(\{]|[\)\}]$/g, "");
    return `${body}^{${ch}}`;
  }
  return body;
}

function formatChemFormulaWithCharge(formula: string, charge?: string): string {
  const base = CHEM_FORMULAS[formula] || formula.replace(/([A-Za-z])(\d+)/g, "$1_{$2}");
  if (charge) {
    const ch = charge.replace(/^[\(\{]|[\)\}]$/g, "");
    return `${base}^{${ch}}`;
  }
  return base;
}

function renderKatexSafe(formula: string, displayMode: boolean, rawFallback: string): string {
  try {
    return katex.renderToString(formula.trim(), {
      displayMode,
      throwOnError: false,
      strict: false,
    });
  } catch {
    return rawFallback;
  }
}

/**
 * Convert plain ASCII math / physics / chemistry notation (used in the seeded
 * 480-question bank) into rendered KaTeX placeholders. Leaves normal prose,
 * fill-in-the-blank underscores (___), and existing KaTeX placeholders intact.
 */
function renderPlainAsciiMath(
  segment: string,
  stash: (html: string) => string
): string {
  let text = segment;

  // 1. Matrices: [[a, b], [c, d]]
  text = text.replace(/\[\s*\[[^\[\]]+\](?:\s*,\s*\[[^\[\]]+\])+\s*\]/g, (match) => {
    const latex = formatMatrixToLatex(match);
    return latex === match ? match : stash(renderKatexSafe(latex, false, match));
  });

  // 2. Calculus / summation operators with limits: lim_{...}, Integral_{...}^{...}, Sum_{...}^{...}
  text = text.replace(
    /\b(lim|Integral|Sum)_\{([^}]+)\}(?:\^\{([^}]+)\})?/g,
    (match, op, sub, sup) => {
      const latexOp = op === "Integral" ? "\\int" : op === "Sum" ? "\\sum" : "\\lim";
      const subL = asciiSubExprToLatex(sub);
      const supL = sup ? `^{${asciiSubExprToLatex(sup)}}` : "";
      return stash(renderKatexSafe(`${latexOp}_{${subL}}${supL}`, false, match));
    }
  );

  // 3. Coordination complexes: [Co(en)2Cl2]^+, [Ni(CN)4]^2-, [Fe(H2O)6]^3+, [Ni(CO)4], [Fe(CN)6]
  text = text.replace(
    /\[[A-Z][A-Za-z0-9()]*\](?:\^(?:\(?[0-9]*[+\-]\)?|\{[^}]+\}))?/g,
    (match) => {
      // Only treat as coordination complex if it has a charge, parens, or element-digit pattern
      if (!match.includes("^") && !match.includes("(") && !/[A-Za-z]\d/.test(match)) return match;
      return stash(renderKatexSafe(formatCoordComplexToLatex(match), false, match));
    }
  );

  // 4. Square roots: sqrt(...)
  text = text.replace(/\bsqrt\(([^()]+)\)/g, (match, inner) => {
    const innerL = asciiSubExprToLatex(inner.trim()).replace(/\s*\*\s*/g, " \\cdot ");
    return stash(renderKatexSafe(`\\sqrt{${innerL}}`, false, match));
  });

  // 5. Common chemical formulas with optional ionic charge (e.g. O2^+, SO4^2-, CO3^2-, H2O, CO2)
  const chemKeys = Object.keys(CHEM_FORMULAS)
    .sort((a, b) => b.length - a.length)
    .join("|");
  const chemRegex = new RegExp(
    `\\b(${chemKeys})(?:\\^(\\(?[0-9]*[+\\-]\\)?|\\{[^}]+\\}))?(?![A-Za-z0-9_])`,
    "g"
  );
  text = text.replace(chemRegex, (match, formula, charge) =>
    stash(renderKatexSafe(formatChemFormulaWithCharge(formula, charge), false, match))
  );

  // 6. Tokens with explicit superscripts and/or subscripts (both x_i^2 and E^0_cell orders):
  //    e.g. m/s^2, mu_s, E^0_cell, Delta_o, A^(-1), 10^(-11), 2^{h+1}, Fe^3+, Cl^-, d^5, C_4, x^2, (AB)^(-1)
  //    Guards: never touch fill-in-the-blanks (___) or KATEX placeholders.
  text = text.replace(
    /(?<!\w)(\([^()]{1,12}\)|[A-Za-z][A-Za-z0-9]*|[0-9]+)(?:(_(?:\{[^{}]+\}|[A-Za-z0-9]+)|\^(?:\{[^}]+\}|\([^()]+\)|[0-9]+[+\-]|[+\-]|[A-Za-z0-9]+)))(?:(_(?:\{[^{}]+\}|[A-Za-z0-9]+)|\^(?:\{[^}]+\}|\([^()]+\)|[0-9]+[+\-]|[+\-]|[A-Za-z0-9]+)))?(?![A-Za-z0-9_])/g,
    (match, base: string, mod1: string, mod2?: string) => {
      if (base.startsWith("KATEX") || base.includes("PLACEHOLDER") || match.includes("@@")) return match;
      // Avoid matching long snake_case code identifiers (e.g., max_count, arr_size) unless short math subscript
      const isCodeSub = (m: string) => m.startsWith("_") && !m.startsWith("_{") && m.length > 5;
      if (isCodeSub(mod1) && !mod2) return match;
      const toLatexVal = (m: string) =>
        asciiSubExprToLatex(m.slice(1).replace(/^[\(\{]|[\)\}]$/g, ""));
      const baseL = asciiSubExprToLatex(base);
      let modsL: string;
      if (mod2 && mod1[0] === "_" && mod2[0] === "_") {
        // Combine double subscripts like C_v_mix -> C_{v,mix} (prevents KaTeX Double subscript error)
        modsL = `_{${toLatexVal(mod1)},\\text{${toLatexVal(mod2)}}}`;
      } else if (mod2 && mod1[0] === "^" && mod2[0] === "^") {
        modsL = `^{${toLatexVal(mod1)}${toLatexVal(mod2)}}`;
      } else {
        modsL = `${mod1[0]}{${toLatexVal(mod1)}}` + (mod2 ? `${mod2[0]}{${toLatexVal(mod2)}}` : "");
      }
      return stash(renderKatexSafe(`${baseL}${modsL}`, false, match));
    }
  );

  // 7. Standalone Greek words and infinity
  text = text.replace(
    /\b(alpha|beta|gamma|delta|Delta|epsilon|varepsilon|theta|Theta|lambda|Lambda|mu|nu|pi|Pi|rho|sigma|Sigma|tau|phi|Phi|omega|Omega|infinity)\b/g,
    (match, w: string) => {
      const latex = GREEK_WORDS[w];
      return latex ? stash(renderKatexSafe(latex, false, match)) : match;
    }
  );

  // 8. Whitespace-bounded mathematical operators (->, <-, =>, <=, >=, !=, +/-)
  text = text.replace(/\s(->|<-|=>|<=|>=|!=|\+\/-|\+-)\s/g, (match, op: string) => {
    const map: Record<string, string> = {
      "->": "\\to",
      "<-": "\\leftarrow",
      "=>": "\\Rightarrow",
      "<=": "\\le",
      ">=": "\\ge",
      "!=": "\\neq",
      "+/-": "\\pm",
      "+-": "\\pm",
    };
    const latex = map[op];
    return latex ? ` ${stash(renderKatexSafe(latex, false, op))} ` : match;
  });

  return text;
}

export const MathView: React.FC<MathViewProps> = ({ content, className = "", inline = false }) => {
  const renderedHtml = useMemo(() => {
    if (!content) return "";

    const placeholders: string[] = [];
    const stash = (html: string): string => {
      const idx = placeholders.length;
      placeholders.push(html);
      return `@@KATEX_PLACEHOLDER_${idx}@@`;
    };

    let text = normalizeLatexInput(content);

    // 1. Display math: $$...$$ and \[...\]
    text = text.replace(/\$\$([\s\S]*?)\$\$/g, (match, formula) =>
      stash(renderKatexSafe(formula, true, match))
    );
    text = text.replace(/\\\[([\s\S]*?)\\\]/g, (match, formula) =>
      stash(renderKatexSafe(formula, true, match))
    );

    // 2. Inline math: \(...\) and $...$
    text = text.replace(/\\\(([\s\S]*?)\\\)/g, (match, formula) =>
      stash(renderKatexSafe(formula, false, match))
    );
    text = text.replace(/\$([^\$\n]+?)\$/g, (match, formula) =>
      stash(renderKatexSafe(formula, false, match))
    );

    // 3. Catch any bare LaTeX commands remaining outside delimiters
    text = wrapBareLatex(text);
    text = text.replace(/\$([^\$\n]+?)\$/g, (match, formula) =>
      stash(renderKatexSafe(formula, false, match))
    );

    // 4. Render plain ASCII math/physics/chemistry notation (only outside existing KaTeX placeholders)
    const parts = text.split(/(@@KATEX_PLACEHOLDER_\d+@@)/g);
    text = parts
      .map((part) => {
      // Avoid touching placeholders
      const orig = part;
      if (/^@@KATEX_PLACEHOLDER_\d+@@$/.test(orig)) return orig;
      return renderPlainAsciiMath(orig, stash);
      })
      .join("");

    // 5. Safe markdown formatting on plain text ONLY (KaTeX HTML is protected in placeholders)
    //    Use whitespace guards so multiplication `*` like `2 * 10 * 1` isn't italicized.
    text = text
      .replace(/\n\n/g, "<br/><br/>")
      .replace(/\n/g, "<br/>")
      .replace(/\*\*([^\s*](?:[^*]*[^\s*])?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|\s)\*([^\s*](?:[^*]*[^\s*])?)\*(?=\s|[.,;:!?]|$)/g, "$1<em>$2</em>");

    // 6. Restore rendered KaTeX markup
    text = text.replace(/@@KATEX_PLACEHOLDER_(\d+)@@/g, (_, idx) => placeholders[Number(idx)] ?? "");

    return text;
  }, [content]);

  return (
    <span
      className={`${inline ? "inline" : "inline"} math-content ${className}`}
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
};
