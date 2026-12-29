---
target: shop profile (public-profile.html)
total_score: 26
max_score: 40
na_heuristics: 
p0_count: 0
p1_count: 2
target_identity: "file:/Users/yok/Downloads/chimchim-web/public-profile.html"
target_fingerprint: "sha256:2b68ef5af8d2892056e1dee90a55294b8d95169a60232e8cb48c3ab8be5f1ebf"
target_path: /Users/yok/Downloads/chimchim-web/public-profile.html
timestamp: 2026-12-21T05-31-06Z
slug: public-profile-html
---
Method: dual-agent (A: design review · B: detector + Playwright)
Target: public-profile.html?u=bu-yammamuang (shop profile), 390/320, light/dark

## Design Health Score
| # | Heuristic | Score | Key Issue |
|---|---|---|---|
| 1 | Visibility of System Status | 2 | No open/closed or hours shown (no such data in project); nav has no aria-current |
| 2 | Match System / Real World | 3 | Thai copy/฿/distance fit; page title "โปรไฟล์" + "โพสต์" are creator language |
| 3 | User Control and Freedom | 3 | Back/sheets/viewer fine; logged-out Follow opens context-free login modal |
| 4 | Consistency and Standards | 2 | Post viewer shows grey "ร" letter avatar instead of shop photo; taste data ×3 (chips/About/menu card) |
| 5 | Error Prevention | 3 | Low-risk; login toast mentions ถูกใจ when user tapped Follow |
| 6 | Recognition Rather Than Recall | 3 | Post tiles have no caption |
| 7 | Flexibility and Efficiency | 2 | No contact/save-to-try; Menu/About split behind tabs |
| 8 | Aesthetic and Minimalist Design | 3 | Calm; ~600px header before food; 270px empty mascot cover |
| 9 | Error Recovery | 3 | Not-found has dino + back home; no search/nearby alternative |
| 10 | Help and Documentation | 2 | Seed disclaimer honest; "follow a shop" benefit unexplained |
| **Total** | | **26/40** | **Acceptable** |

## Design Specificity
Partly specific: dino/egg voice, BU distance, ฿ ranges, honest seed-post note. Structure is a generic creator profile (cover, avatar, follower count, stat box, tab grid). Food-stall answers (hours, what to order) absent; social zeros take prime spots.
Detector CLI: 8 findings / 5 rules (low-contrast legacy style.css #aaa, cramped-padding .ppu-role/.ppu-tabs, organic-clip-path ×3 + repeating-stripes = roulette egg CSS not on this page, dark-glow legacy). Runtime: nested-cards (ppu-stats in ppu-id, shops list, reviews empty, about) both themes; .eggtease bubble bounce/glow intermittent. 0 errors, 0 overflow, contrast all AA (min 4.97 light), no targets <44px.

## Priority Issues
1. [P1] Focused/last content hidden under fixed nav — first post tile focus 630–844 vs nav top 752; no scroll-padding-bottom. Fix: html scroll-padding-bottom = nav height + safe area; pane bottom padding. (/impeccable harden)
2. [P1] Page answers "who is this account" not "go eat here?" — "0 ผู้ติดตาม" + "ยังไม่มี รีวิว" under name; signature dish hidden in Menu tab. Fix: hide follower count at 0; surface menu card (signature dish) in header; hours/open status only if real data added. (/impeccable distill)
3. [P2] Follow logged-out → full login modal with generic toast (ถูกใจ/ติดตาม). Fix: copy names the action/shop. (/impeccable clarify)
4. [P2] Thin tabs + disclaimer at the peak — Menu 1 card, About 3 rows; beige seed note above photos louder than photos. Fix: fold Menu/About into one scroll or 2 tabs; demote seed note to small caption. (/impeccable distill)
5. [P3] Post viewer grey "ร" avatar; large empty cover band. Fix: pass shop avatar to viewer; shrink cover when none. (/impeccable polish)

## Persona Red Flags
Jordan: zeros read as dead shop; "ร้านไม่ได้โพสต์เอง" raises doubt; no hours. Casey: last post row under nav; egg bubble over content. Sam: focused post hidden under nav; tab focus ring clipped in tablist; nav lacks aria-current.

## Minor Observations
Taste data ×3; at 320 the egg overlaps chips/disclaimer row on first view; comment-empty text low contrast in post viewer; not-found offers no search. Note: Assessment A reported nav "ติดตาม" active — re-verified false on direct load (no item active).

## Questions to Consider
- What one sentence should a student at 11:50 outside BU see first?
- Does Follow mean anything when the shop doesn't post itself? Save/want-to-try instead?
- Should a street stall look like a menu board rather than a creator grid?
