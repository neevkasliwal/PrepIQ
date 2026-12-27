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

/**
 * Normalize double-escaped LaTeX delimiters and commands produced by LLM JSON strings.
 * Examples:
 *   "\\( f_{max} = \\mu_s N \\)" -> "\( f_{max} = \mu_s N \)"
 *   "\\frac{a}{b}"              -> "\frac{a}{b}"
 */
function normalizeLatexInput(raw: string): string {
  let s = raw;
  // Unescape double-escaped delimiters \\( \\) \\[ \\]
  s = s
    .replace(/\\\\\(/g, "\\(")
    .replace(/\\\\\)/g, "\\)")
    .replace(/\\\\\[/g, "\\[")
    .replace(/\\\\\]/g, "\\]");
  // Unescape double-escaped LaTeX commands (e.g. \\frac -> \frac, \\mu -> \mu)
  // while leaving real LaTeX linebreaks `\\ ` / `\\\n` untouched
  s = s.replace(/\\\\([a-zA-Z]+)/g, "\\$1");
  return s;
}

/**
 * Wrap standalone bare LaTeX fragments (e.g. `\frac{1}{2}`, `\mu_s N`) inside $...$
 * only when they appear outside existing math delimiters.
 */
function wrapBareLatex(segment: string): string {
  if (!KNOWN_LATEX_CMD.test(segment)) return segment;
  // Match a LaTeX command together with adjacent braced args, subscripts, superscripts
  const barePattern =
    /\\(?:frac|dfrac|tfrac|sqrt|sin|cos|tan|cot|sec|csc|log|ln|exp|lim|sum|prod|int|iint|oint|infty|partial|nabla|cdot|times|div|pm|mp|approx|equiv|neq|leq|geq|ll|gg|propto|rightarrow|leftarrow|Rightarrow|Leftarrow|leftrightarrow|to|in|notin|subset|cup|cap|forall|exists|alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Phi|Psi|Omega|vec|hat|bar|tilde|overline|underline|text|mathrm|mathbf|mathit|left|right|degree|circ|angle|perp|parallel|triangle)(?:\s*\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\})*(?:\s*[_^](?:\{[^{}]*\}|[a-zA-Z0-9]))*/g;
  return segment.replace(barePattern, (match) => `$${match}$`);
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

    // 4. Safe markdown formatting on plain text ONLY (KaTeX HTML is protected in placeholders)
    text = text
      .replace(/\n\n/g, "<br/><br/>")
      .replace(/\n/g, "<br/>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>");

    // 5. Restore rendered KaTeX markup
    text = text.replace(/@@KATEX_PLACEHOLDER_(\d+)@@/g, (_, idx) => placeholders[Number(idx)] ?? "");

    return text;
  }, [content]);

  return (
    <span
      className={`${inline ? "inline" : "inline-block"} math-content ${className}`}
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
};
