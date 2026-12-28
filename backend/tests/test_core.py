"""Lightweight unit tests for core backend routing, guards, and sanitization."""

from __future__ import annotations

import unittest

from app.routes.pdfs import _safe_header_filename
from app.schemas.pdf import ExplainRequest
from app.schemas.session import MessageCreate
from app.services.diagram_service import build_diagram_instruction, diagram_mode
from app.services.llm import _model_candidates
from app.services.pace_service import should_allow_question


class CoreBackendTests(unittest.TestCase):
    def test_diagram_typo_triggers_even_after_previous_diagram(self) -> None:
        prev = [{"role": "assistant", "content": "```mermaid\nflowchart TD\nA-->B\n```"}]
        for query in [
            "web rtc ka pura detail daigram do jisme sara cheez ho",
            "bhai webrtc ka idagram bnana",
            "digram dikhao",
            "flow hcart do",
            "sequnce diagrma nhi flow hcart intuitive diagram do",
            "webrtc architecture do",
        ]:
            self.assertEqual(diagram_mode(query, {"pace": "slow"}, prev), "required", query)

    def test_diagram_spam_guard_blocks_back_to_back_unrequested(self) -> None:
        prev = [{"role": "assistant", "content": "```mermaid\nflowchart TD\nA-->B\n```"}]
        self.assertEqual(diagram_mode("ok tell me more about TCP", {"pace": "slow"}, prev), "none")
        # Even in 'none' mode, never forbid Mermaid if the LLM understands a visual request.
        none_inst = build_diagram_instruction("none", "ok tell me more about TCP")
        self.assertNotIn("Do NOT include any ```mermaid", none_inst)
        self.assertIn("You DO support rendering Mermaid diagrams", none_inst)

    def test_diagram_instruction_precision_and_negative_phrasing(self) -> None:
        inst = build_diagram_instruction("required", "web rtc ka pura detail daigram do")
        self.assertIn("8–18 nodes", inst)
        self.assertIn("PRECISION_OVERRIDE", inst)
        self.assertIn("subgraph", inst)

        neg_inst = build_diagram_instruction(
            "required", "bhai sequnce diagrma nhi flow hcart do"
        )
        self.assertIn("Do NOT use `sequenceDiagram`", neg_inst)
        self.assertIn("flowchart", neg_inst)

    def test_question_guard_skips_greetings_and_back_to_back(self) -> None:
        self.assertFalse(should_allow_question("thanks", []))
        prev_q = [{"role": "assistant", "content": "Does this make sense to you?"}]
        self.assertFalse(should_allow_question("explain ARP", prev_q))
        self.assertTrue(should_allow_question("explain ARP", []))

    def test_model_tier_routing_and_fallbacks(self) -> None:
        fast = _model_candidates(use_helper=False, model_tier="fast")
        smart = _model_candidates(use_helper=False, model_tier="smart")
        self.assertEqual(fast[0], "gemini-3.5-flash-lite")
        self.assertEqual(smart[0], "gemini-3.5-flash")
        self.assertIn("gemini-3.5-flash-lite", smart)
        self.assertEqual(MessageCreate(content="hi").model_tier, "fast")
        self.assertEqual(MessageCreate(content="hi", model_tier="smart").model_tier, "smart")

    def test_safe_header_filename_strips_injection_chars(self) -> None:
        self.assertNotIn("\r", _safe_header_filename('evil\r\nSet-Cookie: a=b".pdf'))
        self.assertNotIn("\n", _safe_header_filename('evil\r\nSet-Cookie: a=b".pdf'))
        self.assertNotIn('"', _safe_header_filename('my "notes".pdf'))
        self.assertEqual(_safe_header_filename(""), "document.pdf")

    def test_explain_request_schema_moved(self) -> None:
        req = ExplainRequest(selected_text="signal event", page_num=5)
        self.assertEqual(req.lang, "hinglish")
        self.assertEqual(req.reading_level, "simple")


if __name__ == "__main__":
    unittest.main()
