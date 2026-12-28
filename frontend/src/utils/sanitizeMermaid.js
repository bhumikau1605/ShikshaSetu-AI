/**
 * Lightweight deterministic sanitizer for common LLM syntax slips in Mermaid diagrams.
 */
export function sanitizeMermaid(raw) {
  let text = (raw || '').trim();
  if (/^sequenceDiagram\b/i.test(text)) {
    text = text
      .split('\n')
      .map((line) => {
        // Fix invalid 3+ hyphen arrows in sequence diagrams (e.g. A--->B -> A-->B)
        let fixed = line.replace(/-{3,}>>/g, '-->>').replace(/-{3,}>/g, '-->');
        // Strip literal quotes in `participant X as "Label"` / `actor X as "Label"`
        fixed = fixed.replace(
          /^(\s*(?:participant|actor)\s+\S+\s+as\s+)"([^"]+)"\s*$/i,
          '$1$2',
        );
        // Strip literal quotes wrapping message text after `:`
        fixed = fixed.replace(
          /^(\s*\S+\s*(?:--?>>?|--?x|--?\))\s*\S+\s*:\s*)"([^"]+)"\s*$/,
          '$1$2',
        );
        return fixed;
      })
      .join('\n');
  } else if (/^(?:flowchart|graph)\b/i.test(text)) {
    // Fix malformed repeated trailing arrows after |label|, e.g.:
    //   A <==|"text"==> B   -> A <==>|"text"| B
    //   A ===|"text"=== B   -> A ===|"text"| B
    //   A -->|"text"--> B   -> A -->|"text"| B
    //   A -.->|"text"-.-> B -> A -.->|"text"| B
    text = text.replace(
      /(<==|==>|===|<--|-->|---|<-\.->|-\.->|<-->|o--o|x--x)\s*\|([^|\n]+?)\|\s*(?:<==>|==>|===|<-->|-->|---|-\.->|<-\.->|o--o|x--x)/g,
      (_, leftArrow, label) => {
        const normalizedArrow =
          leftArrow === '<==' ? '<==>' : leftArrow === '<--' ? '<-->' : leftArrow;
        return `${normalizedArrow}|${label.trim()}|`;
      },
    );
    // Also handle the variant where the trailing arrow sits INSIDE the closing pipe:
    text = text.replace(
      /(<==|==>|===|<--|-->|---|-\.->|<-->)\s*\|("[^"\n]*"|[^|\n]+?)\s*(?:==>|===|-->|---|-\.->|<-->|==>)\s+/g,
      (_, leftArrow, label) => {
        const normalizedArrow =
          leftArrow === '<==' ? '<==>' : leftArrow === '<--' ? '<-->' : leftArrow;
        return `${normalizedArrow}|${label.trim()}| `;
      },
    );
  }
  return text;
}
