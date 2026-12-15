---
target: public-profile.html (shop)
total_score: 25
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
target_identity: "file:/Users/yok/Downloads/chimchim-web/public-profile.html"
target_fingerprint: "sha256:d764c1da831b9701cfaa6c58f4606629ab9ffef321980d4c0577ee522017374f"
target_path: /Users/yok/Downloads/chimchim-web/public-profile.html
timestamp: 2026-12-15T04-42-36Z
slug: public-profile-html
closed: true
---
Method: dual-agent (A: design review · B: detector + browser evidence)
Target: public-profile.html?u=bu-yammamuang (shop profile), Operate mode

## Design Health Score
| # | Heuristic | Score | Key Issue |
|---|---|---|---|
| 1 | Visibility of System Status | 3 | Follow toggles + count updates; reviews tab has no next step |
| 2 | Match System / Real World | 3 | "970 ม." has no reference point; "–" rating reads like a glitch |
| 3 | User Control and Freedom | 3 | Back/tabs fine; Maps opens externally without visible cue |
| 4 | Consistency and Standards | 2 | Bottom nav "ติดตาม" active on shop page; two map actions; price ×3, category ×3 |
| 5 | Error Prevention | 3 | Little to get wrong |
| 6 | Recognition Rather Than Recall | 3 | Icons labelled |
| 7 | Flexibility and Efficiency | 2 | Full shop page (restaurant.html) only via Menu tab card |
| 8 | Aesthetic and Minimalist Design | 2 | ~9 chunks before tabs; empty cover band; 2 posts in 3-col grid |
| 9 | Error Recovery | 2 | Share-failure toast tells user to copy URL manually, no copy button |
| 10 | Help and Documentation | 2 | Seed note good; empty reviews tab has no action |
| **Total** | | **25/40** | Acceptable |

## Design Specificity
Partly authored (Dino cover, palette, Thai copy, honest seed disclosure) on a generic social-profile skeleton (cover/avatar/follow/stats/tabs) built for following people, not for "should I go eat here now?". Detector: file scan 8 findings, nearly all false positives from shared CSS (organic-clip-path ×3 roulette eggs, repeating-stripes egg-skin popup, dark-glow legacy rule, #aaa low-contrast not rendered); URL/overlay: nested-cards on ul.ppu-stats (judgement), low-contrast on .seednote in dark theme (real, 2.1:1).

## Priority Issues
1. [P1] .seednote unreadable in dark theme — background var(--rf-surface-2,#f3f1f7) but --rf-surface-2 is never defined, so always light; dark ink #a9a8b1 → 2.1:1. Fix: define dark-aware background. (/impeccable harden)
2. [P1] Page answers "follow?" instead of "go eat here?" — Follow is the only filled CTA; price/distance/rating/directions scattered across bio, location line, stats, tabs. Fix: shop decision row under name (distance · price · rating) with นำทาง promoted beside Follow; drop/relabel duplicate About-tab แผนที่. (/impeccable layout)
3. [P2] Empty states read as "dead shop" — 0 รีวิว, "–" คะแนน, ♡ 0 on posts, empty reviews tab with pencil in faux-button circle. Fix: merge no-review cells into "ยังไม่มีรีวิว", "เขียนรีวิวแรก" link, hide zero likes. (/impeccable onboard + clarify)
4. [P2] 320px: นำทาง wraps to its own orphan line; price stat breaks "฿80–/150". Fix: nowrap/clamp stats; truncate location text so pill stays on its line. (/impeccable adapt)
5. [P3] Wayfinding/duplication — nav "ติดตาม" active on shop profile; role pill repeats location; price ×3, category ×3; About repeats bio; 2 posts leave empty 3rd column. (/impeccable distill)

## Persona Red Flags
Casey: Follow/Share in top third; no thumb-zone directions; bottom nav covers posts grid until scroll.
Jordan: "970 ม." from where?; "–" unexplained; Follow while logged out jumps to login modal; Menu tab card leaves for another page without saying so.
Sam: both post tiles share identical accessible name (seed-note text); tab order/focus/arrow keys good.

## Minor Observations
Empty cover band ~130px on every shop without cover; handle slot means category for shops but @handle for users; non-shop profile leads with two locked tabs.

## Questions to Consider
- On a shop profile, should นำทาง (not Follow) be the primary action?
- Should social counts be hidden until there is data?
- Shop profile vs restaurant.html: which is canonical?
