#!/usr/bin/env python3
"""Regression contracts for the 1.8.0 executive upgrade: bug fixes, upsert paste, health/phasing helpers, audience presets."""
import re
import unittest
import zipfile

from audit_fixes_tests import AppCase, item, project, slide_texts


def deck_slide_xml(path):
    with zipfile.ZipFile(path) as z:
        names = sorted([n for n in z.namelist() if re.match(r'ppt/slides/slide\d+\.xml$', n)], key=lambda n: int(re.findall(r'\d+', n)[0]))
        return [z.read(n).decode('utf-8', 'ignore') for n in names]


class UpgradeTests(AppCase):
    # ---- data-integrity fixes ----
    def test_leading_dot_percentages_are_rejected(self):
        self.open_project(project(items=[item('i1', realizedPct=40)]))
        for bad in ['.', '..5', '.5x', '.abc', '.%']:
            self.assertFalse(self.js("v=>{try{checkedTypedPercent(v,'P');return true;}catch(e){return false;}}", bad), bad)
        self.assertEqual(self.js("checkedTypedPercent('.5','P')"), 50)
        self.page.click('#segData')
        cell = self.cell('realizedPct')
        cell.fill('.abc')
        self.page.keyboard.press('Tab')
        self.assertEqual(self.js('S.items[0].realizedPct'), 40, 'a malformed percentage must not wipe the stored value')

    def test_date_and_money_parsing_fixes(self):
        self.open_project(project())
        self.assertEqual(self.js("isoDate(parseAnyDate('2026-07-01T00:00:00Z','start',6))"), '2026-07-01')
        self.assertEqual(self.js("isoDate(serialToDate(46204.75))"), '2026-07-01')
        self.assertEqual(self.js("parseMoney('1.5T')"), 1.5e12)
        self.assertEqual(self.js("parseMoney('(100)')"), -100)
        self.assertEqual(self.js("parseMoney('(-100)')"), '')

    def test_cancelled_and_excluded_do_not_show_realized_fill(self):
        self.open_project(project(items=[item('c', status='Cancelled', realizedPct=50), item('x', includeInTotals=False, realizedPct=50), item('a', realizedPct=50)]))
        self.page.click('#segRoad')
        self.assertEqual(self.page.locator('.bar-realized[data-id=c]').count(), 0)
        self.assertEqual(self.page.locator('.bar-realized[data-id=x]').count(), 0)
        self.assertEqual(self.page.locator('.bar-realized[data-id=a]').count(), 1)
        self.page.click('#segRegister')
        row = self.page.locator('tr[data-id=c]').inner_text()
        self.assertIn('$0', row)

    def test_grid_pillar_switch_to_empty_pillar_keeps_valid_workstream(self):
        st = [{'id': 'p1', 'name': 'Pillar One', 'workstreams': [{'id': 'w1', 'name': 'WS One'}]}, {'id': 'p2', 'name': 'Empty', 'workstreams': []}]
        self.open_project(project(structure=st, items=[item('i1')]))
        self.page.click('#segData')
        self.cell('pillarId').select_option('p2')
        self.flush()
        self.assertTrue(self.js("S.items[0].wsId&&wsOf(S.items[0].pillarId,S.items[0].wsId)"), 'initiative must keep a valid workstream')
        self.assertTrue(self.page.locator('#saveWarning').is_hidden())

    def test_undo_shortcut_ignored_while_drawer_open(self):
        self.open_project(project())
        self.page.click('#segData')
        self.edit('name', 'Renamed once')
        self.js("openDrawer('i1')")
        self.page.locator('#drawerClose').focus()
        self.page.keyboard.press('Control+z')
        self.assertEqual(self.js("S.items[0].name"), 'Renamed once')

    # ---- paste rows ----
    def paste(self, text):
        self.page.click('#segData')
        self.page.click('#pasteRows')
        self.page.fill('#pasteText', text)

    def test_paste_undo_removes_added_rows(self):
        self.open_project(project())
        before = self.js('S.items.length')
        self.paste('Initiative\tPillar\tValue\nBrand new A\tPillar One\t1000\nBrand new B\tNew Pillar\t2000')
        self.page.click('#pasteApply')
        self.assertEqual(self.js('S.items.length'), before + 2)
        self.page.click('[data-toast-action=undo]')
        self.assertEqual(self.js('S.items.length'), before)
        self.assertFalse(self.js("S.structure.some(p=>p.name==='New Pillar')"))

    def test_paste_upsert_updates_matches_by_id_and_name(self):
        self.open_project(project())
        before = self.js('S.items.length')
        self.paste('ID\tInitiative\tPillar\tValue\ni1\tItem i1\tPillar One\t1234\n\tItem i2\tPillar One\t4321\n\tFresh\tPillar One\t5')
        preview = self.page.inner_text('#pastePreview')
        self.assertIn('Update', preview)
        self.assertTrue(self.page.is_checked('#pasteUpdateMatches'))
        self.page.click('#pasteApply')
        self.assertEqual(self.js('S.items.length'), before + 1)
        self.assertEqual(self.js("S.items.find(i=>i.id==='i1').value"), 1234)
        self.assertEqual(self.js("S.items.find(i=>i.id==='i2').value"), 4321)
        self.page.click('[data-toast-action=undo]')
        self.assertEqual(self.js('S.items.length'), before)
        self.assertEqual(self.js("S.items.find(i=>i.id==='i1').value"), 1000000)

    def test_paste_multiline_quoted_cell(self):
        self.open_project(project())
        parsed = self.js("parsePastedRows('Initiative\\tPillar\\tNotes\\nQuoted\\tPillar One\\t\"line one\\nline two\"')")
        self.assertEqual(len(parsed['rows']), 1)
        self.assertIn('line two', parsed['rows'][0]['notes'])

    # ---- drilldown / review ----
    def test_remaining_segment_drilldown_reconciles_to_remaining_value(self):
        self.open_project(project(items=[item('a', value=1000000, realizedPct=40)]))
        self.page.click('#segExec')
        self.page.locator('.exec-segment[data-stage=approved][data-type=Savings]').click()
        self.assertIn('$600K', self.page.inner_text('#workspaceDrilldownBody'))

    def test_review_toggle_badge_and_back_label(self):
        self.open_project(project(items=[item('a', owner='')]))
        self.page.click('#segData')
        self.assertRegex(self.page.inner_text('#wsReviewToggle'), r'Review \(\d+\)')
        self.page.click('#wsReviewToggle')
        self.assertIn('Back to Initiatives', self.page.inner_text('#wsReviewToggle'))

    # ---- shared helpers ----
    def test_portfolio_health_summary_reconciles(self):
        self.open_project(project(items=[item('a'), item('b', status='At Risk', value=500000, cost=100000), item('c', status='Blocked', value=250000), item('d', status='Cancelled', value=900000)]))
        h = self.js('portfolioHealthSummary()')
        t = self.js('portfolioTotals()')
        self.assertEqual(h['exposureCount'], 2)
        self.assertEqual(h['exposureValue'], 750000)
        self.assertAlmostEqual(h['expectedValue'], t['Expected'], places=2)
        self.assertAlmostEqual(h['net'], t['Net'], places=2)
        self.assertAlmostEqual(h['roi'], t['Net'] / t['Cost'], places=4)

    def test_fiscal_year_phasing_sums_to_totals(self):
        self.open_project(project(items=[item('a', start='2026-01-01', end='2027-12-31', value=2400000), item('m', start='2026-09-15', end='2026-09-15', value=100000)]))
        rows = self.js('fiscalYearPhasing(S.items,S.fyStart)')
        self.assertEqual([r['fy'] for r in rows], sorted(r['fy'] for r in rows))
        self.assertAlmostEqual(sum(r['total'] for r in rows), 2500000, delta=1)
        self.assertTrue(all(r['label'].startswith('FY') for r in rows))

    def test_export_prefs_defaults_are_backward_compatible(self):
        self.open_project(project())
        prefs = self.js('exportPrefs()')
        self.assertEqual(prefs['preset'], 'full')
        self.assertEqual(prefs['sortContribution'], 'structure')
        self.assertFalse(prefs['hideToolFooter'])
        self.assertEqual(prefs['deckSubtitle'], '')

    # ---- deck ----
    def base_deck_project(self):
        return project(items=[item('a', value=1000000, status='Blocked', decisionNeeded='Approve funding'), item('b', pillarId='p2', wsId='w3', value=500000)], projectionTarget=3000000)

    def test_board_and_steerco_presets_shape_the_deck(self):
        self.open_project(self.base_deck_project())
        self.js("S.exportPrefs.preset='board'")
        board = slide_texts(self.pptx())
        self.js("S.exportPrefs.preset='steerco'")
        steerco = slide_texts(self.pptx())
        self.js("S.exportPrefs.preset='full'")
        full = slide_texts(self.pptx())
        self.assertLess(len(board), len(steerco))
        self.assertLessEqual(len(steerco), len(full) + 1)
        self.assertFalse(any('PILLAR ROADMAP' in t for t in board))
        self.assertTrue(any('PILLAR ROADMAP' in t for t in full))
        self.assertTrue(any('APPENDIX' in t for t in steerco))
        for deck in (board, steerco, full):
            joined = '\n'.join(deck)
            self.assertIn('PORTFOLIO HEALTH', joined)
            self.assertIn('EXECUTIVE DECISIONS', joined)
        self.assertTrue(full[1].startswith('EXECUTIVE SUMMARY'))

    def test_health_slide_follows_summary_and_decisions_come_early(self):
        self.open_project(self.base_deck_project())
        texts = slide_texts(self.pptx())
        index = {k: next(i for i, t in enumerate(texts) if k in t) for k in ('EXECUTIVE SUMMARY', 'PORTFOLIO HEALTH', 'EXECUTIVE DECISIONS', 'BRIDGE TO GOAL', 'PILLAR ROADMAP')}
        self.assertEqual(index['PORTFOLIO HEALTH'], index['EXECUTIVE SUMMARY'] + 1)
        self.assertLess(index['EXECUTIVE DECISIONS'], index['BRIDGE TO GOAL'])
        self.assertLess(index['BRIDGE TO GOAL'], index['PILLAR ROADMAP'])

    def test_filtered_export_scopes_baseline(self):
        self.open_project(project())
        self.page.click('#baselineBtn')
        self.page.click('#segData')
        self.page.select_option('#filterPillar', 'p2')
        self.js("S.exportPrefs.applyFilters=true;S.exportPrefs.sinceReview=true")
        texts = slide_texts(self.pptx())
        since = next((t for t in texts if 'SINCE LAST REVIEW' in t), '')
        self.assertIn('0 dropped', since)
        self.assertEqual(self.js('S.baseline.items.length'), 3, 'baseline restored after export')

    def test_scenario_comparison_slide_only_with_scenarios(self):
        self.open_project(project())
        self.assertFalse(any('SCENARIO COMPARISON' in t for t in slide_texts(self.pptx())))
        self.js("S.scenarios.push({id:'sc1',name:'Downside',savedAt:1,payload:clonePlanPayload()});renderAll()")
        self.assertTrue(any('SCENARIO COMPARISON' in t for t in slide_texts(self.pptx())))

    def test_cover_metadata_and_notes_structure(self):
        self.open_project(project())
        self.js("Object.assign(S.exportPrefs,{deckSubtitle:'Q3 Board Forum',deckAuthor:'Pat Lee',deckOrg:'Acme',deckConfidential:'Confidential',hideToolFooter:true})")
        path = self.pptx()
        cover = slide_texts(path)[0]
        for expected in ('Q3 Board Forum', 'Pat Lee', 'Acme', 'Confidential'):
            self.assertIn(expected.lower(), cover.lower())
        self.assertNotIn('Prepared with Roadmap Studio', cover)
        with zipfile.ZipFile(path) as z:
            notes = ' '.join(z.read(n).decode('utf-8', 'ignore') for n in z.namelist() if n.startswith('ppt/notesSlides/notesSlide'))
        self.assertIn('PRESENTER TALKING POINTS', notes)
        self.assertIn('AUDIT &amp; REFERENCE DETAILS', notes)

    def test_deck_has_no_negative_extents(self):
        self.open_project(self.base_deck_project())
        for xml in deck_slide_xml(self.pptx()):
            self.assertNotRegex(xml, r'(cx|cy)="-')

    # ---- web ----
    def test_rollup_proposed_label_contrast_and_asof_line(self):
        self.open_project(project(items=[item('p', approval='Proposed', status='Not Started', realizedPct=10), item('q', approval='Proposed', status='Not Started', realizedPct=60, start='2026-03-01', end='2027-06-30')]))
        self.page.click('#segRollup')
        self.assertEqual(self.page.locator('#rollupAsOfLine').count(), 1)
        worst = self.page.evaluate("""() => {
          const lum=c=>{const m=/#([0-9a-f]{6})/i.exec(c);if(!m)return null;const n=parseInt(m[1],16);
            const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(n>>16)+.7152*f((n>>8)&255)+.0722*f(n&255)};
          const norm=c=>{if(!c)return null;if(c==='#fff')return '#ffffff';return c;};
          let worst=21;
          document.querySelectorAll('#rollupSvg .rollup-bar[data-approval=Proposed]').forEach(bar=>{
            const b=bar.getBBox();const fills=[norm(bar.getAttribute('fill'))];
            const insets=[...document.querySelectorAll('#rollupSvg .rollup-realized[data-approval=Proposed]')].filter(r=>r.getBBox().y===b.y);
            document.querySelectorAll('#rollupSvg text').forEach(t=>{
              const tb=t.getBBox();if(tb.y<b.y||tb.y>b.y+b.height||tb.x<b.x||tb.x>b.x+b.width)return;
              let bg=norm(bar.getAttribute('fill'));
              insets.forEach(r=>{const rb=r.getBBox();if(tb.x>=rb.x&&tb.x<=rb.x+rb.width)bg=norm(r.getAttribute('fill'));});
              const l1=lum(norm(t.getAttribute('fill'))||'#000000'),l2=lum(bg);if(l1==null||l2==null)return;
              const hi=Math.max(l1,l2),lo=Math.min(l1,l2);worst=Math.min(worst,(hi+.05)/(lo+.05));
            });
          });
          return worst;}""")
        self.assertGreaterEqual(worst, 3.0, 'Proposed bar labels must stay readable')

    def test_projection_fy_phasing_and_drivers(self):
        self.open_project(project())
        self.page.click('#segProj')
        self.assertTrue(self.page.locator('#projFyPhasing').is_visible())
        self.assertRegex(self.page.inner_text('#projFyPhasing'), r'FY\d{2}')
        self.assertGreaterEqual(self.page.locator('#projectionDrivers .driver-row').count(), 1)

    def test_roadmap_zoom_collapse_and_status_filter(self):
        self.open_project(project(items=[item('a', status='At Risk'), item('b')]))
        self.page.click('#segRoad')
        width_standard = self.js("$('tlSvg').width.baseVal.value")
        self.page.get_by_role('button', name='Wide').click()
        self.assertGreater(self.js("$('tlSvg').width.baseVal.value"), width_standard)
        self.page.get_by_role('button', name='Standard').click()
        self.page.locator('.health-card[data-status="At Risk"]').click()
        self.assertTrue(self.page.locator('#tlSvg').count() == 1)
        self.page.locator('.health-card[data-status="At Risk"]').click()

    def test_stale_tab_warning_on_storage_event(self):
        self.open_project(project())
        self.page.evaluate("window.dispatchEvent(new StorageEvent('storage',{key:'roadmapStudio.v1',newValue:'{}'}))")
        self.assertTrue(self.page.locator('#saveWarning').is_visible())
        self.assertEqual(self.page.locator('#staleReloadBtn').count(), 1)

    def test_present_mode_steps_across_executive_views(self):
        self.open_project(project())
        self.page.click('#segExec')
        self.page.click('#presentBtn')
        self.assertEqual(self.js('S.tab'), 'exec')
        self.page.keyboard.press('ArrowRight')
        self.assertEqual(self.js('S.tab'), 'rollup')
        self.page.keyboard.press('ArrowLeft')
        self.assertEqual(self.js('S.tab'), 'exec')
        self.page.keyboard.press('Escape')
        self.assertFalse(self.js('S.presenting'))


if __name__ == '__main__':
    unittest.main(verbosity=2)
