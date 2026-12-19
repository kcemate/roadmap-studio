#!/usr/bin/env python3
import json
import re
import shutil
import sys
import xml.etree.ElementTree as ET
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from playwright.sync_api import sync_playwright

from test_paths import relative


ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "index.html"
ARTIFACTS = ROOT / "tasks" / "test-artifacts"
RESULTS_JSON = ARTIFACTS / "results" / "roadmap-studio-test-results.json"
# Every check the suite must run, with its area and feature (formerly the tracker CSV). A run fails if any
# check fails, if an expected check is not run, or if a check is recorded that is not listed here.
EXPECTED_CHECKS = {
    'START-001': 'Start: Cold start without saved data',
    'START-002': 'Start: Automatic restore on launch',
    'START-003': 'Start: Resume last session from start screen',
    'START-004': 'Start: Start blank outline',
    'START-005': 'Start: Return to start screen from brand',
    'PROJECT-001': 'Project files: Download project JSON',
    'PROJECT-002': 'Project files: Open valid project JSON',
    'PROJECT-003': 'Project files: Reject invalid project JSON',
    'NAV-001': 'Navigation: Tab order and switching',
    'FY-001': 'Fiscal year: Fiscal year selector',
    'UNDO-001': 'Undo redo: Toolbar undo and redo',
    'UNDO-002': 'Undo redo: Keyboard shortcuts',
    'STRUCT-001': 'Structure: Structure metadata',
    'STRUCT-002': 'Structure: Edit pillar name',
    'STRUCT-003': 'Structure: Add pillar',
    'STRUCT-004': 'Structure: Move pillars',
    'STRUCT-005': 'Structure: Delete pillar',
    'STRUCT-006': 'Structure: Edit workstream name',
    'STRUCT-007': 'Structure: Add workstream by button',
    'STRUCT-008': 'Structure: Add workstream by Enter',
    'STRUCT-009': 'Structure: Remove empty workstream by Backspace',
    'STRUCT-010': 'Structure: Move workstreams',
    'STRUCT-011': 'Structure: Delete workstream',
    'STRUCT-012': 'Structure: Workstream initiative counts',
    'INIT-001': 'Initiatives: Empty initiatives state',
    'INIT-002': 'Initiatives: Add initiative',
    'INIT-003': 'Initiatives: Edit initiative name',
    'INIT-004': 'Initiatives: Change initiative pillar',
    'INIT-005': 'Initiatives: Change initiative workstream',
    'INIT-006': 'Initiatives: Edit start and end dates',
    'INIT-007': 'Initiatives: Milestone toggle',
    'INIT-008': 'Initiatives: Status selection',
    'INIT-009': 'Initiatives: Savings or avoidance selection',
    'INIT-010': 'Initiatives: Dollar value entry',
    'INIT-014': 'Initiatives: Realized percentage entry',
    'INIT-011': 'Initiatives: Owner entry and suggestions',
    'INIT-012': 'Initiatives: Move initiative rows',
    'INIT-013': 'Initiatives: Delete initiative row',
    'ROAD-001': 'Roadmap: Roadmap empty structure fallback',
    'ROAD-002': 'Roadmap: Roadmap metadata',
    'ROAD-003': 'Roadmap: Savings and avoidance totals',
    'ROAD-012': 'Roadmap: Realized Savings total',
    'ROAD-013': 'Roadmap: Realized Avoidance total',
    'ROAD-014': 'Roadmap: Per-pillar financial rollups',
    'ROAD-004': 'Roadmap: Timeline lanes and labels',
    'ROAD-005': 'Roadmap: Roadmap item money labels',
    'ROAD-006': 'Roadmap: Roadmap tooltip',
    'ROAD-007': 'Roadmap: Drag roadmap item',
    'ROAD-008': 'Roadmap: Resize roadmap item edges',
    'ROAD-009': 'Roadmap: Responsive roadmap sizing',
    'ROAD-010': 'Roadmap: Collapse and expand pillar sections',
    'ROAD-011': 'Roadmap: Not Started black styling',
    'PROJ-001': 'Projection: Projection tab after Roadmap',
    'PROJ-002': 'Projection: Projection end date',
    'PROJ-003': 'Projection: Savings-only trajectory',
    'PROJ-004': 'Projection: Savings plus avoidance trajectory',
    'PROJ-005': 'Projection: Milestone accrual',
    'PROJ-006': 'Projection: Ranged linear accrual',
    'PROJ-007': 'Projection: Projection empty state',
    'PROJ-008': 'Projection: Projection executive headline',
    'PROJ-009': 'Projection: Projection target line',
    'PROJ-010': 'Projection: Projection realized overlay',
    'PROJ-011': 'Projection: Projection top drivers',
    'PROJ-012': 'Projection: Projection chart inspection',
    'PROJ-013': 'Projection: Projection avoidance lift band',
    'STACK-001': 'Stacked bar: Stacked Bar Chart tab',
    'STACK-002': 'Stacked bar: Savings-only pillar concentration',
    'STACK-003': 'Stacked bar: Savings plus avoidance pillar concentration',
    'STACK-004': 'Stacked bar: Stacked bar empty state',
    'EXPORT-002': 'Export: Export PNG from roadmap',
    'EXPORT-003': 'Export: PNG guard outside roadmap',
    'EXPORT-004': 'Export: Export PowerPoint roadmap',
    'EXPORT-005': 'Export: PowerPoint same-workstream initiative layout',
    'EXPORT-006': 'Export: PowerPoint projection and stacked chart slides',
    'EXPORT-007': 'Export: PowerPoint projection chart redesign',
    'EXPORT-008': 'Export: PowerPoint stacked chart redesign',
    'EXPORT-009': 'Export: PowerPoint repair-safe XML',
    'PRESENT-001': 'Presentation: Enter presentation mode',
    'PRESENT-002': 'Presentation: Toggle dark presentation theme',
    'PRESENT-003': 'Presentation: Exit presentation mode',
    'PERSIST-001': 'Persistence: Autosave after changes',
    'PERSIST-002': 'Persistence: Start fresh after restore toast',
    'PRIVACY-001': 'Privacy: Local-only privacy statement',
    'SECURITY-001': 'Security: No remote runtime dependency',
    'SECURITY-002': 'Security: No-egress content security policy',
    'ACCESS-001': 'Accessibility: Basic semantic controls',
    'A11Y-002': 'Accessibility: Reduced motion preference',
    'ROAD-015': 'Roadmap: Concise inside-bar labels',
    'EXPORT-010': 'Export: Concise inside-bar PowerPoint labels',
    'NAV-002': 'Navigation: Desktop sub-tab row',
    'ROLLUP-001': 'Portfolio Rollup: Portfolio Rollup tab',
    'ROLLUP-002': 'Portfolio Rollup: Selectable approval classification',
    'ROLLUP-003': 'Portfolio Rollup: Pillar approval totals',
    'ROLLUP-004': 'Portfolio Rollup: Aggregate approval date spans',
    'ROLLUP-005': 'Portfolio Rollup: Aggregate realized progress',
    'EXPORT-011': 'Export: PowerPoint Portfolio Rollup slide',
    'ROLLUP-006': 'Portfolio Rollup: Aggregate bars only',
    'ROLLUP-007': 'Portfolio Rollup: Readable narrow aggregate labels',
    'EXPORT-012': 'Export: Web-parity Portfolio Rollup slide',
    'SCEN-001': 'Scenarios: Preserve the shared initiative portfolio',
    'EXEC-001': 'Executive Summary: Executive Summary tab',
    'EXEC-002': 'Executive Summary: Reconciled portfolio tracker',
    'EXEC-003': 'Executive Summary: Dollar goal marker',
    'EXEC-004': 'Executive Summary: Empty financial state',
    'EXPORT-013': 'Export: Web-parity Executive Summary slide',
    'EXPORT-014': 'Export: Readable Executive Summary slide',
    'EXPORT-015': 'Export: Keynote Executive View opening slide',
    'INIT-015': 'Initiatives: Include in totals switch',
    'TOTAL-001': 'Financial totals: Excluded initiative aggregation',
    'EXPORT-016': 'Export: Excluded initiative PowerPoint totals',
    'EXPORT-017': 'Export: Centered Executive View goal metrics',
    'GRID-001': 'Initiatives: Keyboard focus continuity',
    'GRID-002': 'Initiatives: Contained grid scrolling',
    'GRID-003': 'Initiatives: Filter-aware new initiative',
    'UNDO-003': 'Undo: Native field undo',
    'DRAWER-001': 'Initiatives: Protect drawer edits',
    'PERSIST-003': 'Persistence: Autosave failure warning',
    'SCEN-002': 'Scenarios: Delete selected scenario',
    'SAFETY-001': 'Data safety: Confirm and undo destructive deletes',
    'SHELL-001': 'Project shell: Project identity and save state',
    'A11Y-003': 'Accessibility: Keyboard-visible row actions',
}

APP_URL = APP.as_uri()

def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


# 1.7.0: report tabs follow the deck story and are named for their content (audit B2, B5, B24).
TAB_ORDER = ["Structure", "Initiatives", "Executive Summary", "Portfolio Rollup", "Projection", "Pillar Contribution", "Roadmap", "Initiative Register"]


def seed_state():
    return {
        "v": 1,
        "savedAt": 1893456000000,
        "fileName": "Seed roadmap",
        "fyStart": 6,
        "structure": [
            {
                "id": "p1",
                "name": "Product Requirements",
                "workstreams": [
                    {"id": "w1", "name": "Material Savings"},
                    {"id": "w2", "name": "Transportation Optimization"},
                ],
            },
            {
                "id": "p2",
                "name": "Vertical Integration",
                "workstreams": [{"id": "w3", "name": "Corn"}],
            },
        ],
        "items": [
            {
                "id": "i1",
                "pillarId": "p1",
                "wsId": "w1",
                "name": "Foam Cup Damage",
                "start": "2026-05-18",
                "end": "2026-12-20",
                "valueType": "Savings",
                "value": 920000,
                "realizedPct": 50,
                "milestone": False,
                "status": "On Track",
                "owner": "B. Berry",
            },
            {
                "id": "i2",
                "pillarId": "p1",
                "wsId": "w2",
                "name": "Carrier Contract Risk",
                "start": "2026-09-01",
                "end": "2026-09-01",
                "valueType": "Avoidance",
                "value": 450000,
                "realizedPct": 80,
                "milestone": True,
                "status": "At Risk",
                "owner": "A. Adams",
            },
            {
                "id": "i3",
                "pillarId": "p2",
                "wsId": "w3",
                "name": "Corn Supplier Mapping",
                "start": "2026-10-01",
                "end": "2026-12-31",
                "valueType": "Savings",
                "value": 0,
                "realizedPct": "",
                "milestone": False,
                "status": "Not Started",
                "owner": "B. Berry",
            },
        ],
    }


def exclusion_state():
    state = seed_state()
    state["fileName"] = "Exclusion roadmap"
    state["items"][1]["includeInTotals"] = False
    return state


def projection_state():
    state = seed_state()
    state["fileName"] = "Projection roadmap"
    state["items"] = [
        {
            "id": "ps1",
            "pillarId": "p1",
            "wsId": "w1",
            "name": "Linear Savings",
            "start": "2026-01-01",
            "end": "2026-01-31",
            "valueType": "Savings",
            "value": 31000,
            "realizedPct": 50,
            "milestone": False,
            "status": "On Track",
            "owner": "",
        },
        {
            "id": "ps2",
            "pillarId": "p1",
            "wsId": "w1",
            "name": "Milestone Savings",
            "start": "2026-02-15",
            "end": "2026-02-15",
            "valueType": "Savings",
            "value": 20000,
            "realizedPct": 25,
            "milestone": True,
            "status": "On Track",
            "owner": "",
        },
        {
            "id": "pa1",
            "pillarId": "p1",
            "wsId": "w2",
            "name": "Linear Avoidance",
            "start": "2026-01-16",
            "end": "2026-02-14",
            "valueType": "Avoidance",
            "value": 30000,
            "realizedPct": 100,
            "milestone": False,
            "status": "On Track",
            "owner": "",
        },
        {
            "id": "pa2",
            "pillarId": "p2",
            "wsId": "w3",
            "name": "Milestone Avoidance",
            "start": "2026-03-01",
            "end": "2026-03-01",
            "valueType": "Avoidance",
            "value": 40000,
            "realizedPct": 50,
            "milestone": True,
            "status": "On Track",
            "owner": "",
        },
        {
            "id": "bad1",
            "pillarId": "p2",
            "wsId": "w3",
            "name": "Ignored Blank Value",
            "start": "2026-04-01",
            "end": "2026-04-30",
            "valueType": "Savings",
            "value": "",
            "realizedPct": "",
            "milestone": False,
            "status": "On Track",
            "owner": "",
        },
    ]
    return state


def stacked_chart_state():
    return {
        "v": 1,
        "savedAt": 1893456000000,
        "fileName": "Stacked chart roadmap",
        "fyStart": 6,
        "structure": [
            {"id": "p1", "name": "Product Requirements", "workstreams": [{"id": "w1", "name": "Packaging"}]},
            {"id": "p2", "name": "Vertical Integration", "workstreams": [{"id": "w2", "name": "Commodities"}]},
            {"id": "p3", "name": "Network Design", "workstreams": [{"id": "w3", "name": "Freight"}]},
        ],
        "items": [
            {
                "id": "st1",
                "pillarId": "p1",
                "wsId": "w1",
                "name": "Packaging savings",
                "start": "2026-01-01",
                "end": "2026-03-31",
                "valueType": "Savings",
                "value": 600000,
                "realizedPct": "",
                "milestone": False,
                "status": "On Track",
                "owner": "",
            },
            {
                "id": "st2",
                "pillarId": "p1",
                "wsId": "w1",
                "name": "Packaging avoidance",
                "start": "2026-04-01",
                "end": "2026-06-30",
                "valueType": "Avoidance",
                "value": 400000,
                "realizedPct": "",
                "milestone": False,
                "status": "On Track",
                "owner": "",
            },
            {
                "id": "st3",
                "pillarId": "p2",
                "wsId": "w2",
                "name": "Commodity savings",
                "start": "2026-01-01",
                "end": "2026-03-31",
                "valueType": "Savings",
                "value": 300000,
                "realizedPct": "",
                "milestone": False,
                "status": "On Track",
                "owner": "",
            },
            {
                "id": "st4",
                "pillarId": "p3",
                "wsId": "w3",
                "name": "Network savings",
                "start": "2026-07-01",
                "end": "2026-09-30",
                "valueType": "Savings",
                "value": 100000,
                "realizedPct": "",
                "milestone": False,
                "status": "On Track",
                "owner": "",
            },
            {
                "id": "st5",
                "pillarId": "p3",
                "wsId": "w3",
                "name": "Network avoidance",
                "start": "2026-07-01",
                "end": "2026-09-30",
                "valueType": "Avoidance",
                "value": 100000,
                "realizedPct": "",
                "milestone": False,
                "status": "On Track",
                "owner": "",
            },
        ],
    }


def portfolio_rollup_state():
    return {
        "v": 1,
        "savedAt": 1893456000000,
        "fileName": "Portfolio rollup roadmap",
        "fyStart": 6,
        "structure": [
            {"id": "p1", "name": "Product Requirements", "workstreams": [{"id": "w1", "name": "Packaging"}]},
            {"id": "p2", "name": "Strategic Sourcing", "workstreams": [{"id": "w2", "name": "Sourcing"}]},
        ],
        "items": [
            {
                "id": "ru1", "pillarId": "p1", "wsId": "w1", "name": "Packaging redesign",
                "start": "2026-01-01", "end": "2028-12-31", "valueType": "Savings",
                "value": 120000000, "realizedPct": 50, "milestone": False, "status": "On Track", "owner": "",
            },
            {
                "id": "ru2", "pillarId": "p1", "wsId": "w1", "name": "Freight exposure",
                "start": "2027-04-01", "end": "2029-06-30", "valueType": "Avoidance",
                "value": 80000000, "realizedPct": 25, "milestone": False, "status": "Not Started", "owner": "",
            },
            {
                "id": "ru3", "pillarId": "p2", "wsId": "w2", "name": "Supplier consolidation",
                "start": "2026-07-01", "end": "2030-12-31", "valueType": "Avoidance",
                "value": 100000000, "realizedPct": 100, "milestone": False, "status": "Complete", "owner": "",
            },
        ],
    }


def narrow_portfolio_rollup_state():
    state = portfolio_rollup_state()
    state["fileName"] = "Narrow portfolio rollup"
    state["structure"] = [
        {"id": "p1", "name": "Product Requirements", "workstreams": [{"id": "w1", "name": "Packaging"}]},
    ]
    state["items"] = [
        {
            "id": f"narrow-{index}", "pillarId": "p1", "wsId": "w1", "name": f"Proposed project {index}",
            "start": "2027-06-01", "end": "2027-06-30", "valueType": "Savings",
            "value": 0, "realizedPct": "", "milestone": False, "status": "Not Started", "owner": "",
        }
        for index in range(1, 4)
    ]
    return state


def ppt_portfolio_rollup_stage_state():
    structure = [
        {"id": "p1", "name": "Cost Council", "workstreams": [{"id": "w1", "name": "Portfolio"}]},
        {"id": "p2", "name": "Vertical Integration", "workstreams": [{"id": "w2", "name": "Portfolio"}]},
        {"id": "p3", "name": "Network Design", "workstreams": [{"id": "w3", "name": "Portfolio"}]},
        {"id": "p4", "name": "Strategic Sourcing", "workstreams": [{"id": "w4", "name": "Portfolio"}]},
    ]
    items = []

    def add_bucket(pillar, workstream, approval, count, start, end, values):
        for index in range(count):
            value_type, value = values[index % len(values)]
            items.append({
                "id": f"{pillar}-{approval.lower()}-{index}",
                "pillarId": pillar,
                "wsId": workstream,
                "name": f"{pillar} {approval} {index + 1}",
                "start": start,
                "end": end,
                "valueType": value_type,
                "value": value,
                "realizedPct": 20 if approval == "Approved" else "",
                "milestone": False,
                "status": "On Track" if approval == "Approved" else "Not Started",
                "approval": approval,
                "owner": "",
            })

    add_bucket("p1", "w1", "Approved", 2, "2026-01-01", "2026-12-31", [("Savings", 0)])
    add_bucket("p1", "w1", "Proposed", 5, "2027-01-01", "2027-12-31", [("Savings", 33240000), ("Avoidance", 170000000)])
    add_bucket("p2", "w2", "Proposed", 3, "2026-07-01", "2026-11-30", [("Savings", 0)])
    add_bucket("p3", "w3", "Approved", 10, "2026-01-01", "2027-12-31", [("Savings", 2790000), ("Avoidance", 780000)])
    add_bucket("p3", "w3", "Proposed", 2, "2026-07-01", "2026-07-31", [("Savings", 0)])
    add_bucket("p4", "w4", "Approved", 1, "2026-01-01", "2026-12-31", [("Savings", 141500000)])
    add_bucket("p4", "w4", "Proposed", 8, "2027-01-01", "2030-12-31", [("Savings", 49987500), ("Avoidance", 35000000)])
    return {
        "v": 1,
        "savedAt": 1893456000000,
        "fileName": "Stage portfolio rollup",
        "fyStart": 6,
        "structure": structure,
        "items": items,
    }


def ppt_same_workstream_state():
    return {
        "v": 1,
        "savedAt": 1893456000000,
        "fileName": "Same workstream PPT",
        "fyStart": 6,
        "structure": [
            {
                "id": "p1",
                "name": "Supply Chain",
                "workstreams": [{"id": "w1", "name": "Packaging"}],
            }
        ],
        "items": [
            {
                "id": "sw1",
                "pillarId": "p1",
                "wsId": "w1",
                "name": "Future Price Renewal Playbook A",
                "start": "2030-07-01",
                "end": "2030-12-31",
                "valueType": "Savings",
                "value": 97000000,
                "realizedPct": "",
                "milestone": False,
                "status": "Not Started",
                "owner": "",
            },
            {
                "id": "sw2",
                "pillarId": "p1",
                "wsId": "w1",
                "name": "Future Price Renewal Playbook B",
                "start": "2030-07-01",
                "end": "2030-12-31",
                "valueType": "Avoidance",
                "value": 65000000,
                "realizedPct": "",
                "milestone": False,
                "status": "Not Started",
                "owner": "",
            },
        ],
    }


def scenario_portfolio_state():
    core_structure = [
        {
            "id": "p1",
            "name": "Core Portfolio",
            "workstreams": [{"id": "w1", "name": "Core Workstream"}],
        }
    ]
    expanded_structure = core_structure + [
        {
            "id": "p2",
            "name": "New Portfolio",
            "workstreams": [{"id": "w2", "name": "New Workstream"}],
        }
    ]

    def initiative(number, value):
        is_new = number > 40
        return {
            "id": f"i{number}",
            "pillarId": "p2" if is_new else "p1",
            "wsId": "w2" if is_new else "w1",
            "name": f"Initiative {number}",
            "start": "2027-01-01",
            "end": "2027-12-31",
            "valueType": "Savings",
            "value": value,
            "realizedPct": "",
            "milestone": False,
            "status": "Not Started",
            "owner": "",
        }

    old_items = [initiative(number, number * 1000) for number in range(1, 41)]
    current_items = [initiative(number, number * 2000) for number in range(1, 47)]
    old_payload = {
        "structure": core_structure,
        "items": old_items,
        "fyStart": 6,
        "collapsedPillars": {},
    }
    current_payload = {
        "structure": expanded_structure,
        "items": current_items,
        "fyStart": 6,
        "collapsedPillars": {},
    }
    return {
        "v": 2,
        "savedAt": 1893456000000,
        "fileName": "Scenario portfolio",
        "fyStart": 6,
        # Simulate a session that has already been reduced by loading the old scenario.
        "structure": core_structure,
        "items": old_items,
        "scenarios": [
            {"id": "sc-old", "name": "Older case", "savedAt": 1, "payload": old_payload},
            {"id": "sc-current", "name": "Current case", "savedAt": 2, "payload": current_payload},
        ],
    }


class Runner:
    def __init__(self):
        self.results = {}
        self.issues = []
        self.issue_seq = 1

    def record(self, ids, passed, result, issue_note=""):
        if isinstance(ids, str):
            ids = [ids]
        issue_id = ""
        if not passed:
            issue_id = f"ERR-{self.issue_seq:03d}"
            self.issue_seq += 1
            self.issues.append({"id": issue_id, "stories": ids, "note": issue_note or result})
        for story_id in ids:
            self.results[story_id] = {
                "status": "Passed" if passed else "Failed",
                "result": result,
                "issue_id": issue_id,
                "tested_at": now_iso(),
            }

    def check(self, ids, condition, passed_result, failed_result):
        self.record(ids, bool(condition), passed_result if condition else failed_result, failed_result)

    def write_results(self):
        untested = [check for check in EXPECTED_CHECKS if check not in self.results]
        unexpected = sorted(check for check in self.results if check not in EXPECTED_CHECKS)
        RESULTS_JSON.parent.mkdir(parents=True, exist_ok=True)
        RESULTS_JSON.write_text(
            json.dumps(
                {
                    "generatedAt": now_iso(),
                    "app": relative(APP),
                    "results": {check: {"feature": EXPECTED_CHECKS.get(check, ""), **result} for check, result in self.results.items()},
                    "issues": self.issues,
                    "untested": untested,
                    "unexpected": unexpected,
                    "summary": {
                        "expected": len(EXPECTED_CHECKS),
                        "passed": sum(1 for r in self.results.values() if r["status"] == "Passed"),
                        "failed": sum(1 for r in self.results.values() if r["status"] == "Failed"),
                        "untested": len(untested),
                        "unexpected": len(unexpected),
                    },
                },
                indent=2,
            )
        )
        return untested + unexpected


def reset_artifacts():
    """Clear only this suite's own output; other suites, results, and test tools share tasks/test-artifacts/."""
    ARTIFACTS.mkdir(parents=True, exist_ok=True)
    shutil.rmtree(ARTIFACTS / "downloads", ignore_errors=True)
    (ARTIFACTS / "invalid-project.json").unlink(missing_ok=True)
    (ARTIFACTS / "downloads").mkdir()


def new_context(browser, state=None, clear=True):
    context = browser.new_context(
        accept_downloads=True,
        viewport={"width": 1440, "height": 950},
        device_scale_factor=1,
    )
    if clear:
        context.add_init_script("localStorage.clear();")
    if state:
        context.add_init_script(f"localStorage.setItem('roadmapStudio.v1', {json.dumps(json.dumps(state))});")
    page = context.new_page()
    page.goto(APP_URL, wait_until="domcontentloaded")
    return context, page


def text(page, selector):
    return page.locator(selector).text_content(timeout=5000) or ""


def maybe_text(page, selector):
    return text(page, selector) if page.locator(selector).count() else ""


def attr(page, selector, name):
    return page.locator(selector).get_attribute(name, timeout=5000)


def blur(page):
    page.keyboard.press("Tab")
    page.wait_for_timeout(80)


def wait_autosave(page):
    page.wait_for_timeout(550)


def safe_click(locator):
    locator.click(timeout=5000, force=True)


def visible_texts(page, selector):
    return [item.strip() for item in page.locator(selector).all_inner_texts() if item.strip()]


def pptx_negative_extents(path):
    issues = []
    pattern = re.compile(r'\b(?:cx|cy)="-\d+')
    with zipfile.ZipFile(path) as zf:
        for name in zf.namelist():
            if not name.endswith(".xml"):
                continue
            xml = zf.read(name).decode("utf-8", "ignore")
            matches = pattern.findall(xml)
            if matches:
                issues.append(f"{name}: {', '.join(matches[:4])}")
    return issues


def ppt_neutral_color(color):
    channels = [int(color[index:index + 2], 16) for index in (0, 2, 4)]
    return max(channels) - min(channels) <= 16


def ppt_text_boxes(slide_xml, needle):
    ns = {
        "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
        "p": "http://schemas.openxmlformats.org/presentationml/2006/main",
    }
    root = ET.fromstring(slide_xml)
    boxes = []
    for shape in root.findall(".//p:sp", ns):
        text_value = "".join(t.text or "" for t in shape.findall(".//a:t", ns))
        if needle not in text_value:
            continue
        off = shape.find(".//a:xfrm/a:off", ns)
        ext = shape.find(".//a:xfrm/a:ext", ns)
        properties = shape.find("./p:nvSpPr/p:cNvPr", ns)
        if off is None or ext is None:
            continue
        boxes.append(
            {
                "text": text_value,
                "object_name": properties.attrib.get("name", "") if properties is not None else "",
                "x": int(off.attrib["x"]) / 914400,
                "y": int(off.attrib["y"]) / 914400,
                "w": int(ext.attrib["cx"]) / 914400,
                "h": int(ext.attrib["cy"]) / 914400,
                "font_sizes": [
                    int(node.attrib["sz"]) / 100
                    for node in shape.findall(".//*[@sz]", ns)
                    if node.attrib.get("sz", "").isdigit()
                ],
                "text_colors": [
                    node.attrib["val"].upper()
                    for node in shape.findall(".//p:txBody//a:solidFill/a:srgbClr", ns)
                    if node.attrib.get("val")
                ],
            }
        )
    return boxes


def run_tests():
    reset_artifacts()
    runner = Runner()
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)

        # Start screen and static privacy/a11y checks.
        ctx, page = new_context(browser)
        runner.check(
            "START-001",
            page.locator("#scr-start").is_visible()
            and not page.locator("#btnResume").is_visible()
            and page.locator("#btnBlank").is_visible()
            and "Everything stays in this browser" in text(page, ".privacy"),
            "No saved data shows the start screen, hides Resume, and shows the local-only privacy note.",
            "Cold start did not show the expected start state.",
        )
        html = APP.read_text()
        runner.check(
            "PRIVACY-001",
            "Everything stays in this browser. Nothing is uploaded anywhere." in html,
            "Local-only privacy statement is present.",
            "Local-only privacy statement was missing.",
        )
        runner.check(
            "SECURITY-001",
            "cdnjs.cloudflare.com" not in html
            and "ExcelJS" not in html
            and "https://" not in html
            and 'src="vendor/pptxgen.bundle.js"' in html
            and page.evaluate("typeof PptxGenJS") == "undefined"
            and page.evaluate("loadPptxRuntime().then(() => typeof PptxGenJS)") == "function"
            and page.locator("#btnImport").count() == 0
            and page.locator("#fileIn").count() == 0
            and page.locator("#exportBtn").count() == 0,
            "External runtime URLs and Excel controls are absent; the local PowerPoint bundle loads on first export.",
            "External runtime URL, missing local PowerPoint bundle, or Excel controls were detected.",
        )
        csp = page.locator("meta[http-equiv='Content-Security-Policy']").get_attribute("content") or ""
        runner.check(
            "SECURITY-002",
            "connect-src 'none'" in csp
            and "default-src 'none'" in csp
            and "script-src 'self' 'unsafe-inline'" in csp
            and "form-action 'none'" in csp
            and "object-src 'none'" in csp
            and "https:" not in csp,
            "Meta CSP blocks connection APIs and external resource origins for the single-file app.",
            "Expected no-egress CSP was missing or allowed external origins.",
        )
        runner.check(
            "ACCESS-001",
            all(token in html for token in [":focus-visible", 'role="tablist"', 'aria-label="Undo"', 'aria-label="Roadmap"', 'aria-label="Savings or avoidance dollar value"']),
            "Basic labels, roles, and visible focus styling are present.",
            "Expected accessibility labels or focus styling were missing.",
        )
        runner.check(
            "A11Y-002",
            "@media (prefers-reduced-motion:reduce)" in html,
            "Reduced-motion CSS guard is present.",
            "Reduced-motion CSS guard was missing.",
        )
        page.click("#btnBlank")
        runner.check(
            ["START-004", "NAV-001", "STRUCT-001"],
            page.locator("#studio").is_visible()
            and page.locator("#segStruct.on").is_visible()
            and visible_texts(page, ".seg button") == TAB_ORDER
            and "1 pillar" in text(page, "#structMeta")
            and "1 workstream" in text(page, "#structMeta"),
            "Blank start creates one pillar/workstream and opens Structure with tabs ordered Structure, Initiatives, Roadmap, Projected Savings, Stacked Bar Chart.",
            "Blank start or tab order did not match expected behavior.",
        )
        page.locator(".pillar-name").first.fill("Autosaved Outline")
        blur(page)
        wait_autosave(page)
        saved_name = page.evaluate("JSON.parse(localStorage.getItem('roadmapStudio.v1')).structure[0].name")
        runner.check(
            "PERSIST-001",
            saved_name == "Autosaved Outline",
            "Autosave writes changed roadmap state to localStorage after edits.",
            "Autosave did not persist the changed outline to localStorage.",
        )
        ctx.close()

        # Autosave restore and brand/start/resume behavior.
        ctx, page = new_context(browser, seed_state())
        runner.check(
            "START-002",
            page.locator("#studio").is_visible()
            and page.locator("#toast.on").is_visible()
            and "Picked up where you left off" in text(page, "#toast"),
            "Saved state auto-restores into studio and shows restore toast.",
            "Saved state did not auto-restore correctly.",
        )
        page.click("#freshBtn")
        runner.check(
            "PERSIST-002",
            page.locator("#scr-start").is_visible() and page.locator("#btnResume").is_visible(),
            "Start fresh from restore toast returns to start while keeping saved data available.",
            "Start fresh from restore toast did not return to the start screen as expected.",
        )
        ctx.close()

        ctx, page = new_context(browser, seed_state())
        page.click("#brandHome")
        runner.check(
            "START-005",
            page.locator("#scr-start").is_visible()
            and page.locator("#btnResume").is_visible(),
            "Brand returns to start screen while leaving the saved session resumable.",
            "Brand control did not return to start screen with saved session available.",
        )
        page.click("#btnResume")
        runner.check(
            "START-003",
            page.locator("#studio").is_visible() and page.locator(".pillar-name").first.input_value() == "Product Requirements",
            "Resume last session reloads saved roadmap data.",
            "Resume last session did not restore saved roadmap data.",
        )
        ctx.close()

        # Scenario loading must not let an older snapshot delete newer portfolio work.
        ctx, page = new_context(browser, scenario_portfolio_state())
        page.on("dialog", lambda dialog: dialog.accept())
        page.select_option("#scenarioSelect", "sc-current")
        page.wait_for_timeout(150)
        recovered = page.evaluate(
            """() => ({
                count: S.items.length,
                unique: new Set(S.items.map(item => item.id)).size,
                hasNewest: S.items.some(item => item.id === 'i46'),
                selectedValue: S.items.find(item => item.id === 'i1')?.value,
                hasNewPillar: S.structure.some(pillar =>
                    pillar.id === 'p2' && pillar.workstreams.some(workstream => workstream.id === 'w2'))
            })"""
        )
        page.select_option("#scenarioSelect", "sc-old")
        page.wait_for_timeout(150)
        older = page.evaluate(
            """() => ({
                count: S.items.length,
                unique: new Set(S.items.map(item => item.id)).size,
                hasNewest: S.items.some(item => item.id === 'i46'),
                selectedValue: S.items.find(item => item.id === 'i1')?.value,
                hasNewPillar: S.structure.some(pillar =>
                    pillar.id === 'p2' && pillar.workstreams.some(workstream => workstream.id === 'w2'))
            })"""
        )
        page.select_option("#scenarioSelect", "sc-current")
        page.wait_for_timeout(150)
        repeated = page.evaluate(
            """() => ({
                count: S.items.length,
                unique: new Set(S.items.map(item => item.id)).size,
                selectedValue: S.items.find(item => item.id === 'i1')?.value
            })"""
        )
        wait_autosave(page)
        persisted = page.evaluate(
            """() => {
                const saved = JSON.parse(localStorage.getItem('roadmapStudio.v1'));
                return {count: saved.items.length, unique: new Set(saved.items.map(item => item.id)).size};
            }"""
        )
        runner.check(
            "SCEN-001",
            recovered == {"count": 46, "unique": 46, "hasNewest": True, "selectedValue": 2000, "hasNewPillar": True}
            and older == {"count": 46, "unique": 46, "hasNewest": True, "selectedValue": 1000, "hasNewPillar": True}
            and repeated == {"count": 46, "unique": 46, "selectedValue": 2000}
            and persisted == {"count": 46, "unique": 46},
            "Scenario switching preserves all 46 unique initiatives, restores missing structure, applies selected values, and autosaves the merged portfolio.",
            f"Scenario switching lost or duplicated initiatives: recovered={recovered}, older={older}, repeated={repeated}, persisted={persisted}",
        )
        ctx.close()

        # Structure, undo/redo, and keyboard outline behavior.
        ctx, page = new_context(browser)
        page.click("#btnBlank")
        first_pillar = page.locator(".pillar-name").first
        first_pillar.fill("Operations")
        blur(page)
        undo_enabled = page.locator("#undoBtn").is_enabled()
        page.click("#undoBtn")
        undo_ok = first_pillar.input_value() == "New pillar"
        page.click("#redoBtn")
        redo_ok = first_pillar.input_value() == "Operations"
        runner.check(
            "UNDO-001",
            undo_enabled and undo_ok and redo_ok,
            "Toolbar undo and redo restore and reapply a pillar rename.",
            "Toolbar undo/redo failed on a pillar rename.",
        )
        first_pillar.fill("Finance")
        blur(page)
        page.keyboard.press("Control+Z")
        keyboard_undo = first_pillar.input_value() == "Operations"
        page.keyboard.press("Shift+Control+Z")
        keyboard_redo = first_pillar.input_value() == "Finance"
        runner.check(
            "UNDO-002",
            keyboard_undo and keyboard_redo,
            "Keyboard undo and redo work on editable structure changes.",
            "Keyboard undo/redo did not restore the expected values.",
        )
        runner.check(
            "STRUCT-002",
            first_pillar.input_value() == "Finance",
            "Pillar name edits persist after change events.",
            "Pillar rename did not persist.",
        )
        page.click("#addPillar")
        added_pillar_focused = page.locator(".pillar-name").nth(1).evaluate("el => document.activeElement === el")
        page.locator(".pillar-name").nth(1).fill("Supply")
        blur(page)
        runner.check(
            "STRUCT-003",
            page.locator(".pillar").count() == 2 and added_pillar_focused,
            "Add pillar appends a pillar and focuses the new name input.",
            "Add pillar did not append/focus as expected.",
        )
        safe_click(page.locator(".pillar").nth(1).locator("[data-act='pup']"))
        moved_up = page.locator(".pillar-name").first.input_value() == "Supply"
        safe_click(page.locator(".pillar").first.locator("[data-act='pdown']"))
        moved_down = page.locator(".pillar-name").nth(1).input_value() == "Supply"
        runner.check(
            "STRUCT-004",
            moved_up and moved_down,
            "Pillar up/down controls reorder adjacent pillars.",
            "Pillar reorder controls failed.",
        )
        safe_click(page.locator(".pillar").nth(1).locator("[data-act='pdel']"))
        runner.check(
            "STRUCT-005",
            page.locator(".pillar").count() == 1 and page.locator(".pillar-name").first.input_value() == "Finance",
            "Deleting a pillar removes it and leaves a valid remaining outline.",
            "Pillar delete did not leave the expected outline.",
        )
        ws = page.locator(".ws-name").first
        ws.fill("Packaging")
        blur(page)
        runner.check(
            "STRUCT-006",
            ws.input_value() == "Packaging",
            "Workstream name edits persist after change events.",
            "Workstream rename did not persist.",
        )
        page.click(".add-ws")
        add_ws_ok = page.locator(".ws-name").count() == 2 and page.locator(".ws-name").nth(1).evaluate("el => document.activeElement === el")
        page.locator(".ws-name").nth(1).fill("Transportation")
        blur(page)
        runner.check(
            "STRUCT-007",
            add_ws_ok,
            "Add workstream appends a focused blank workstream.",
            "Add workstream button did not append/focus correctly.",
        )
        page.locator(".ws-name").nth(1).focus()
        page.keyboard.press("Enter")
        runner.check(
            "STRUCT-008",
            page.locator(".ws-name").count() == 3 and page.locator(".ws-name").nth(2).evaluate("el => document.activeElement === el"),
            "Enter in a workstream adds a new workstream below and focuses it.",
            "Enter did not add/focus the next workstream.",
        )
        page.keyboard.press("Backspace")
        runner.check(
            "STRUCT-009",
            page.locator(".ws-name").count() == 2,
            "Backspace on an empty workstream removes it when another workstream remains.",
            "Backspace did not remove the empty workstream.",
        )
        safe_click(page.locator(".ws-row").nth(1).locator("[data-act='wup']"))
        w_moved_up = page.locator(".ws-name").first.input_value() == "Transportation"
        safe_click(page.locator(".ws-row").first.locator("[data-act='wdown']"))
        w_moved_down = page.locator(".ws-name").nth(1).input_value() == "Transportation"
        runner.check(
            "STRUCT-010",
            w_moved_up and w_moved_down,
            "Workstream up/down controls reorder adjacent workstreams.",
            "Workstream reorder controls failed.",
        )
        safe_click(page.locator(".ws-row").nth(1).locator("[data-act='wdel']"))
        runner.check(
            "STRUCT-011",
            page.locator(".ws-name").count() == 1 and page.locator(".ws-name").first.input_value() == "Packaging",
            "Deleting a workstream removes it and leaves a valid fallback lane when needed.",
            "Workstream delete did not leave the expected lane.",
        )
        ctx.close()

        # Initiatives grid behavior.
        ctx, page = new_context(browser)
        page.click("#btnBlank")
        page.click("#segData")
        runner.check(
            "INIT-001",
            "No initiatives yet" in text(page, "#gridBody") and page.locator("#addRow").is_visible(),
            "Initiatives tab shows empty state and Add initiative.",
            "Initiatives empty state was missing.",
        )
        page.click("#addRow")
        runner.check(
            "INIT-002",
            page.locator("tbody tr").count() == 1
            and page.locator("input[data-f='name']").input_value() == "New initiative"
            and page.locator("select[data-f='valueType']").input_value() == "Savings"
            and page.locator("select[data-f='status']").input_value() == "Not Started"
            and page.locator("input[data-f='includeInTotals']").is_checked()
            and page.locator("input[data-f='realizedPct']").input_value() == "",
            "Add initiative creates the expected default row and values.",
            "Add initiative defaults were wrong.",
        )
        page.locator("input[data-f='name']").fill("Freight Audit")
        blur(page)
        runner.check("INIT-003", page.locator("input[data-f='name']").input_value() == "Freight Audit", "Initiative name edit persisted.", "Initiative name edit failed.")
        page.click("#segStruct")
        page.click("#addPillar")
        page.locator(".pillar-name").nth(1).fill("Logistics")
        blur(page)
        page.click("#segData")
        page.locator("select[data-f='pillarId']").select_option(index=1)
        runner.check(
            "INIT-004",
            page.locator("select[data-f='pillarId']").input_value() != "" and page.locator("select[data-f='wsId'] option").count() == 1,
            "Changing pillar reassigns the initiative to the first workstream in that pillar.",
            "Changing pillar did not reset workstream options as expected.",
        )
        page.click("#segStruct")
        page.locator(".add-ws").nth(1).click()
        page.locator(".ws-name").last.fill("Lane B")
        blur(page)
        page.click("#segData")
        ws_options_before = page.locator("select[data-f='wsId'] option").count()
        page.locator("select[data-f='wsId']").select_option(index=1)
        runner.check(
            "INIT-005",
            ws_options_before >= 2 and page.locator("select[data-f='wsId']").input_value() != "",
            "Changing workstream updates the selected workstream.",
            "Changing workstream failed.",
        )
        page.locator("input[data-f='start']").fill("2026-04-15")
        blur(page)
        page.locator("input[data-f='end']").fill("2026-04-01")
        blur(page)
        runner.check(
            "INIT-006",
            page.locator("input[data-f='start']").input_value() == "2026-04-15"
            and page.locator("input[data-f='end']").get_attribute('aria-invalid') == 'true'
            and page.evaluate('S.items[0].end >= S.items[0].start'),
            "An end before start is rejected visibly without silently moving either saved date.",
            "Invalid date edit changed the saved schedule or lacked a visible error.",
        )
        page.locator("input[data-f='milestone']").check()
        runner.check(
            "INIT-007",
            page.locator("input[data-f='end']").is_disabled(),
            "Milestone toggle sets a one-day item and disables End.",
            "Milestone toggle did not disable End.",
        )
        page.locator("select[data-f='status']").select_option("At Risk")
        runner.check("INIT-008", page.locator("select[data-f='status']").input_value() == "At Risk", "Status selection persisted.", "Status selection failed.")
        page.locator("select[data-f='valueType']").select_option("Avoidance")
        runner.check("INIT-009", page.locator("select[data-f='valueType']").input_value() == "Avoidance", "Savings/Avoidance selection persisted.", "Savings/Avoidance selection failed.")
        page.locator("input[data-f='value']").fill("$250,000")
        blur(page)
        runner.check("INIT-010", page.locator("input[data-f='value']").input_value() == "$250,000", "Dollar value parses and formats as USD.", "Dollar value did not format as expected.")
        page.locator("input[data-f='includeInTotals']").uncheck()
        exclusion_persistence = page.evaluate(
            """() => ({
                active: S.items[0].includeInTotals,
                saved: serializeState().items[0].includeInTotals,
                scenario: clonePlanPayload().items[0].includeInTotals,
                value: S.items[0].value
            })"""
        )
        runner.check(
            "INIT-015",
            exclusion_persistence
            == {"active": False, "saved": False, "scenario": False, "value": 250000},
            "In totals defaults on, can be switched off, and persists without clearing the initiative value.",
            f"In totals did not persist correctly: {exclusion_persistence}",
        )
        page.locator("input[data-f='realizedPct']").fill("0.5")
        blur(page)
        runner.check(
            "INIT-014",
            page.locator("input[data-f='realizedPct']").input_value() == "50%"
            and page.evaluate("S.items[0].realizedPct") == 50,
            "Realized percentage accepts fractional entry, stores percent points, and formats with a percent sign.",
            "Realized percentage did not parse or format as expected.",
        )
        page.locator("input[data-f='owner']").fill("Alex")
        blur(page)
        runner.check("INIT-011", page.locator("#ownerList option[value='Alex']").count() == 1, "Owner entry refreshes datalist suggestions.", "Owner datalist did not refresh.")
        page.click("#addRow")
        page.locator("tbody tr").nth(1).locator("input[data-f='name']").fill("Second Initiative")
        blur(page)
        safe_click(page.locator("tbody tr").nth(1).locator("[data-act='up']"))
        moved_row = page.locator("tbody tr").first.locator("input[data-f='name']").input_value() == "Second Initiative"
        page.once("dialog", lambda dialog: dialog.accept())
        safe_click(page.locator("tbody tr").first.locator("[data-act='del']"))
        deleted_row = page.locator("tbody tr").count() == 1
        runner.check("INIT-012", moved_row, "Initiative row up/down control reorders rows.", "Initiative row move failed.")
        runner.check("INIT-013", deleted_row, "Initiative row delete removes the row.", "Initiative row delete failed.")
        ctx.close()

        # Initiative values can remain visible while being excluded from every aggregate.
        ctx, page = new_context(browser, exclusion_state())
        page.click("#segRoad")
        page.wait_for_selector("#tlSvg")
        exclusion_totals = page.evaluate(
            """() => {
                const rollup = portfolioRollupData();
                const excluded = rollup.items.find(row => row.source.id === 'i2');
                return {
                    legacyIncluded: isIncludedInTotals(S.items.find(it => it.id === 'i1')),
                    pillar: (t => ({Savings:t.Savings, Avoidance:t.Avoidance, Realized:t.Realized}))(portfolioTotals(S.items.filter(it => it.pillarId === 'p1'))),
                    health: healthSummary()['At Risk'].value,
                    projectionIds: projectionFinancialItems().map(row => row.source.id),
                    stacked: stackedBreakdown('combined').total,
                    executive: executiveSummaryData().totals,
                    rollup: rollup.totals,
                    rollupCount: rollup.items.length,
                    rollupExcluded: rollup.excludedCount,
                    excludedInRollup: !!excluded,
                    excludedLabel: roadmapLabel(S.items.find(it => it.id === 'i2')),
                    excludedVisible: !!document.querySelector('#tlSvg [data-id="i2"]')
                };
            }"""
        )
        runner.check(
            "TOTAL-001",
            exclusion_totals["legacyIncluded"] is True
            and exclusion_totals["pillar"] == {"Savings": 920000, "Avoidance": 0, "Realized": 460000}
            and exclusion_totals["health"] == 0
            and exclusion_totals["projectionIds"] == ["i1", "i3"]
            and exclusion_totals["stacked"] == 920000
            and exclusion_totals["executive"]["Total"] == 920000
            and exclusion_totals["executive"]["Savings"] == 920000
            and exclusion_totals["executive"]["Avoidance"] == 0
            and exclusion_totals["executive"]["Realized"] == 460000
            and exclusion_totals["rollup"]["Total"] == 920000
            and exclusion_totals["rollup"]["Realized"] == 460000
            and exclusion_totals["rollupCount"] == 2
            and exclusion_totals["rollupExcluded"] == 1
            and exclusion_totals["excludedInRollup"] is False
            and "$450K" in exclusion_totals["excludedLabel"]
            and exclusion_totals["excludedVisible"] is True,
            "Excluded values are omitted from every financial aggregate while the initiative remains visible and counted.",
            f"Excluded initiative totals or visibility were wrong: {exclusion_totals}",
        )
        with page.expect_download() as dl_info:
            page.click("#pptBtn")
        exclusion_download = dl_info.value
        exclusion_ppt = ARTIFACTS / "downloads" / exclusion_download.suggested_filename
        exclusion_download.save_as(exclusion_ppt)
        with zipfile.ZipFile(exclusion_ppt) as zf:
            exclusion_slide_names = sorted(
                (name for name in zf.namelist() if name.startswith("ppt/slides/slide") and name.endswith(".xml")),
                key=lambda name: int(Path(name).stem.replace("slide", "")),
            )
            exclusion_slide_xmls = [zf.read(name).decode("utf-8", "ignore") for name in exclusion_slide_names]
        exclusion_boxes = [ppt_text_boxes(xml, "") for xml in exclusion_slide_xmls]
        exclusion_exec = next(xml for xml, boxes in zip(exclusion_slide_xmls, exclusion_boxes)
                              if any(box["object_name"] == "executive-bar-track" for box in boxes))
        # The rollup slide is a timing view without dollars (audit F1.8); the Bridge carries the aggregate value.
        exclusion_rollup = "\n".join(
            xml for xml, boxes in zip(exclusion_slide_xmls, exclusion_boxes)
            if any(box["object_name"].startswith("bridge-value:") for box in boxes)
        )
        exclusion_projection = "\n".join(
            xml for xml, boxes in zip(exclusion_slide_xmls, exclusion_boxes)
            if any(box["object_name"].startswith("projection-label:") for box in boxes)
        )
        exclusion_contribution = "\n".join(
            xml for xml, boxes in zip(exclusion_slide_xmls, exclusion_boxes)
            if any(box["object_name"].startswith("contribution-dollar:") for box in boxes)
        )
        exclusion_pillar = "\n".join(
            xml for xml, boxes in zip(exclusion_slide_xmls, exclusion_boxes)
            if any(box["object_name"] == "initiative-label:i2" for box in boxes)
        )
        exclusion_extents = pptx_negative_extents(exclusion_ppt)
        runner.check(
            "EXPORT-016",
            "$920K" in exclusion_exec
            and "$920K" in exclusion_rollup
            and "$920K" in exclusion_projection
            and "$920K" in exclusion_contribution
            and "$1.4M" not in exclusion_exec
            and "$1.4M" not in exclusion_rollup
            and "$1.4M" not in exclusion_projection
            and "$1.4M" not in exclusion_contribution
            and "Carrier Contract Risk" in exclusion_pillar
            and "$450K" in exclusion_pillar
            and not exclusion_extents,
            "PowerPoint totals omit excluded value while its initiative remains on the pillar roadmap.",
            f"PowerPoint exclusion handling was incorrect; extents={exclusion_extents[:3]}",
        )
        ctx.close()

        # Roadmap rendering, totals, tooltip, drag, resize, and status visuals.
        ctx, page = new_context(browser, seed_state())
        page.click("#segRoad")
        page.wait_for_selector("#tlSvg")
        financial_layout_grouped = page.evaluate("""() =>
          document.querySelector('#savingsTotal')?.closest('.impact-stack')?.dataset.impact === 'savings'
          && document.querySelector('#realizedSavingsTotal')?.closest('.impact-stack')?.dataset.impact === 'savings'
          && document.querySelector('#avoidanceTotal')?.closest('.impact-stack')?.dataset.impact === 'avoidance'
          && document.querySelector('#realizedAvoidanceTotal')?.closest('.impact-stack')?.dataset.impact === 'avoidance'
          && getComputedStyle(document.querySelector('.impact-stack')).display === 'grid'
        """)
        runner.check(
            ["ROAD-002", "ROAD-003", "ROAD-004", "ROAD-005", "ROAD-012", "ROAD-013", "ROAD-014"],
            "3 initiatives" in text(page, "#roadMeta")
            and "0 undated" in text(page, "#roadMeta")
            and "As of" in text(page, "#roadMeta")
            and text(page, "#realizedSavingsTotal") == "$460K"
            and text(page, "#savingsTotal") == "$920K"
            and text(page, "#realizedAvoidanceTotal") == "$360K"
            and text(page, "#avoidanceTotal") == "$450K"
            and financial_layout_grouped
            and "Foam Cup Damage" in text(page, "#tlSvg")
            and "$920K" in text(page, "#tlSvg")
            and "Savings $920K · Avoidance $450K · Realized $820K" in text(page, "#tlSvg")
            and "AS OF" in text(page, "#tlSvg"),
            "Roadmap renders counts, grouped realized financial totals, per-pillar totals, fiscal/quarter layout, reporting-date marker, lanes, item labels, and money labels.",
            "Roadmap rendering, metadata, grouped realized financial totals, per-pillar totals, totals, or money labels were wrong.",
        )
        not_started_fill = page.locator(".bar-grab[data-id='i3'][data-kind='move']").get_attribute("fill")
        runner.check(
            "ROAD-011",
            # Owner-approved in 1.7.0: marks use the value-type colour everywhere; status is a labelled pill (was black Not Started bars).
            not_started_fill == "#188038"
            and page.locator("#tlSvg .tl-item[data-item='i3'] .status-pill[data-status='Not Started'] text").text_content() == "Not Started"
            and "Status pill" in text(page, ".legend")
            and "Realized" in text(page, ".legend")
            and "At risk / Blocked" in text(page, ".legend"),
            "Not Started items keep their Savings/Avoidance colour, carry a 'Not Started' pill, and the legend explains both.",
            f"Not Started roadmap styling was wrong; observed fill {not_started_fill}.",
        )
        page.locator("[data-id='i1']").first.hover()
        runner.check(
            "ROAD-006",
            page.locator("#tip").is_visible()
            and "Foam Cup Damage" in text(page, "#tip")
            and "$920,000" in text(page, "#tip")
            and "B. Berry" in text(page, "#tip"),
            "Roadmap tooltip shows item metadata, full money, status, and owner.",
            "Roadmap tooltip did not show expected metadata.",
        )
        before_collapse_h = float(page.locator("#tlSvg").get_attribute("height"))
        page.locator(".pillar-toggle[data-pillar='p1']").click(force=True)
        wait_autosave(page)
        collapsed_text = text(page, "#tlSvg")
        collapsed_h = float(page.locator("#tlSvg").get_attribute("height"))
        collapsed_saved = page.evaluate("JSON.parse(localStorage.getItem('roadmapStudio.v1')).collapsedPillars.p1 === true")
        collapsed_ok = (
            page.locator(".pillar-toggle[data-pillar='p1']").get_attribute("data-collapsed") == "true"
            and "PRODUCT REQUIREMENTS" in collapsed_text
            and "Foam Cup Damage" not in collapsed_text
            and "Savings $920K · Avoidance $450K · Realized $820K" not in collapsed_text
            and collapsed_h < before_collapse_h
            and collapsed_saved
        )
        page.locator(".pillar-toggle[data-pillar='p1']").click(force=True)
        expanded_text = text(page, "#tlSvg")
        expanded_ok = (
            page.locator(".pillar-toggle[data-pillar='p1']").get_attribute("data-collapsed") == "false"
            and "Foam Cup Damage" in expanded_text
            and "Savings $920K · Avoidance $450K · Realized $820K" in expanded_text
        )
        runner.check(
            "ROAD-010",
            collapsed_ok and expanded_ok,
            "Roadmap pillar bands collapse, persist collapsed state, and expand back to show hidden lanes.",
            "Roadmap pillar collapse/expand behavior failed.",
        )
        page.locator("#tlSvg").evaluate("el => el.getBoundingClientRect().width")
        before_start = page.evaluate("S.items.find(i => i.id === 'i1').start.toISOString().slice(0,10)")
        box = page.locator(".bar-grab[data-id='i1'][data-kind='move']").bounding_box()
        if box:
            page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
            page.mouse.down()
            page.mouse.move(box["x"] + box["width"] / 2 + 70, box["y"] + box["height"] / 2)
            page.mouse.up()
        after_start = page.evaluate("S.items.find(i => i.id === 'i1').start.toISOString().slice(0,10)")
        runner.check(
            "ROAD-007",
            bool(box) and before_start != after_start,
            "Dragging a roadmap item moves its dates.",
            "Dragging a roadmap item did not change its start date.",
        )
        before_end = page.evaluate("S.items.find(i => i.id === 'i1').end.toISOString().slice(0,10)")
        edge = page.locator(".edge[data-id='i1'][data-kind='end']").bounding_box()
        if edge:
            page.mouse.move(edge["x"] + edge["width"] / 2, edge["y"] + edge["height"] / 2)
            page.mouse.down()
            page.mouse.move(edge["x"] + edge["width"] / 2 + 70, edge["y"] + edge["height"] / 2)
            page.mouse.up()
        after_end = page.evaluate("S.items.find(i => i.id === 'i1').end.toISOString().slice(0,10)")
        runner.check(
            "ROAD-008",
            bool(edge) and before_end != after_end,
            "Dragging an end edge changes the item end date.",
            "Dragging an end edge did not change the item end date.",
        )
        before_width = page.locator("#tlSvg").get_attribute("width")
        page.set_viewport_size({"width": 900, "height": 800})
        page.wait_for_timeout(200)
        after_width = page.locator("#tlSvg").get_attribute("width")
        runner.check(
            "ROAD-009",
            before_width != after_width,
            "Roadmap rerenders with different SVG width after viewport resize.",
            "Roadmap SVG width did not change after viewport resize.",
        )
        page.evaluate("S.structure=[]; renderTimeline();")
        runner.check(
            "ROAD-001",
            "Add a pillar in the Structure tab to begin." in text(page, "#tlBox"),
            "Empty structure timeline fallback message renders.",
            "Empty structure fallback message did not render.",
        )
        ctx.close()

        ctx, page = new_context(browser, seed_state())
        page.click("#segRoad")
        inside_label = page.evaluate("""() => {
          const it=S.items.find(item=>item.id==='i1');
          it.name='Foil and Cookie Optimization Initiative';it.start=utc(2026,0,1);it.end=utc(2026,1,15);it.value=99000000;renderTimeline();
          const label=document.querySelector('.bar-label[data-id="i1"]'),bar=document.querySelector('.bar-grab[data-id="i1"]');
          if(!label||!bar)return null;const text=label.textContent,barWidth=Number(bar.getAttribute('width'));
          return{placement:label.dataset.placement,text,full:label.dataset.fullLabel,barWidth,estimatedWidth:text.length*6.8,
            x:Number(label.getAttribute('x')),barX:Number(bar.getAttribute('x'))};
        }""")
        page.locator(".bar-grab[data-id='i1']").hover()
        runner.check(
            "ROAD-015",
            isinstance(inside_label, dict)
            and inside_label.get("text") != inside_label.get("full")
            and "…" in inside_label.get("text", "")
            and inside_label.get("estimatedWidth", 9999) <= inside_label.get("barWidth", 0) - 12
            and inside_label.get("x", 0) > inside_label.get("barX", 0)
            and "Foil and Cookie Optimization Initiative" in maybe_text(page, "#tip")
            and "$99,000,000" in maybe_text(page, "#tip"),
            "Short ranged initiatives keep a concise label inside the bar while the tooltip preserves full detail.",
            f"Roadmap label escaped its bar or lost full hover detail: {inside_label}",
        )
        ctx.close()

        ctx, page = new_context(browser, seed_state())
        nav_layout = page.evaluate("""() => {const toolbar=document.querySelector('.toolbar'),tabs=document.querySelector('.seg'),brand=document.querySelector('.brand');
          const tr=toolbar.getBoundingClientRect(),sr=tabs.getBoundingClientRect(),br=brand.getBoundingClientRect();
          return{height:tr.height,tabsTop:sr.top,brandBottom:br.bottom,tabCount:tabs.querySelectorAll('button').length};}""")
        page.set_viewport_size({"width": 390, "height": 844})
        mobile_nav = page.evaluate("""() => ({height:document.querySelector('.toolbar').getBoundingClientRect().height,
          scrollable:document.querySelector('.toolbar').scrollWidth>document.querySelector('.toolbar').clientWidth})""")
        runner.check(
            "NAV-002",
            nav_layout.get("height", 0) >= 90
            and nav_layout.get("tabsTop", 0) >= nav_layout.get("brandBottom", 999)
            and nav_layout.get("tabCount") == 8
            and mobile_nav == {"height": 54, "scrollable": True},
            "Desktop view tabs occupy a full-width second row while mobile retains the compact horizontal toolbar.",
            f"Sub-tab layout was not responsive as specified: desktop={nav_layout}, mobile={mobile_nav}",
        )
        ctx.close()

        ctx, page = new_context(browser, seed_state())
        page.click("#segRoad")
        page.evaluate("""() => {
          S.items = [
            {id:'r1', pillarId:'p1', wsId:'w1', name:'Sourcing A', start:utc(2026,0,1), end:utc(2026,2,31), valueType:'Savings', value:97000000, realizedPct:50, milestone:false, status:'On Track', owner:''},
            {id:'r2', pillarId:'p1', wsId:'w1', name:'Sourcing B', start:utc(2026,3,1), end:utc(2026,5,30), valueType:'Savings', value:65000000, realizedPct:25, milestone:false, status:'On Track', owner:''},
            {id:'r3', pillarId:'p1', wsId:'w2', name:'Avoidance C', start:utc(2026,6,1), end:utc(2026,8,30), valueType:'Avoidance', value:100000000, realizedPct:100, milestone:false, status:'On Track', owner:''}
          ];
          renderAll();
        }""")
        runner.check(
            ["ROAD-012", "ROAD-013"],
            text(page, "#realizedSavingsTotal") == "$64.8M"
            and text(page, "#savingsTotal") == "$162M"
            and text(page, "#realizedAvoidanceTotal") == "$100M"
            and text(page, "#avoidanceTotal") == "$100M",
            "Realized financial totals sum their own value types precisely and ignore the other value type.",
            "Realized financial total multi-row calculation or precision was wrong.",
        )
        ctx.close()

        # Fiscal year selector.
        ctx, page = new_context(browser, seed_state())
        page.click("#segRoad")
        before_fy = text(page, "#tlSvg")
        page.select_option("#fySelect", "0")
        after_fy = text(page, "#tlSvg")
        runner.check(
            "FY-001",
            before_fy != after_fy and page.locator("#fySelect").input_value() == "0",
            "Fiscal year selector updates the selected month and rerenders quarter/FY labels.",
            "Fiscal year selector did not change the timeline labels.",
        )
        ctx.close()

        # Projected savings tab and calculations.
        ctx, page = new_context(browser, projection_state())
        tabs = visible_texts(page, ".seg button")
        has_projection_tab = page.locator("#segProj").count() == 1
        if has_projection_tab:
            page.click("#segProj")
        projection_visible = has_projection_tab and page.locator("#projStage").is_visible()
        default_projection_date = page.locator("#projectionEndDate").input_value() if page.locator("#projectionEndDate").count() else ""
        default_savings = maybe_text(page, "#projSavings")
        default_avoidance = maybe_text(page, "#projAvoidance")
        default_combined = maybe_text(page, "#projCombined")
        runner.check(
            "PROJ-001",
            tabs == TAB_ORDER
            and projection_visible
            and page.locator("#segProj.on").count() == 1
            and not page.locator("#roadStage").is_visible()
            and not page.locator("#gridStage").is_visible(),
            "Projection tab renders in report order and displays only the projection stage.",
            "Projection tab was missing, out of order, or did not display the projection stage.",
        )
        if page.locator("#projectionEndDate").count():
            page.locator("#projectionEndDate").fill("2026-02-15")
            page.locator("#projectionEndDate").dispatch_event("change")
        selected_projection_date = page.locator("#projectionEndDate").input_value() if page.locator("#projectionEndDate").count() else ""
        selected_projection_savings = maybe_text(page, "#projSavings")
        if page.locator("#projectionEndDate").count():
            page.locator("#projectionEndDate").fill("2025-12-15")
            page.locator("#projectionEndDate").dispatch_event("change")
        before_all_projection_ok = (
            page.locator("#projectionSvg").count() == 1
            and maybe_text(page, "#projSavings") == "$0"
            and maybe_text(page, "#projAvoidance") == "$0"
            and maybe_text(page, "#projCombined") == "$0"
        )
        runner.check(
            "PROJ-002",
            default_projection_date == "2026-03-01"
            and selected_projection_date == "2026-02-15"
            and selected_projection_savings == "$51K"
            and before_all_projection_ok,
            "Projection end date defaults to the latest valid initiative date, can be changed by the user, and still renders zero values before all initiatives.",
            "Projection end date did not default or rerender correctly.",
        )
        runner.check(
            "PROJ-003",
            default_savings == "$51K"
            and page.locator("#projectionSvg [data-series='savings']").count() == 1,
            "Savings-only projection sums only Savings initiatives.",
            "Savings-only projection included wrong values or did not render its trajectory.",
        )
        runner.check(
            "PROJ-004",
            default_avoidance == "$70K"
            and default_combined == "$121K"
            and page.locator("#projectionSvg [data-series='combined']").count() == 1,
            "Savings + Avoidance projection includes both Savings and Avoidance initiatives.",
            "Combined projection did not include the expected savings and avoidance values.",
        )
        if page.locator("#projectionEndDate").count():
            page.locator("#projectionEndDate").fill("2026-02-14")
            page.locator("#projectionEndDate").dispatch_event("change")
        savings_before_milestone = maybe_text(page, "#projSavings")
        if page.locator("#projectionEndDate").count():
            page.locator("#projectionEndDate").fill("2026-02-15")
            page.locator("#projectionEndDate").dispatch_event("change")
        savings_on_milestone = maybe_text(page, "#projSavings")
        runner.check(
            "PROJ-005",
            savings_before_milestone == "$31K" and savings_on_milestone == "$51K",
            "Milestone values contribute their full value on the milestone date.",
            "Milestone values did not accrue on the expected date.",
        )
        if page.locator("#projectionEndDate").count():
            page.locator("#projectionEndDate").fill("2026-01-16")
            page.locator("#projectionEndDate").dispatch_event("change")
        runner.check(
            "PROJ-006",
            maybe_text(page, "#projSavings") == "$15.5K"
            and maybe_text(page, "#projAvoidance") == "$0"
            and maybe_text(page, "#projCombined") == "$15.5K",
            "Ranged values accrue linearly over the initiative duration.",
            "Ranged values did not accrue linearly at the midpoint date.",
        )
        ctx.close()

        ctx, page = new_context(browser)
        page.click("#btnBlank")
        if page.locator("#segProj").count():
            page.click("#segProj")
        runner.check(
            "PROJ-007",
            "No dated financial initiatives" in maybe_text(page, "#projectionEmpty")
            and maybe_text(page, "#projSavings") == "$0"
            and maybe_text(page, "#projAvoidance") == "$0"
            and maybe_text(page, "#projCombined") == "$0",
            "Projection tab shows a helpful empty state and zero summaries when no dated financial initiatives exist.",
            "Projection empty state or zero summaries were missing.",
        )
        ctx.close()

        ctx, page = new_context(browser, projection_state())
        page.click("#segProj")
        headline_ok = (
            maybe_text(page, "#projectionHeadline") == "$121K projected by Mar 1, 2026"
            and "$51K Savings" in maybe_text(page, "#projectionSubhead")
            and "$70K Avoidance" in maybe_text(page, "#projectionSubhead")
        )
        runner.check(
            "PROJ-008",
            headline_ok,
            "Projection headline leads with the selected-date combined total and Savings/Avoidance subhead.",
            "Projection executive headline or subhead was missing or incorrect.",
        )
        if page.locator("#projectionTarget").count():
            page.locator("#projectionTarget").fill("$100,000")
            page.locator("#projectionTarget").dispatch_event("change")
        target_ok = (
            page.locator("#projectionTargetLine").count() == 1
            and page.locator("#projectionTarget").input_value() == "$100,000"
            and maybe_text(page, "#projectionTargetStatus").startswith(page.evaluate("goalHeadline()"))
            and "of goal" in maybe_text(page, "#projectionTargetStatus")
        )
        runner.check(
            "PROJ-009",
            target_ok,
            "Projection goal input renders a goal line and a status on the shared goal basis.",
            "Projection target input, target line, or target status failed.",
        )
        realized_default = (
            page.locator("#projectionRealizedToggle").count() == 1
            and page.locator("#projectionRealizedToggle").is_checked()
            and page.locator("#projectionSvg [data-series='realized']").count() == 1
            and maybe_text(page, "#projectionRealizedValue") == "$70.5K"
        )
        if page.locator("#projectionRealizedToggle").count():
            page.locator("#projectionRealizedToggle").uncheck()
        realized_removed = page.locator("#projectionSvg [data-series='realized']").count() == 0
        runner.check(
            "PROJ-010",
            realized_default and realized_removed,
            "Projection realized toggle renders and hides the realized trajectory.",
            "Projection realized overlay toggle did not behave as expected.",
        )
        drivers = visible_texts(page, "#projectionDrivers .driver-row")
        runner.check(
            "PROJ-011",
            len(drivers) >= 3
            and "Milestone Avoidance" in drivers[0]
            and "$40K" in drivers[0]
            and "Linear Savings" in " ".join(drivers),
            "Projection top drivers rank the leading initiatives by selected-date contribution.",
            f"Projection top drivers were missing or wrong: {drivers}",
        )
        default_inspect = maybe_text(page, "#projectionInspect")
        if page.locator("#projectionSvg").count():
            page.evaluate(
                """() => {
                    const svg = document.querySelector('#projectionSvg');
                    const r = svg.getBoundingClientRect();
                    svg.dispatchEvent(new MouseEvent('mousemove', {
                        clientX: r.left + 1,
                        clientY: r.top + r.height / 2,
                        bubbles: true
                    }));
                }"""
            )
        hover_inspect = maybe_text(page, "#projectionInspect")
        runner.check(
            "PROJ-012",
            "Mar 1, 2026" in default_inspect
            and "Jan 1, 2026" in hover_inspect
            and "$0" in hover_inspect
            and "contributing" in hover_inspect,
            "Projection chart hover updates the date-level inspection readout.",
            "Projection chart inspection did not update on hover.",
        )
        runner.check(
            "PROJ-013",
            page.locator("#projectionSvg [data-series='avoidance-band']").count() == 1
            and "Avoidance lift" in maybe_text(page, ".projection-legend"),
            "Projection chart renders a soft Avoidance lift band between Savings-only and combined trajectories.",
            "Projection chart did not render the Avoidance lift band or legend label.",
        )
        ctx.close()

        # Stacked bar chart tab and pillar concentration calculations.
        ctx, page = new_context(browser, stacked_chart_state())
        tabs = visible_texts(page, ".seg button")
        has_stack_tab = page.locator("#segStack").count() == 1
        if has_stack_tab:
            page.click("#segStack")
        stack_visible = has_stack_tab and page.locator("#stackStage").is_visible()
        stack_stage_text = maybe_text(page, "#stackStage")
        runner.check(
            "STACK-001",
            tabs == TAB_ORDER
            and stack_visible
            and page.locator("#segStack.on").count() == 1
            and not page.locator("#projStage").is_visible()
            and not page.locator("#roadStage").is_visible(),
            "Pillar Contribution tab renders after Projection and displays only its stage.",
            "Pillar Contribution tab was missing, out of order, or did not display its stage.",
        )
        runner.check(
            "STACK-002",
            maybe_text(page, "#stackSavingsTotal") == "$1M"
            and page.locator("#stackSavingsSvg [data-series='savings'][data-pillar='p1']").count() == 1
            and page.locator("#stackSavingsSvg [data-series='savings'][data-pillar='p2']").count() == 1
            and page.locator("#stackSavingsSvg [data-series='savings'][data-pillar='p3']").count() == 1
            and "Product Requirements" in stack_stage_text
            and "$600K" in stack_stage_text
            and "60%" in stack_stage_text
            and "$300K" in stack_stage_text
            and "30%" in stack_stage_text
            and "$100K" in stack_stage_text
            and "10%" in stack_stage_text,
            "Savings-only stacked bar calculates each pillar share of total Savings.",
            "Savings-only stacked bar totals, segments, or percentages were wrong.",
        )
        runner.check(
            "STACK-003",
            maybe_text(page, "#stackCombinedTotal") == "$1.5M"
            and page.locator("#stackCombinedSvg [data-series='combined'][data-pillar='p1']").count() == 1
            and page.locator("#stackCombinedSvg [data-series='combined'][data-pillar='p2']").count() == 1
            and page.locator("#stackCombinedSvg [data-series='combined'][data-pillar='p3']").count() == 1
            and "$1M" in stack_stage_text
            and "66.7%" in stack_stage_text
            and "20%" in stack_stage_text
            and "13.3%" in stack_stage_text,
            "Savings + Avoidance stacked bar calculates each pillar share of total combined impact.",
            "Savings + Avoidance stacked bar totals, segments, or percentages were wrong.",
        )
        ctx.close()

        ctx, page = new_context(browser)
        page.click("#btnBlank")
        if page.locator("#segStack").count():
            page.click("#segStack")
        runner.check(
            "STACK-004",
            "No financial values" in maybe_text(page, "#stackEmpty"),
            "Stacked bar tab shows a useful empty state when there are no positive financial values.",
            "Stacked bar empty state was missing.",
        )
        ctx.close()

        # Executive summary: one reconciled dollar tracker toward the portfolio goal.
        ctx, page = new_context(browser, portfolio_rollup_state())
        tabs = visible_texts(page, ".seg button")
        has_exec_tab = page.locator("#segExec").count() == 1
        if has_exec_tab:
            page.click("#segExec")
        runner.check(
            "EXEC-001",
            tabs == TAB_ORDER
            and has_exec_tab
            and page.locator("#segExec.on").count() == 1
            and page.locator("#execStage").is_visible()
            and not page.locator("#roadStage").is_visible()
            and not page.locator("#rollupStage").is_visible(),
            "Executive Summary renders immediately before Portfolio Rollup and displays only the executive stage.",
            "Executive Summary was missing, out of order, or did not isolate its stage.",
        )
        segment_values = (
            page.locator("#execTrackerSvg .exec-segment").evaluate_all(
                "els => els.map(el => Number(el.dataset.value || 0))"
            )
            if page.locator("#execTrackerSvg").count() else []
        )
        runner.check(
            "EXEC-002",
            maybe_text(page, "#execTotal") == "$300M"
            and maybe_text(page, "#execApproved") == "$220M"
            and maybe_text(page, "#execProposed") == "$80M"
            and maybe_text(page, "#execRealized") == "$180M"
            and len(segment_values) == 6
            and sum(segment_values) == 300000000
            and attr(page, "#execTrackerSvg .exec-segment[data-stage='realized'][data-type='Savings']", "data-value") == "60000000"
            and attr(page, "#execTrackerSvg .exec-segment[data-stage='realized'][data-type='Avoidance']", "data-value") == "120000000"
            and attr(page, "#execTrackerSvg .exec-segment[data-stage='approved'][data-type='Savings']", "data-value") == "60000000"
            and attr(page, "#execTrackerSvg .exec-segment[data-stage='proposed'][data-type='Avoidance']", "data-value") == "60000000",
            "Executive tracker reconciles all six non-overlapping Savings/Avoidance segments exactly to Total Portfolio.",
            f"Executive tracker double-counted or misclassified value: segments={segment_values}",
        )
        initial_goal = page.locator("#execGoalInput").input_value() if page.locator("#execGoalInput").count() else ""
        initial_axis_text = maybe_text(page, "#execTrackerSvg")
        if page.locator("#execGoalInput").count():
            page.locator("#execGoalInput").fill("$250M")
            page.locator("#execGoalInput").dispatch_event("change")
        runner.check(
            "EXEC-003",
            initial_goal == ""
            and "$0" in initial_axis_text
            and "$1B" not in initial_axis_text
            and "2026" not in initial_axis_text
            and page.locator("#execGoalMarker[data-goal='250000000']").count() == 1
            and "exceeds the $250M goal" in maybe_text(page, "#execHeadline")
            and page.evaluate("S.projectionTarget") == 250000000,
            "Executive tracker uses a dollar axis, starts with no goal set, and updates the shared goal and headline when edited.",
            "Executive goal marker, dollar axis, shared target, or gap headline was incorrect.",
        )
        ctx.close()

        ctx, page = new_context(browser)
        page.click("#btnBlank")
        if page.locator("#segExec").count():
            page.click("#segExec")
        runner.check(
            "EXEC-004",
            "No portfolio value yet" in maybe_text(page, "#execEmpty")
            and maybe_text(page, "#execTotal") == "$0"
            and maybe_text(page, "#execApproved") == "$0"
            and maybe_text(page, "#execProposed") == "$0"
            and maybe_text(page, "#execRealized") == "$0",
            "Executive Summary shows zero metrics and a useful empty state when no financial values exist.",
            "Executive Summary empty state or zero metrics were missing.",
        )
        ctx.close()

        # Portfolio rollup: derived approval, pillar totals, multi-year spans, and realized progress.
        ctx, page = new_context(browser, portfolio_rollup_state())
        tabs = visible_texts(page, ".seg button")
        has_rollup_tab = page.locator("#segRollup").count() == 1
        if has_rollup_tab:
            page.click("#segRollup")
        runner.check(
            "ROLLUP-001",
            tabs == TAB_ORDER
            and has_rollup_tab
            and page.locator("#segRollup.on").count() == 1
            and page.locator("#rollupStage").is_visible()
            and not page.locator("#roadStage").is_visible()
            and not page.locator("#projStage").is_visible(),
            "Portfolio Rollup tab renders immediately after Roadmap and displays only the rollup stage.",
            "Portfolio Rollup tab was missing, out of order, or did not isolate its stage.",
        )
        runner.check(
            "ROLLUP-003",
            maybe_text(page, "#rollupTotal") == "$300M"
            and maybe_text(page, "#rollupApproved") == "$220M"
            and maybe_text(page, "#rollupProposed") == "$80M"
            and maybe_text(page, "#rollupRealized") == "$180M"
            and "1 Active · $120M" in maybe_text(page, ".rollup-pillar[data-pillar='p1']")
            and "1 Proposed · $80M" in maybe_text(page, ".rollup-pillar[data-pillar='p1']")
            and "Savings" in maybe_text(page, "#rollupStage")
            and "Avoidance" in maybe_text(page, "#rollupStage"),
            "Portfolio and pillar rollup totals include both Savings and Avoidance by approval state.",
            "Portfolio or pillar approval totals were missing or incorrect.",
        )
        runner.check(
            "ROLLUP-004",
            page.locator("#rollupSvg .rollup-bar[data-pillar='p1'][data-approval='Approved'][data-count='1'][data-start-year='2026'][data-end-year='2028']").count() == 1
            and page.locator("#rollupSvg .rollup-bar[data-pillar='p1'][data-approval='Proposed'][data-count='1'][data-start-year='2027'][data-end-year='2029']").count() == 1
            and page.locator("#rollupSvg .rollup-bar[data-pillar='p2'][data-approval='Approved'][data-count='1'][data-start-year='2026'][data-end-year='2030']").count() == 1,
            "Aggregate approval bars span the earliest start through latest end in each pillar bucket.",
            "One or more aggregate approval bars used the wrong count or multi-year span.",
        )
        runner.check(
            "ROLLUP-005",
            page.locator("#rollupSvg .rollup-realized[data-pillar='p1'][data-approval='Approved'][data-realized-pct='50']").count() == 1
            and page.locator("#rollupSvg .rollup-realized[data-pillar='p1'][data-approval='Proposed'][data-realized-pct='25']").count() == 1
            and page.locator("#rollupSvg .rollup-realized[data-pillar='p2'][data-approval='Approved'][data-realized-pct='100']").count() == 1,
            "Aggregate bars layer the correct realized share of pillar approval value.",
            "Aggregate realized progress layers were missing or used the wrong percentages.",
        )
        rollup_visible_text = " ".join(page.locator("#rollupSvg text").evaluate_all("els => els.map(el => el.textContent || '')"))
        runner.check(
            "ROLLUP-006",
            page.locator("#rollupSvg .rollup-bar").count() == 3
            and page.locator("#rollupSvg .rollup-bar[data-pillar='p1'][data-approval='Approved']").count() == 1
            and page.locator("#rollupSvg .rollup-bar[data-pillar='p1'][data-approval='Proposed']").count() == 1
            and "Packaging redesign" not in rollup_visible_text
            and "Freight exposure" not in rollup_visible_text
            and "1 initiative · $100M · Savings $0 · Avoidance $100M" in rollup_visible_text,
            "Portfolio Rollup renders one aggregate bar per non-empty pillar approval bucket without initiative-level labels.",
            "Portfolio Rollup still showed initiative-level marks or omitted the aggregate financial label.",
        )
        page.click("#segData")
        approval_selects_exist = (
            page.locator("tr[data-id='ru1'] select[data-f='approval']").count() == 1
            and page.locator("tr[data-id='ru2'] select[data-f='approval']").count() == 1
        )
        initial_approval = (
            page.locator("tr[data-id='ru1'] select[data-f='approval']").input_value()
            if approval_selects_exist else ""
        )
        initial_proposal = (
            page.locator("tr[data-id='ru2'] select[data-f='approval']").input_value()
            if approval_selects_exist else ""
        )
        if approval_selects_exist:
            page.select_option("tr[data-id='ru1'] select[data-f='approval']", "Proposed")
            page.select_option("tr[data-id='ru2'] select[data-f='approval']", "Approved")
            wait_autosave(page)
        persisted_approval = page.evaluate("""() => {
          const saved=JSON.parse(localStorage.getItem('roadmapStudio.v1')||'{}');
          return Object.fromEntries((saved.items||[]).map(it=>[it.id,it.approval]));
        }""")
        page.click("#segRollup")
        runner.check(
            "ROLLUP-002",
            approval_selects_exist
            and initial_approval == "Approved"
            and initial_proposal == "Proposed"
            and persisted_approval.get("ru1") == "Proposed"
            and persisted_approval.get("ru2") == "Approved"
            and maybe_text(page, "#rollupApproved") == "$180M"
            and maybe_text(page, "#rollupProposed") == "$120M"
            and page.locator("#rollupSvg .rollup-bar[data-pillar='p1'][data-approval='Proposed'][data-count='1']").count() == 1
            and page.locator("#rollupSvg .rollup-bar[data-pillar='p1'][data-approval='Approved'][data-count='1']").count() == 1,
            "Approval is selectable, persists locally, and immediately updates rollup lanes and totals.",
            "Approval selection was unavailable, did not persist, or did not update the rollup.",
        )
        ctx.close()

        ctx, page = new_context(browser, narrow_portfolio_rollup_state())
        page.click("#segRollup")
        narrow_label = " ".join(page.locator("#rollupSvg text").evaluate_all("els => els.map(el => el.textContent || '')"))
        narrow_tooltip = maybe_text(page, "#rollupSvg .rollup-bar[data-count='3'] title")
        runner.check(
            "ROLLUP-007",
            page.locator("#rollupSvg .rollup-bar[data-count='3']").count() == 1
            and page.locator("#rollupSvg text[textLength], #rollupSvg text[lengthAdjust]").count() == 0
            and "3 · $0" in narrow_label
            and "3 initiatives · $0 · Savings $0 · Avoidance $0" not in narrow_label
            and "3 initiatives · $0 · Savings $0 · Avoidance $0" in narrow_tooltip,
            "Narrow aggregate bars use concise natural-width labels while preserving the full financial summary in the tooltip.",
            "A narrow aggregate bar compressed the full label or lost its complete tooltip details.",
        )
        ctx.close()

        # Project JSON save/open and invalid project.
        ctx, page = new_context(browser, seed_state())
        with page.expect_download() as dl_info:
            page.click("#saveBtn")
        save_download = dl_info.value
        save_path = ARTIFACTS / "downloads" / save_download.suggested_filename
        save_download.save_as(save_path)
        saved = json.loads(save_path.read_text())
        runner.check(
            "PROJECT-001",
            save_path.exists() and saved["fileName"] == "Seed roadmap" and len(saved["items"]) == 3,
            "Save downloads a JSON project file with serialized roadmap state.",
            "Save project JSON was missing or malformed.",
        )
        ctx.close()

        ctx, page = new_context(browser)
        page.set_input_files("#projIn", str(save_path))
        runner.check(
            "PROJECT-002",
            page.locator("#studio").is_visible() and page.locator(".pillar-name").first.input_value() == "Product Requirements",
            "Opening a valid project JSON restores the roadmap.",
            "Opening valid project JSON failed.",
        )
        ctx.close()

        invalid_path = ARTIFACTS / "invalid-project.json"
        invalid_path.write_text('{"structure":[]}')
        ctx, page = new_context(browser)
        page.set_input_files("#projIn", str(invalid_path))
        runner.check(
            "PROJECT-003",
            "valid Roadmap Studio project file" in text(page, "#err"),
            "Invalid project JSON is rejected with a visible error.",
            "Invalid project JSON did not show the expected error.",
        )
        ctx.close()

        # PNG export.
        ctx, page = new_context(browser)
        page.click("#btnBlank")
        dialog_seen = {"value": False, "message": ""}

        def on_dialog(dialog):
            dialog_seen["value"] = True
            dialog_seen["message"] = dialog.message
            dialog.accept()

        page.on("dialog", on_dialog)
        with page.expect_download() as outside_info:
            page.click("#pngBtn")
        runner.check(
            "EXPORT-003",
            not dialog_seen["value"] and outside_info.value.suggested_filename.endswith(".png") and " — Roadmap — " in outside_info.value.suggested_filename,
            "PNG from another tab renders the roadmap from current data without an alert.",
            "PNG outside Roadmap alerted or did not download a current roadmap image.",
        )
        ctx.close()

        ctx, page = new_context(browser, seed_state())
        page.click("#segRoad")
        page.wait_for_selector("#tlSvg")
        with page.expect_download() as dl_info:
            page.click("#pngBtn")
        png_download = dl_info.value
        png_path = ARTIFACTS / "downloads" / png_download.suggested_filename
        png_download.save_as(png_path)
        runner.check(
            "EXPORT-002",
            png_path.exists() and png_path.stat().st_size > 1000 and png_download.suggested_filename.startswith("Seed roadmap — Roadmap — ") and png_download.suggested_filename.endswith(".png"),
            "PNG export downloads a non-empty '<project> — Roadmap — <as-of>.png'.",
            "PNG export did not produce a valid roadmap PNG.",
        )

        with page.expect_download() as dl_info:
            page.click("#pptBtn")
        ppt_download = dl_info.value
        ppt_path = ARTIFACTS / "downloads" / ppt_download.suggested_filename
        ppt_download.save_as(ppt_path)
        with zipfile.ZipFile(ppt_path) as zf:
            slide_names = sorted(
                (name for name in zf.namelist() if name.startswith("ppt/slides/slide") and name.endswith(".xml")),
                key=lambda name: int(Path(name).stem.replace("slide", "")),
            )
            slide_xmls = [zf.read(name).decode("utf-8", "ignore") for name in slide_names]
            slide_xml = "\n".join(slide_xmls)
            notes_xml = "\n".join(
                zf.read(name).decode("utf-8", "ignore")
                for name in zf.namelist()
                if name.startswith("ppt/notesSlides/notesSlide") and name.endswith(".xml")
            )
        slide_boxes = [ppt_text_boxes(xml, "") for xml in slide_xmls]
        slide_texts = ["\n".join(box["text"] for box in boxes) for boxes in slide_boxes]
        executive_index = next(index for index, boxes in enumerate(slide_boxes) if any(box["object_name"] == "executive-bar-track" for box in boxes))
        executive_slide_xml = slide_xmls[executive_index]
        rollup_indexes = [index for index, boxes in enumerate(slide_boxes)
                          if any(box["object_name"] == "slide-title" and box["text"].startswith("Portfolio Rollup") for box in boxes)]
        projection_indexes = [index for index, boxes in enumerate(slide_boxes)
                              if any(box["object_name"].startswith("projection-label:") for box in boxes)]
        contribution_indexes = [index for index, boxes in enumerate(slide_boxes)
                                if any(box["object_name"].startswith("contribution-dollar:") for box in boxes)]
        roadmap_indexes = [index for index, boxes in enumerate(slide_boxes)
                           if any(box["object_name"].startswith("initiative-label:") for box in boxes)]
        rollup_slide_xml = "\n".join(slide_xmls[index] for index in rollup_indexes)
        projection_slide_xml = slide_xmls[projection_indexes[0]] if len(projection_indexes) == 1 else ""
        contribution_slide_xml = "\n".join(slide_xmls[index] for index in contribution_indexes)
        initiative_labels = [box for boxes in slide_boxes for box in boxes
                             if box["object_name"].startswith("initiative-label:")]
        repair_extents = pptx_negative_extents(ppt_path)
        runner.check(
            "EXPORT-004",
            ppt_path.exists()
            and ppt_path.stat().st_size > 1000
            and ppt_download.suggested_filename.endswith(".pptx")
            and {box["object_name"] for box in initiative_labels} >= {
                "initiative-label:i1", "initiative-label:i2", "initiative-label:i3"
            }
            and all(min(box["font_sizes"] or [0]) >= 14 for box in initiative_labels)
            and "Product Requirements" in slide_xml
            and "Vertical Integration" in slide_xml
            and "Foam Cup Damage" in slide_xml
            and "initiative-status:i1" in slide_xml
            and "initiative-value:i1" in slide_xml
            and "executive-segment:approved:Savings" in slide_xml
            and "Pill = status" in slide_xml
            and "REALIZED" in slide_xml
            and "FY2026" in slide_xml
            and "FY2027" in slide_xml,
            "PowerPoint export downloads a deck with readable pillar pages (status pill, value column) and fiscal years.",
            "PowerPoint export did not produce the expected pillar slides.",
        )
        runner.check(
            "EXPORT-006",
            len(rollup_indexes) >= 1
            and len(projection_indexes) == 1
            and len(contribution_indexes) >= 1
            and len(roadmap_indexes) >= 1
            and max(rollup_indexes) < projection_indexes[0] < min(contribution_indexes) <= max(contribution_indexes) < min(roadmap_indexes)
            and executive_index < min(rollup_indexes)
            and "Savings only" in projection_slide_xml
            and "Savings + Avoidance" in slide_xml
            and "<c:chart " in contribution_slide_xml
            and "Share" in contribution_slide_xml
            and "Product Requirements" in slide_xml,
            "PowerPoint export follows Title, Summary, Bridge, Rollup, Projection, Contribution, then Roadmaps.",
            "PowerPoint export did not follow the approved full-deck narrative order.",
        )
        rollup_boxes = [box for index in rollup_indexes for box in slide_boxes[index]]
        approval_boxes = [box for box in rollup_boxes if box["text"].startswith(("Active · ", "Proposed · "))]
        runner.check(
            "EXPORT-011",
            len(rollup_indexes) >= 1
            and {box["object_name"] for box in rollup_boxes} >= {"rollup-pillar:p1", "rollup-pillar:p2"}
            and all(min(box["font_sizes"] or [0]) >= 14 for box in rollup_boxes if box["object_name"].startswith("rollup-pillar:"))
            and approval_boxes
            and all(box["text_colors"] and all(ppt_neutral_color(color) for color in box["text_colors"])
                    for box in approval_boxes)
            and "Realized:" in notes_xml
            and "Active · 2" in rollup_slide_xml
            and "Foam Cup Damage" not in rollup_slide_xml
            and "Carrier Contract Risk" not in rollup_slide_xml,
            "PowerPoint includes an aggregate timing Rollup with neutral approval labels; realized context is in notes and on the Bridge.",
            "PowerPoint Portfolio Rollup slide was missing, misplaced, or incomplete.",
        )
        executive_boxes = ppt_text_boxes(executive_slide_xml, "")
        expected_goal_labels = {
            "executive-axis-label:0": "$0", "executive-axis-label:1": "$400K",
            "executive-axis-label:2": "$800K", "executive-axis-label:3": "$1.2M",
            "executive-axis-label:4": "$1.6M"
        }
        executive_goal_labels = {box["object_name"]: box["text"] for box in executive_boxes
                                 if box["object_name"].startswith(("executive-axis", "executive-goal", "executive-stretch")) and box["text"]}
        opportunity_headlines = [box for box in executive_boxes
                                 if "opportun" in box["text"].lower() and max(box["font_sizes"] or [0]) >= 26]
        runner.check(
            "EXPORT-013",
            opportunity_headlines
            and all("achiev" not in box["text"].lower() for box in opportunity_headlines)
            and "OPPORTUNITY" in executive_slide_xml.upper()
            and "REALIZED" in executive_slide_xml.upper()
            and "Active remaining" in executive_slide_xml
            and "Proposed remaining" in executive_slide_xml
            and "$1.37M" in executive_slide_xml
            and "No goal set" in executive_slide_xml
            and "$1B" not in executive_slide_xml
            and executive_goal_labels == expected_goal_labels
            and "Portfolio Rollup" in rollup_slide_xml,
            "PowerPoint opens with a title slide and a live Executive View; with no goal it states so instead of assuming one.",
            "PowerPoint Executive View was missing, out of order, or did not use the live financial story.",
        )
        runner.check(
            "EXPORT-007",
            "Savings only" in projection_slide_xml
            and "Savings + Avoidance" in projection_slide_xml
            and "<c:chart " in projection_slide_xml
            and "Expected" not in projection_slide_xml
            and "Annualized" not in projection_slide_xml
            and "Expected" in notes_xml
            and "Annualized" in notes_xml,
            "PowerPoint projection is a native, editable line chart with direct labels; run-rate metadata stays in notes.",
            "PowerPoint projection did not preserve the approved core chart and notes-only metadata.",
        )
        runner.check(
            "EXPORT-009",
            not repair_extents,
            "PowerPoint export avoids negative XML extents that trigger file repair.",
            f"PowerPoint export contains repair-prone negative XML extents: {repair_extents[:3]}",
        )
        runner.check(
            "EXPORT-008",
            "<c:chart " in contribution_slide_xml
            and {box["object_name"] for index in contribution_indexes for box in slide_boxes[index]} >= {
                "contribution-dollar:savings:p1", "contribution-share:savings:p1",
                "contribution-dollar:combined:p1", "contribution-share:combined:p1",
            }
            and not re.search(r"\$[^<]*(?:·|\|)[^<]*%", contribution_slide_xml),
            "PowerPoint contribution uses native value bars and separate dollar and share columns.",
            "PowerPoint contribution did not preserve normalized composition or separate table columns.",
        )

        page.evaluate(
            """state => {
                deserializeInto(state);
                enterStudio();
                setTab('rollup');
            }""",
            ppt_portfolio_rollup_stage_state(),
        )
        with page.expect_download() as dl_info:
            page.click("#pptBtn")
        stage_download = dl_info.value
        stage_path = ARTIFACTS / "downloads" / stage_download.suggested_filename
        stage_download.save_as(stage_path)
        with zipfile.ZipFile(stage_path) as zf:
            stage_slide_names = sorted(
                (name for name in zf.namelist() if name.startswith("ppt/slides/slide") and name.endswith(".xml")),
                key=lambda name: int(Path(name).stem.replace("slide", "")),
            )
            stage_slide_xmls = [zf.read(name).decode("utf-8", "ignore") for name in stage_slide_names]
        stage_slide_boxes = [ppt_text_boxes(xml, "") for xml in stage_slide_xmls]
        stage_exec_index = next(index for index, boxes in enumerate(stage_slide_boxes) if any(box["object_name"] == "executive-bar-track" for box in boxes))
        stage_exec_xml = stage_slide_xmls[stage_exec_index]
        stage_rollup_indexes = [index for index, boxes in enumerate(stage_slide_boxes)
                                if any(box["object_name"] == "slide-title" and box["text"].startswith("Portfolio Rollup") for box in boxes)]
        stage_rollup_xml = "\n".join(stage_slide_xmls[index] for index in stage_rollup_indexes)
        stage_rollup_boxes = [box for index in stage_rollup_indexes for box in stage_slide_boxes[index]]
        pillar_boxes = [box for box in stage_rollup_boxes if box["object_name"].startswith("rollup-pillar:")]
        title_boxes = [box for box in stage_rollup_boxes
                       if box["object_name"] == "slide-title" and box["text"].startswith("Portfolio Rollup")]
        stage_repair_extents = pptx_negative_extents(stage_path)
        stage_exec_titles = [box for box in ppt_text_boxes(stage_exec_xml, "")
                             if "opportun" in box["text"].lower() and max(box["font_sizes"] or [0]) >= 26]
        stage_exec_total = [box for box in ppt_text_boxes(stage_exec_xml, "OPPORTUNITY") if box["w"] >= 3.5]
        stage_exec_realized = [box for box in ppt_text_boxes(stage_exec_xml, "REALIZED") if box["w"] >= 3.5]
        stage_exec_goal = [box for box in stage_slide_boxes[stage_exec_index]
                           if box["object_name"] == "executive-goal-amount"]
        stage_goal_labels = {box["object_name"]: box["text"] for box in stage_slide_boxes[stage_exec_index]
                             if box["object_name"].startswith(("executive-axis", "executive-goal", "executive-stretch")) and box["text"]}
        stage_expected_labels = {
            "executive-axis-label:0": "$0", "executive-axis-label:1": "$300M",
            "executive-axis-label:2": "$600M", "executive-axis-label:3": "$900M",
            "executive-axis-label:4": "$1.2B"
        }
        runner.check(
            "EXPORT-014",
            len(stage_exec_titles) == 1
            and max(stage_exec_titles[0]["font_sizes"], default=0) >= 28
            and len(stage_exec_total) == 1
            and len(stage_exec_realized) == 1
            and len(stage_exec_goal) == 0
            and stage_goal_labels == stage_expected_labels
            and "executive-segment:realized:Savings" in stage_exec_xml
            and "executive-segment:approved:Avoidance" in stage_exec_xml
            and "Active remaining" in stage_exec_xml
            and "Proposed remaining" in stage_exec_xml
            and not stage_repair_extents,
            "Executive View PowerPoint uses readable type, a direct value bar, and repair-safe geometry.",
            f"Executive View slide became unreadable or unsafe; titles={stage_exec_titles}, total={stage_exec_total}, goal={stage_exec_goal}, extents={stage_repair_extents[:3]}",
        )
        keynote_titles = stage_exec_titles
        runner.check(
            "EXPORT-015",
            len(keynote_titles) == 1
            and max(keynote_titles[0]["font_sizes"], default=0) >= 28
            and all("achiev" not in box["text"].lower() for box in keynote_titles)
            and "OPPORTUNITY" in stage_exec_xml.upper()
            and "REALIZED" in stage_exec_xml.upper()
            and "executive-segment:realized:Savings" in stage_exec_xml
            and "executive-segment:approved:Avoidance" in stage_exec_xml
            and "Active remaining" in stage_exec_xml
            and "Proposed remaining" in stage_exec_xml
            and stage_goal_labels == stage_expected_labels
            and len(stage_rollup_indexes) == 1
            and "PATH TO PORTFOLIO GOAL" not in stage_exec_xml
            and "How the portfolio builds" not in stage_exec_xml
            and "Darker = more certain" not in stage_exec_xml
            and "Approved remaining" not in stage_exec_xml
            and "Active remaining" in stage_exec_xml
            and not stage_repair_extents,
            "Every PowerPoint opens with a live, keynote-style Executive View followed by Portfolio Rollup.",
            f"Executive View was missing, stale, dashboard-like, or unsafe; title={keynote_titles}, extents={stage_repair_extents[:3]}",
        )
        # With no goal set the blocks show dollars instead of a share of an assumed $1B goal (audit A12).
        identified_pct = [box for box in ppt_text_boxes(stage_exec_xml, "$939M") if box["object_name"] == "summary-metric:identified"]
        realized_pct = [box for box in ppt_text_boxes(stage_exec_xml, "$") if box["object_name"] == "summary-metric:realized"]
        runner.check(
            "EXPORT-017",
            len(stage_exec_total) == 1
            and len(stage_exec_realized) == 1
            and stage_exec_total[0]["w"] >= 4.0
            and stage_exec_realized[0]["w"] >= 4.0
            and stage_exec_total[0]["x"] < stage_exec_realized[0]["x"]
            and len(identified_pct) == 1
            and len(realized_pct) == 1
            and max(identified_pct[0]["font_sizes"], default=0) >= 44
            and max(realized_pct[0]["font_sizes"], default=0) >= 44
            and "Green = Savings · Blue = Avoidance" in stage_exec_xml
            and "Realized" in stage_exec_xml
            and "Proposed remaining" in stage_exec_xml,
            "Executive View centers two large blocks (goal percentages, or dollars when no goal is set) above the web tracker's six-segment bar and key.",
            f"Centered Executive View hierarchy was missing or undersized; identified={stage_exec_total}, realized={stage_exec_realized}, percentages={identified_pct + realized_pct}",
        )
        runner.check(
            "EXPORT-012",
            stage_path.exists()
            and stage_path.stat().st_size > 1000
            and len(title_boxes) == 1
            and all(max(box["font_sizes"], default=0) >= 24 for box in title_boxes)
            and len(pillar_boxes) == 4
            and all(min(box["font_sizes"] or [0]) >= 14 for box in pillar_boxes)
            and all(any(box["text"].startswith(f"{label} · ") for box in stage_rollup_boxes) for label in ["Active", "Proposed"])
            and all(
                box["text_colors"] and all(ppt_neutral_color(color) for color in box["text_colors"])
                for box in stage_rollup_boxes if box["text"].startswith(("Active · ", "Proposed · "))
            )
            and not stage_repair_extents,
            "Portfolio Rollup places four pillars on one timing page with readable neutral row labels.",
            f"Portfolio Rollup pagination or typography was wrong; title={title_boxes}, pillars={pillar_boxes}, extents={stage_repair_extents[:3]}",
        )

        page.evaluate(
            """state => {
                deserializeInto(state);
                enterStudio();
                setTab('road');
            }""",
            ppt_same_workstream_state(),
        )
        page.wait_for_selector("#tlSvg")
        with page.expect_download() as dl_info:
            page.click("#pptBtn")
        same_download = dl_info.value
        same_path = ARTIFACTS / "downloads" / same_download.suggested_filename
        same_download.save_as(same_path)
        with zipfile.ZipFile(same_path) as zf:
            same_slide_xmls = [
                zf.read(name).decode("utf-8", "ignore")
                for name in sorted(
                    (name for name in zf.namelist() if name.startswith("ppt/slides/slide") and name.endswith(".xml")),
                    key=lambda name: int(Path(name).stem.replace("slide", "")),
                )
            ]
            same_notes = "\n".join(
                zf.read(name).decode("utf-8", "ignore")
                for name in zf.namelist()
                if name.startswith("ppt/notesSlides/notesSlide") and name.endswith(".xml")
            )
        same_all_boxes = [box for xml in same_slide_xmls for box in ppt_text_boxes(xml, "")]
        same_boxes = [box for box in same_all_boxes if box["object_name"] in {
            "initiative-label:sw1", "initiative-label:sw2"
        }]
        readable_same_workstream_labels = (
            len(same_boxes) == 2
            and len({round(box["y"], 2) for box in same_boxes}) == 2
            and len({box["text"] for box in same_boxes}) == 2
            and all(min(box["font_sizes"] or [0]) >= 14 for box in same_boxes)
        )
        runner.check(
            "EXPORT-005",
            same_path.exists()
            and same_path.stat().st_size > 1000
            and readable_same_workstream_labels,
            "PowerPoint export keeps two same-workstream initiatives in distinct lanes with distinct concise labels.",
            f"Same-workstream PowerPoint labels were not distinct or readable; observed boxes: {same_boxes}",
        )
        compact_boxes = [box for box in same_all_boxes if box["object_name"] in {
            "initiative-bar:sw1", "initiative-bar:sw2"
        }]
        runner.check(
            "EXPORT-010",
            len(compact_boxes) == 2
            and all(box["text"].strip() not in {"...", "…"} for box in same_all_boxes)
            and all(name in same_notes for name in ["Future Price Renewal Playbook A", "Future Price Renewal Playbook B"]),
            "PowerPoint roadmap uses named bar objects, readable external labels, and complete notes without ellipsis-only labels.",
            f"PowerPoint roadmap references or notes were incomplete: bars={compact_boxes}",
        )

        # Presentation mode.
        page.click("#presentBtn")
        page.wait_for_timeout(300)
        present_ok = page.locator("body.presenting").count() == 1 and not page.locator(".toolbar").is_visible()
        page.click("#darkBtn")
        dark_ok = page.locator("body.dark").count() == 1 and text(page, "#darkBtn") == "Light"
        page.click("#exitPres")
        exit_ok = page.locator("body.presenting").count() == 0
        runner.check("PRESENT-001", present_ok, "Present mode hides editing chrome and shows presentation state.", "Present mode did not enter correctly.")
        runner.check("PRESENT-002", dark_ok, "Dark presentation toggle changes palette state and button label.", "Dark presentation toggle failed.")
        runner.check("PRESENT-003", exit_ok, "Exit presentation clears presentation state.", "Exit presentation failed.")
        ctx.close()

        # Workstream counts after initiative assignment.
        ctx, page = new_context(browser, seed_state())
        counts = text(page, ".outline")
        runner.check(
            "STRUCT-012",
            "1 item" in counts or "2 items" in counts,
            "Structure workstreams show initiative counts for populated lanes.",
            "Workstream initiative counts were not visible.",
        )
        ctx.close()

        # Reliability-first data entry and data safety regressions.
        ctx, page = new_context(browser, seed_state())
        page.click("#segData")
        name_cell = page.locator("tr[data-id='i1'] [data-f='name']")
        name_cell.click()
        name_cell.press("End")
        name_cell.type(" updated")
        name_cell.press("Tab")
        focus_after_edit = page.evaluate(
            """() => ({id: document.activeElement?.closest('tr')?.dataset.id || '', field: document.activeElement?.dataset.f || ''})"""
        )
        runner.check(
            "GRID-001",
            focus_after_edit == {"id": "i1", "field": "pillarId"},
            "After an edited cell rerenders the table, keyboard focus continues to the next cell in the same row.",
            f"Grid focus did not continue after edit: {focus_after_edit}",
        )
        page.evaluate(
            """() => {
                const base={...S.items[0]};
                S.items=Array.from({length:60},(_,i)=>({...base,id:'bulk-'+i,name:'Bulk initiative '+(i+1)}));
                renderAll();
            }"""
        )
        grid_layout = page.evaluate(
            """() => {
                const wrap=document.querySelector('#gridStage .grid-wrap');
                const th=wrap?.querySelector('th');
                const foot=wrap?.querySelector('.grid-foot');
                return {bottom:wrap?.getBoundingClientRect().bottom||0, viewport:innerHeight,
                    maxHeight:getComputedStyle(wrap).maxHeight,
                    header:getComputedStyle(th).position, footer:getComputedStyle(foot).position};
            }"""
        )
        runner.check(
            "GRID-002",
            grid_layout["bottom"] <= grid_layout["viewport"]
            and grid_layout["maxHeight"] != "none"
            and grid_layout["header"] == "sticky"
            and grid_layout["footer"] == "sticky",
            "Large initiative grids keep both scrollbars, the sticky header, and the footer within the viewport.",
            f"Grid was not viewport-contained: {grid_layout}",
        )
        page.select_option("#filterPillar", "p2")
        page.click("#addRow")
        new_row = page.evaluate(
            """() => { const it=S.items.at(-1); return {pillarId:it.pillarId, visible:!!document.querySelector(`tr[data-id='${it.id}']`), focused:document.activeElement?.closest('tr')?.dataset.id===it.id}; }"""
        )
        runner.check(
            "GRID-003",
            new_row == {"pillarId": "p2", "visible": True, "focused": True},
            "A new initiative inherits the active pillar filter and remains visible and focused.",
            f"Filtered row creation was not contextual: {new_row}",
        )
        page.select_option("#filterPillar", "")
        edit_action = page.locator("tr[data-id='bulk-0'] .row-tools button[data-act='edit']")
        edit_action.focus()
        row_action_opacity = page.evaluate("getComputedStyle(document.querySelector(`tr[data-id='bulk-0'] .row-tools`)).opacity")
        runner.check(
            "A11Y-003",
            row_action_opacity == "1",
            "Row actions become visible when keyboard focus enters the action group.",
            f"Focused row actions remained hidden at opacity {row_action_opacity}.",
        )
        ctx.close()

        ctx, page = new_context(browser)
        page.click("#btnBlank")
        pillar_input = page.locator(".pillar-name").first
        pillar_input.click()
        pillar_input.press("ControlOrMeta+A")
        # A single insertion makes the native undo transaction deterministic.
        page.keyboard.insert_text("Native undo")
        pillar_input.press("ControlOrMeta+Z")
        native_undo_ok = pillar_input.input_value() == "New pillar"
        pillar_input.fill("App redo")
        blur(page)
        page.evaluate("document.activeElement?.blur()")
        page.keyboard.press("Control+Z")
        page.keyboard.press("Control+Y")
        app_redo_ok = page.locator(".pillar-name").first.input_value() == "App redo"
        runner.check(
            "UNDO-003",
            native_undo_ok and app_redo_ok,
            "Native text undo remains available in fields and Ctrl+Y redoes application changes outside fields.",
            f"Undo routing failed: native={native_undo_ok}, app_redo={app_redo_ok}",
        )
        ctx.close()

        ctx, page = new_context(browser, seed_state())
        page.click("#segData")
        page.click("tr[data-id='i1'] .row-tools button[data-act='edit']")
        page.fill("#dName", "Unsaved drawer edit")
        page.once("dialog", lambda dialog: dialog.dismiss())
        page.click("#drawerBackdrop", position={"x": 4, "y": 4})
        drawer_protected = page.locator("#itemDrawer.on").count() == 1 and page.locator("#dName").input_value() == "Unsaved drawer edit"
        if page.locator("#itemDrawer.on").count():
            page.click("#drawerDone")
        drawer_saved = page.evaluate("S.items.find(i=>i.id==='i1').name") == "Unsaved drawer edit"
        runner.check(
            "DRAWER-001",
            drawer_protected and drawer_saved and text(page, "#drawerDone") == "Save changes",
            "Dirty drawer edits require discard confirmation and Save changes commits them.",
            f"Drawer protection failed: protected={drawer_protected}, saved={drawer_saved}",
        )
        ctx.close()

        ctx, page = new_context(browser, seed_state())
        page.evaluate("Object.defineProperty(Storage.prototype,'setItem',{value:function(){ throw new DOMException('Quota exceeded','QuotaExceededError'); },configurable:true})")
        page.evaluate("scheduleSave()")
        page.wait_for_timeout(550)
        persistence_state = {
            "warning": page.locator("#saveWarning").is_visible() if page.locator("#saveWarning").count() else False,
            "download": page.locator("#saveWarning #recoveryDownload").count() == 1,
            "status": text(page, "#saveStatus") if page.locator("#saveStatus").count() else "",
        }
        runner.check(
            "PERSIST-003",
            persistence_state == {"warning": True, "download": True, "status": "Not saved"},
            "Autosave failure shows a persistent warning, recovery download action, and Not saved status.",
            f"Autosave failure remained silent: {persistence_state}",
        )
        ctx.close()

        ctx, page = new_context(browser, seed_state())
        page.evaluate(
            """() => {
                const payload=clonePlanPayload();
                S.scenarios=[{id:'sc-one',name:'First',savedAt:1,payload},{id:'sc-two',name:'Second',savedAt:2,payload}];
                renderScenarioUI();
            }"""
        )
        page.once("dialog", lambda dialog: dialog.accept())
        page.select_option("#scenarioSelect", "sc-two")
        has_scenario_delete = page.locator("#scenarioDeleteBtn").count() == 1
        if has_scenario_delete:
            page.once("dialog", lambda dialog: dialog.accept())
            page.click("#scenarioDeleteBtn")
        scenarios_left = page.evaluate("S.scenarios.map(s=>s.id)")
        runner.check(
            "SCEN-002",
            has_scenario_delete and scenarios_left == ["sc-one"],
            "The dedicated scenario delete action removes only the currently selected scenario.",
            f"Scenario deletion targeted the wrong item or lacked an explicit action: {scenarios_left}",
        )
        ctx.close()

        ctx, page = new_context(browser, seed_state())
        page.once("dialog", lambda dialog: dialog.dismiss())
        page.click(".pillar[data-p='p1'] [data-act='pdel']")
        cancelled_delete = page.locator(".pillar[data-p='p1']").count() == 1 and page.evaluate("S.items.length") == 3
        if cancelled_delete:
            page.once("dialog", lambda dialog: dialog.accept())
            page.click(".pillar[data-p='p1'] [data-act='pdel']")
        undo_action = page.locator("#toast button[data-toast-action='undo']")
        undo_visible = undo_action.count() == 1 and undo_action.is_visible()
        if undo_visible:
            undo_action.click()
        restored_delete = page.locator(".pillar[data-p='p1']").count() == 1 and page.evaluate("S.items.length") == 3
        runner.check(
            "SAFETY-001",
            cancelled_delete and undo_visible and restored_delete,
            "Populated destructive actions require confirmation and provide an immediate Undo action.",
            f"Destructive delete protection failed: cancelled={cancelled_delete}, undo={undo_visible}, restored={restored_delete}",
        )
        ctx.close()

        ctx, page = new_context(browser, seed_state())
        shell_exists = all(page.locator(sel).count() == 1 for sel in ["#projectName", "#saveStatus", "#scenarioSaveBtn", "#saveBtn"])
        if shell_exists:
            page.fill("#projectName", "Leadership roadmap")
            blur(page)
            wait_autosave(page)
        saved_title = page.evaluate("JSON.parse(localStorage.getItem('roadmapStudio.v1')).fileName") if shell_exists else ""
        runner.check(
            "SHELL-001",
            shell_exists
            and saved_title == "Leadership roadmap"
            and text(page, "#scenarioSaveBtn") == "Snapshot"
            and text(page, "#saveBtn") == "Download"
            and text(page, "#saveStatus") in ["Saved just now", "Saving…"],
            "The toolbar clearly identifies the project, save state, scenario Snapshot, and project Download actions.",
            f"Project shell remained ambiguous: exists={shell_exists}, title={saved_title}",
        )
        ctx.close()

        browser.close()

    untested = runner.write_results()
    return runner, untested


if __name__ == "__main__":
    runner, untested = run_tests()
    print(json.dumps({
        "results": len(runner.results),
        "passed": sum(1 for r in runner.results.values() if r["status"] == "Passed"),
        "failed": sum(1 for r in runner.results.values() if r["status"] == "Failed"),
        "issues": runner.issues,
        "untested": untested,
        "resultsJson": relative(RESULTS_JSON),
        "expected": len(EXPECTED_CHECKS),
    }, indent=2))
    sys.exit(1 if any(r['status']=='Failed' for r in runner.results.values()) or untested else 0)
