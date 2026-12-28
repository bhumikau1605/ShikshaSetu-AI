"""Per-topic adaptive student pace engine using Bayesian Knowledge Tracing (BKT)."""

from __future__ import annotations

import json
import logging
import re
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.db import db_session
from app.services.llm import generate_json

logger = logging.getLogger(__name__)

# Standard literature defaults for fresh deployments (no training logs yet).
BKT_PRIOR = 0.30     # P(L0): initial mastery for an unseen topic
BKT_LEARN = 0.15     # P(T): probability of learning from one interaction
BKT_GUESS = 0.20     # P(G): probability of answering right by lucky guess
BKT_SLIP = 0.10      # P(S): probability of answering wrong by silly slip

SLOW_THRESHOLD = 0.40
FAST_THRESHOLD = 0.75


class PaceAssessmentSchema(BaseModel):
    topic_id: str = Field(
        default="general",
        description="Short lowercase snake_case topic id. Reuse an existing topic id when it matches.",
    )
    signal: Literal["correct", "partial", "wrong", "confused", "neutral"] = Field(
        default="neutral",
        description="Student's demonstrated understanding in this message. Use 'neutral' for greetings/meta messages.",
    )
    misconception: str | None = Field(
        default=None,
        description="Short description of a specific mistake/confusion if clearly shown, else null.",
    )


def normalize_topic_id(raw: str | None) -> str:
    text = (raw or "").strip().lower()
    text = re.sub(r"[^a-z0-9]+", "_", text).strip("_")
    return text[:48] or "general"


def pace_for_score(score: float) -> Literal["slow", "medium", "fast"]:
    if score < SLOW_THRESHOLD:
        return "slow"
    if score > FAST_THRESHOLD:
        return "fast"
    return "medium"


def _clamp(val: float) -> float:
    return max(0.01, min(0.99, val))


def bkt_update(prior: float, signal: str) -> float:
    """Update mastery probability using standard 4-parameter BKT."""
    p_l = _clamp(prior)
    if signal == "neutral":
        return round(p_l, 4)

    # Posterior given observation
    p_obs_correct = p_l * (1.0 - BKT_SLIP) + (1.0 - p_l) * BKT_GUESS
    p_l_given_correct = (p_l * (1.0 - BKT_SLIP)) / p_obs_correct if p_obs_correct > 0 else p_l

    p_obs_wrong = p_l * BKT_SLIP + (1.0 - p_l) * (1.0 - BKT_GUESS)
    p_l_given_wrong = (p_l * BKT_SLIP) / p_obs_wrong if p_obs_wrong > 0 else p_l

    if signal == "correct":
        p_l_obs = p_l_given_correct
    elif signal == "partial":
        p_l_obs = 0.5 * (p_l_given_correct + p_l_given_wrong)
    else:  # wrong or confused
        p_l_obs = p_l_given_wrong

    # Learning transition
    updated = p_l_obs + (1.0 - p_l_obs) * BKT_LEARN
    return round(_clamp(updated), 4)


def _parse_misconceptions(raw: str | None) -> list[dict[str, Any]]:
    if not raw:
        return []
    try:
        data = json.loads(raw)
        return data if isinstance(data, list) else []
    except json.JSONDecodeError:
        return []


def _record_misconception(existing: list[dict[str, Any]], new_item: str | None) -> list[dict[str, Any]]:
    if not new_item or not new_item.strip():
        return existing
    clean = new_item.strip()[:120]
    lower = clean.lower()
    for entry in existing:
        if str(entry.get("text", "")).lower() == lower:
            entry["count"] = int(entry.get("count", 1)) + 1
            return existing
    existing.append({"text": clean, "count": 1})
    return existing[-8:]


def get_topic_pace(learner_id: str, topic_id: str) -> dict[str, Any]:
    norm_topic = normalize_topic_id(topic_id)
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT topic_id, score, attempts, misconceptions_json, last_seen
            FROM mastery
            WHERE learner_id = ? AND topic_id = ?
            """,
            (learner_id, norm_topic),
        ).fetchone()
    if not row:
        return {
            "topic_id": norm_topic,
            "score": BKT_PRIOR,
            "pace": pace_for_score(BKT_PRIOR),
            "attempts": 0,
            "misconceptions": [],
        }
    score = float(row["score"])
    return {
        "topic_id": row["topic_id"],
        "score": round(score, 4),
        "pace": pace_for_score(score),
        "attempts": int(row["attempts"]),
        "misconceptions": _parse_misconceptions(row["misconceptions_json"]),
    }


def get_latest_session_pace(learner_id: str, session_id: str) -> dict[str, Any] | None:
    """Return mastery/pace for the most recently discussed topic in this session."""
    with db_session() as conn:
        ev = conn.execute(
            """
            SELECT topic_id
            FROM events
            WHERE learner_id = ? AND session_id = ? AND event_type = 'pace_turn' AND topic_id != ''
            ORDER BY id DESC
            LIMIT 1
            """,
            (learner_id, session_id),
        ).fetchone()
    if not ev:
        return None
    return get_topic_pace(learner_id, ev["topic_id"])


def get_learner_progress(learner_id: str = "default") -> list[dict[str, Any]]:
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT topic_id, score, attempts, hints_avg, misconceptions_json, last_seen
            FROM mastery
            WHERE learner_id = ?
            ORDER BY score ASC, attempts DESC
            """,
            (learner_id,),
        ).fetchall()
    return [
        {
            "topic_id": r["topic_id"],
            "score": round(float(r["score"]), 4),
            "pace": pace_for_score(float(r["score"])),
            "attempts": int(r["attempts"]),
            "misconceptions": _parse_misconceptions(r["misconceptions_json"]),
            "last_seen": r["last_seen"],
        }
        for r in rows
    ]


_NO_QUESTION_PATTERNS = re.compile(
    r"^\s*(hi+|hey+|hello+|ok+|okay|thanks?|thank you|got it|nice|cool|bye|haan?|han+|theek hai|samajh gaya|samajh gayi)\s*[!.?]*\s*$",
    re.IGNORECASE,
)
_NO_QUESTION_KEYWORDS = ("summarize", "summary", "translate", "meaning of", "list ")


def should_allow_question(user_message: str, recent_messages: list[dict[str, Any]]) -> bool:
    """Lightweight code guard preventing spammy back-to-back or greeting check questions."""
    text = (user_message or "").strip()
    lower = text.lower()

    if not text or _NO_QUESTION_PATTERNS.match(text):
        return False
    if any(k in lower for k in _NO_QUESTION_KEYWORDS):
        return False

    # Never ask back-to-back check questions on consecutive tutor turns.
    assistant_turns = [m for m in recent_messages if m.get("role") == "assistant"]
    if assistant_turns:
        last_reply = (assistant_turns[-1].get("content") or "").strip()
        if "?" in last_reply[-180:]:
            return False

    return True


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
    if not text or _NO_QUESTION_PATTERNS.match(text):
        return "none"

    if _DIAGRAM_REQUEST_RE.search(text):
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
    if mode == "none":
        return "DIAGRAM_RULE: Do NOT include any ```mermaid code block in this reply."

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
    return (
        "DIAGRAM_RULE: The student may benefit from a visual aid. If a diagram genuinely makes "
        f"the explanation clearer, include ONE valid Mermaid diagram. {syntax_rules}"
    )


def build_pace_instruction(
    pace_info: dict[str, Any] | None,
    *,
    allow_question: bool = True,
) -> str:
    question_rule = (
        "You MAY ask one short, natural check question ONLY if you just finished explaining a meaningful concept or spotted a misconception; otherwise end cleanly without a question."
        if allow_question
        else "Do NOT ask a quiz or check question in this reply. Just answer clearly and finish cleanly."
    )

    if not pace_info:
        return (
            "ADAPTIVE_PACE: Unknown topic (warm start). Give a clear, friendly explanation. "
            f"{question_rule}"
        )
    pace = pace_info["pace"]
    topic = pace_info["topic_id"]
    pct = round(pace_info["score"] * 100)
    miscs = [m.get("text", "") for m in (pace_info.get("misconceptions") or []) if m.get("text")]
    misc_line = f" Known misconceptions: {'; '.join(miscs[:3])}." if miscs else ""

    if pace == "slow":
        return (
            f"ADAPTIVE_PACE (topic={topic}, mastery={pct}%, pace=SLOW): "
            "Use very simple words, short sentences, and an everyday analogy (e.g. roti, cricket, water). "
            "Walk through a worked example first, avoid jargon, and use gentle hints. "
            f"{question_rule}{misc_line}"
        )
    if pace == "fast":
        return (
            f"ADAPTIVE_PACE (topic={topic}, mastery={pct}%, pace=FAST): "
            "Keep explanations crisp and direct—skip basic hand-holding. "
            "Focus on nuance or edge cases. "
            f"{question_rule}{misc_line}"
        )
    return (
        f"ADAPTIVE_PACE (topic={topic}, mastery={pct}%, pace=MEDIUM): "
        "Give a concise explanation with one small example. "
        f"{question_rule}{misc_line}"
    )


def apply_bkt_event(
    *,
    learner_id: str,
    session_id: str,
    topic_id: str,
    signal: str,
    misconception: str | None = None,
) -> dict[str, Any]:
    """Deterministic DB write applying one BKT signal and appending an event log row."""
    norm_topic = normalize_topic_id(topic_id)
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT score, attempts, misconceptions_json
            FROM mastery
            WHERE learner_id = ? AND topic_id = ?
            """,
            (learner_id, norm_topic),
        ).fetchone()

        prior = float(row["score"]) if row else BKT_PRIOR
        attempts = int(row["attempts"]) if row else 0
        miscs = _parse_misconceptions(row["misconceptions_json"]) if row else []

        if signal == "neutral":
            # Do not alter mastery or overwrite the active topic badge on greetings/meta turns.
            return {
                "topic_id": norm_topic,
                "score": round(prior, 4),
                "pace": pace_for_score(prior),
                "attempts": attempts,
                "signal": signal,
            }

        new_score = bkt_update(prior, signal)
        new_attempts = attempts + 1
        updated_miscs = _record_misconception(miscs, misconception)
        is_correct = 1 if signal == "correct" else (0 if signal in ("wrong", "confused") else None)

        conn.execute(
            """
            INSERT INTO mastery (learner_id, topic_id, score, attempts, misconceptions_json, last_seen)
            VALUES (?, ?, ?, ?, ?, datetime('now'))
            ON CONFLICT(learner_id, topic_id) DO UPDATE SET
                score = excluded.score,
                attempts = excluded.attempts,
                misconceptions_json = excluded.misconceptions_json,
                last_seen = excluded.last_seen
            """,
            (
                learner_id,
                norm_topic,
                new_score,
                new_attempts,
                json.dumps(updated_miscs, ensure_ascii=False),
            ),
        )
        conn.execute(
            """
            INSERT INTO events (learner_id, session_id, topic_id, event_type, is_correct, misconception_id, meta_json)
            VALUES (?, ?, ?, 'pace_turn', ?, ?, ?)
            """,
            (
                learner_id,
                session_id,
                norm_topic,
                is_correct,
                (misconception or None),
                json.dumps({"signal": signal, "prior": prior, "posterior": new_score}),
            ),
        )

    return {
        "topic_id": norm_topic,
        "score": new_score,
        "pace": pace_for_score(new_score),
        "attempts": new_attempts,
        "signal": signal,
    }


def assess_and_update_pace(
    *,
    learner_id: str,
    session_id: str,
    user_message: str,
    assistant_reply: str,
    pdf_id: str | None = None,
) -> dict[str, Any] | None:
    """Background grader: classify topic + understanding signal, then apply BKT in code."""
    with db_session() as conn:
        existing_topics = [
            r["topic_id"]
            for r in conn.execute(
                "SELECT topic_id FROM mastery WHERE learner_id = ? ORDER BY last_seen DESC LIMIT 20",
                (learner_id,),
            ).fetchall()
        ]
        pdf_steps: list[str] = []
        if pdf_id:
            pdf_steps = [
                r["title"]
                for r in conn.execute(
                    "SELECT title FROM lesson_steps WHERE pdf_id = ? ORDER BY step_order ASC LIMIT 12",
                    (pdf_id,),
                ).fetchall()
            ]

    hints_block = ""
    if existing_topics:
        hints_block += f"EXISTING_TOPIC_IDS (reuse if matching): {', '.join(existing_topics)}\n"
    if pdf_steps:
        hints_block += f"PDF_TOPICS: {', '.join(pdf_steps)}\n"

    prompt = (
        "Classify this student's latest message for an adaptive tutor.\n"
        f"{hints_block}\n"
        "Signals:\n"
        "- 'correct': student correctly explained/answered a concept or question\n"
        "- 'partial': student is partly right or needed help/hint\n"
        "- 'wrong': student gave an incorrect answer or clear misconception\n"
        "- 'confused': student explicitly says they didn't understand / asks for simpler explanation\n"
        "- 'neutral': greeting ('hi', 'ok', 'thanks'), asking to start a topic, or meta request\n\n"
        f"STUDENT_MESSAGE: {user_message}\n"
        f"TUTOR_REPLY: {assistant_reply[:600]}"
    )

    try:
        assessment = generate_json(
            prompt,
            PaceAssessmentSchema,
            system_instruction="You label student understanding accurately and concisely.",
            use_helper=True,
            temperature=0.0,
        )
    except Exception as exc:
        logger.warning("Pace assessment skipped for session %s: %s", session_id, exc)
        return None

    return apply_bkt_event(
        learner_id=learner_id,
        session_id=session_id,
        topic_id=assessment.topic_id,
        signal=assessment.signal,
        misconception=assessment.misconception,
    )
