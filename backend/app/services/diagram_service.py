"""Mermaid diagram intent routing, precision override, and syntax guard instructions."""

from __future__ import annotations

import difflib
import re
from typing import Any, Literal

_GREETING_OR_ACK_RE = re.compile(
    r"^\s*(hi+|hey+|hello+|ok+|okay|thanks?|thank you|got it|nice|cool|bye|haan?|han+|theek hai|samajh gaya|samajh gayi)\s*[!.?]*\s*$",
    re.IGNORECASE,
)

_DIAGRAM_REQUEST_RE = re.compile(
    r"\b("
    r"diagra?m|daigram|digram|diagrma|diaram|dagram|"
    r"flow\s*chart|flow\s*hcart|flochart|flowchrt|flowchart|"
    r"mind\s*map|mindmap|"
    r"sequen?ce\s*diag\w*|sequnce\s*diag\w*|"
    r"state\s*diag\w*|"
    r"architectur\w*|architecutr\w*|"
    r"chart|hcart|visual|visualize|draw|sketch|graph|chitra|naksha|dikhao|dikha\s*do"
    r")\b",
    re.IGNORECASE,
)
_DETAIL_REQUEST_RE = re.compile(
    r"\b(pura|poora|detail(?:ed|s)?|complete|full|architecture|architecutr\w*|everything|sara|saara|in\s*depth|end\s*to\s*end|step\s*by\s*step)\b",
    re.IGNORECASE,
)
_NEG_SEQ_RE = re.compile(
    r"(sequen?ce|sequnce)\s+(?:diag\w*\s+)?(?:nahi|nhi|mat|not|no)\b|\b(?:not|no|without)\s+(?:a\s+)?(?:sequen?ce|sequnce)",
    re.IGNORECASE,
)
_NEG_FLOW_RE = re.compile(
    r"(flow\s*chart|flow\s*hcart|flochart)\s+(?:nahi|nhi|mat|not|no)\b|\b(?:not|no|without)\s+(?:a\s+)?(?:flow\s*chart|flow\s*hcart|flochart)",
    re.IGNORECASE,
)
_WANT_FLOW_RE = re.compile(
    r"\b(flow\s*chart|flow\s*hcart|flochart|flowchart|architecture|architecutr\w*|system|pipeline|components?|layers?|working|how\s+.*works?)\b",
    re.IGNORECASE,
)
_WANT_SEQ_RE = re.compile(
    r"\b(sequen?ce|sequnce|handshake|timeline|request[\s-]response|back[\s-]and[\s-]forth|message\s+exchange)\b",
    re.IGNORECASE,
)
_WANT_STATE_RE = re.compile(r"\b(state\s*diag\w*|lifecycle|life\s*cycle|phases?|transitions?)\b", re.IGNORECASE)
_WANT_MINDMAP_RE = re.compile(r"\b(mind\s*map|mindmap|overview|branches?)\b", re.IGNORECASE)
_CONFUSION_RE = re.compile(
    r"(samajh\s*nahi|samajh\s*nhi|confused|still\s*unclear|hard\s*to\s*understand|didn'?t\s*get|not\s*clear|aur\s*simple|simpler|difference\s*between)",
    re.IGNORECASE,
)
_FUZZY_DIAGRAM_WORDS = (
    "diagram",
    "flowchart",
    "mindmap",
    "sequence",
    "architecture",
    "visualize",
)
_TOKEN_RE = re.compile(r"[a-zA-Z]{5,}")


def _matches_diagram_intent(text: str) -> bool:
    if _DIAGRAM_REQUEST_RE.search(text):
        return True
    for word in _TOKEN_RE.findall(text.lower()):
        if difflib.get_close_matches(word, _FUZZY_DIAGRAM_WORDS, n=1, cutoff=0.72):
            return True
    return False


def _diagram_type_guidance(user_message: str) -> str:
    text = (user_message or "").strip()
    ban_seq = bool(_NEG_SEQ_RE.search(text))
    ban_flow = bool(_NEG_FLOW_RE.search(text))

    if _WANT_MINDMAP_RE.search(text):
        return "PREFERRED_TYPE: Use `mindmap`."
    if _WANT_STATE_RE.search(text):
        return "PREFERRED_TYPE: Use `stateDiagram-v2`."
    if not ban_flow and _WANT_FLOW_RE.search(text):
        extra = " Do NOT use `sequenceDiagram`." if ban_seq else ""
        return (
            "PREFERRED_TYPE: Use `flowchart TD` or `flowchart LR` with clear `subgraph` layers "
            f"(e.g., Client / Server / Protocol / Transport layers) instead of `sequenceDiagram`.{extra}"
        )
    if not ban_seq and _WANT_SEQ_RE.search(text):
        return (
            "PREFERRED_TYPE: Use `sequenceDiagram` with `Note over` or `alt/else` blocks "
            "to show exact protocol steps and edge cases."
        )
    if ban_seq:
        return (
            "PREFERRED_TYPE: Do NOT use `sequenceDiagram`. Use `flowchart TD` or `flowchart LR` "
            "with clear `subgraph` layers."
        )
    return (
        "PREFERRED_TYPE: Default to `flowchart TD` or `flowchart LR` with `subgraph` layers for "
        "systems/architecture/how-it-works topics. Use `sequenceDiagram` ONLY for strict "
        "back-and-forth packet/message handshakes."
    )


def diagram_mode(
    user_message: str,
    pace_info: dict[str, Any] | None,
    recent_messages: list[dict[str, Any]],
) -> Literal["required", "helpful", "none"]:
    """Decide whether the tutor should emit a Mermaid diagram for this turn."""
    text = (user_message or "").strip()
    if not text or _GREETING_OR_ACK_RE.match(text):
        return "none"

    if _matches_diagram_intent(text):
        return "required"

    # Avoid spamming diagrams on back-to-back assistant turns unless explicitly requested.
    assistant_turns = [m for m in recent_messages if m.get("role") == "assistant"]
    if assistant_turns and "```mermaid" in (assistant_turns[-1].get("content") or "").lower():
        return "none"

    if (pace_info and pace_info.get("pace") == "slow") or _CONFUSION_RE.search(text):
        return "helpful"

    return "none"


def build_diagram_instruction(
    mode: Literal["required", "helpful", "none"],
    user_message: str = "",
) -> str:
    detailed = bool(_DETAIL_REQUEST_RE.search(user_message or ""))
    size_rule = (
        "Build a thorough, multi-layer diagram (8–18 nodes/steps) covering every major component, "
        "sub-step, protocol/mechanism, and fallback path (for example, for WebRTC include Client A/B, "
        "Signaling Server, SDP Offer/Answer, STUN, TURN, ICE Candidates, and direct P2P SRTP media)."
        if detailed
        else "Include enough meaningful nodes/steps (6–12) to be genuinely informative, not a 3-box toy."
    )
    type_guidance = _diagram_type_guidance(user_message)
    syntax_rules = (
        f"{type_guidance} "
        f"{size_rule} "
        "PRECISION_OVERRIDE: Even when ADAPTIVE_PACE is SLOW, keep the diagram technically accurate "
        "with real component and protocol names—put the simple analogy/explanation in the short prose "
        "below the diagram, NOT by stripping real details out of the diagram. "
        "Use ONLY: flowchart LR, flowchart TD, sequenceDiagram, stateDiagram-v2, or mindmap. "
        "Never put HTML tags inside labels. "
        "For flowchart: wrap node labels containing spaces, parentheses, or punctuation in double quotes like id[\"Label (info)\"]. "
        "Group phases using real `subgraph L1[\"Phase Title\"] ... end` blocks (NOT bare label nodes). "
        "For labeled flowchart edges put the arrow ONLY on the LEFT of the label: `A -->|\"label\"| B`, `A ==>|\"label\"| B`, `A -.->|\"label\"| B`, or `A <-->|\"label\"| B` (NEVER repeat the arrow after the label like `A ===|\"label\"=== B` or `A <==|\"label\"==> B`). "
        "For sequenceDiagram: do NOT use double quotes in participant aliases or messages (write `participant A as Device A` and `A->>B: Text`), "
        "and use ONLY valid arrows (`->`, `-->`, `->>`, `-->>` — NEVER `--->` or `--->>`). "
        "Wrap the diagram in a single ```mermaid ... ``` fenced code block."
    )
    if mode == "required":
        return f"DIAGRAM_RULE: The student asked for a visual. You MUST include ONE valid Mermaid diagram. {syntax_rules}"
    if mode == "helpful":
        return (
            "DIAGRAM_RULE: The student may benefit from a visual aid. If a diagram genuinely makes "
            f"the explanation clearer, include ONE valid Mermaid diagram. {syntax_rules}"
        )
    return (
        "DIAGRAM_RULE: You DO support rendering Mermaid diagrams in this UI. "
        "Skip diagrams for greetings, thanks, or simple follow-ups, but if the student asks for a diagram/visual "
        f"(even with a typo like 'idagram' or 'daigram') OR a visual truly helps explain the topic, include ONE valid Mermaid diagram. {syntax_rules}"
    )
