// chimchim-vt.js
// ทรานซิชัน "การ์ดกลายเป็นหน้าร้าน" ระหว่างหน้า (Cross-document View Transitions ของเบราว์เซอร์)
// แตะการ์ด/ภาพร้านที่พาไป restaurant.html → ภาพในการ์ดขยายไปเป็นภาพใหญ่หัวหน้าร้าน · กดย้อนกลับ → ภาพหดกลับเข้าที่การ์ดเดิม
//
// ทำงานอย่างไร
// - CSS (chimchim-refresh.css) เปิด @view-transition { navigation: auto } ให้ทุกหน้า ส่วนอื่นของหน้าแค่จางเข้า/ออกเร็ว ๆ
// - ตอนออกจากหน้า (pageswap) ถ้าปลายทางคือหน้าร้าน: หาภาพในการ์ดที่ผู้ใช้เพิ่งแตะ แล้วตั้งชื่อ "shop-photo" ให้ภาพนั้น
//   จดที่อยู่รูปไว้ใน sessionStorage ให้หน้าร้านใส่รูปเดียวกันทันที (หน้าร้านโหลดข้อมูลร้านทีหลัง ภาพจะได้ไม่ว่างตอนขยาย)
// - ตอนหน้าร้านขึ้น (pagereveal) ตั้งชื่อเดียวกันให้ #rdImg — เบราว์เซอร์ขยายภาพจากตำแหน่งการ์ดไปตำแหน่งหัวหน้าร้านให้เอง
// - ย้อนกลับจากหน้าร้าน: หาภาพที่รูปเดียวกันในหน้าเดิม (ถ้ายังอยู่บนจอ) ให้ภาพหดกลับ ไม่เจอ = แค่จางเปลี่ยนหน้า
// ต้องโหลดใน <head> แบบไม่ defer (pagereveal เกิดก่อนเฟรมแรก) · เบราว์เซอร์ที่ไม่รองรับ = เปลี่ยนหน้าแบบเดิม ไม่พัง
// ผู้ใช้ที่ขอลดการเคลื่อนไหว = ปิดทรานซิชันใน CSS แล้ว (ไม่มี viewTransition ส่งมา โค้ดนี้จึงไม่ทำอะไร)
(function() {
	var KEY = "chimchim_vt_shop";
	var NAME = "shop-photo";
	var lastTap = null;

	document.addEventListener("pointerdown", function(e) { lastTap = e.target; }, true);
	document.addEventListener("keydown", function(e) {
		if (e.key === "Enter" || e.key === " ") lastTap = document.activeElement;
	}, true);

	function isShopPage(u) {
		return /\/restaurant\.html$/.test(u.pathname);
	}
	function save(v) {
		try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {}
	}
	function load() {
		try { return JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch (e) { return null; }
	}
	// พื้นที่ส่วนที่มองเห็นบนจอของภาพ (ภาพสไลด์ที่เลื่อนพ้นจอ/ซ่อนอยู่ = 0)
	function visibleArea(img) {
		if (!img || img.hidden || !img.getAttribute("src")) return 0;
		var r = img.getBoundingClientRect();
		var w = Math.min(r.right, window.innerWidth) - Math.max(r.left, 0);
		var h = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
		return w > 0 && h > 0 ? w * h : 0;
	}
	// ภาพของการ์ดที่แตะ: ไล่ขึ้นจากจุดที่แตะ หากล่องแรกที่มีภาพเห็นบนจอชัด ๆ แล้วเลือกภาพที่เห็นมากที่สุดในกล่องนั้น
	function cardImage(el) {
		for (var n = el, i = 0; n && n !== document.body && i < 8; n = n.parentElement, i++) {
			var imgs = n.tagName === "IMG" ? [n] : n.querySelectorAll ? n.querySelectorAll("img") : [];
			var best = null, bestA = 2500;
			Array.prototype.forEach.call(imgs, function(im) {
				var a = visibleArea(im);
				if (a > bestA) { bestA = a; best = im; }
			});
			if (best) return best;
		}
		return null;
	}
	function srcOf(img) {
		return img.currentSrc || img.src;
	}
	function nameUntilDone(el, vt) {
		el.style.viewTransitionName = NAME;
		var clear = function() { el.style.viewTransitionName = ""; };
		if (vt && vt.finished) vt.finished.then(clear, clear);
	}

	// ทรานซิชันถูกยกเลิกได้ตามปกติ (เช่น หน้าปลายทางไม่ได้เปิดทรานซิชัน) — รับไว้เงียบ ๆ ไม่ให้เป็น error ค้างในคอนโซล
	function quiet(vt) {
		if (!vt) return;
		["ready", "finished", "updateCallbackDone"].forEach(function(k) {
			if (vt[k] && vt[k].catch) vt[k].catch(function() {});
		});
	}
	window.addEventListener("pageswap", function(e) { quiet(e.viewTransition); });
	window.addEventListener("pagereveal", function(e) { quiet(e.viewTransition); });

	window.addEventListener("pageswap", function(e) {
		if (!e.viewTransition || !e.activation || !e.activation.entry) return;
		var to;
		try { to = new URL(e.activation.entry.url); } catch (err) { return; }
		if (isShopPage(to) && !isShopPage(location)) {
			var img = cardImage(lastTap);
			if (!img) return;
			img.style.viewTransitionName = NAME;
			save({ src: srcOf(img), to: to.search });
		} else if (isShopPage(location)) {
			// ออกจากหน้าร้าน (ย้อนกลับ/ไปหน้าอื่น) — ให้ภาพหัวหน้าร้านเป็นต้นทางของภาพที่หดกลับ
			var hero = document.getElementById("rdImg");
			var st = load();
			if (hero && st && visibleArea(hero)) hero.style.viewTransitionName = NAME;
		}
	});

	window.addEventListener("pagereveal", function(e) {
		if (!e.viewTransition) return;
		var st = load();
		if (!st) return;
		if (isShopPage(location)) {
			if (st.to !== location.search) return;
			var hero = document.getElementById("rdImg");
			if (!hero) return;
			if (!hero.getAttribute("src")) hero.src = st.src;
			nameUntilDone(hero, e.viewTransition);
			return;
		}
		// กลับมาจากหน้าร้าน: ภาพที่เป็นรูปเดียวกันและเห็นบนจอ = ปลายทางที่ภาพหดกลับเข้าไป
		var from = window.navigation && navigation.activation && navigation.activation.from;
		if (!from || !from.url) return;
		try { if (!isShopPage(new URL(from.url))) return; } catch (err) { return; }
		var match = null, bestA = 0;
		Array.prototype.forEach.call(document.images, function(im) {
			if (srcOf(im) !== st.src) return;
			var a = visibleArea(im);
			if (a > bestA) { bestA = a; match = im; }
		});
		if (match) nameUntilDone(match, e.viewTransition);
	});

	/* --- กลับมาแล้วอยู่ตำแหน่งเดิม (ย้อนกลับจากหน้าร้าน/หน้าอื่น) ---
	   หน้าเราสร้างรายการด้วย JS หลังโหลด เบราว์เซอร์เลยคืนตำแหน่งเลื่อนไม่ได้ (ตอนคืน หน้ายังสั้นอยู่) → เด้งไปบนสุด
	   จดตำแหน่งตอนออกจากหน้า แล้วตอนย้อนกลับมา รอให้หน้ายาวพอค่อยเลื่อนกลับ (ผู้ใช้เลื่อนเองก่อน = เลิก ไม่แย่งเลื่อน) */
	var SCROLL_KEY = "chimchim_scroll:" + location.pathname + location.search;
	window.addEventListener("pagehide", function() {
		try { sessionStorage.setItem(SCROLL_KEY, String(Math.round(window.scrollY))); } catch (e) {}
	});
	var navEntry = window.performance && performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
	if (navEntry && navEntry.type === "back_forward") {
		var want = 0;
		try { want = +sessionStorage.getItem(SCROLL_KEY) || 0; } catch (e) {}
		if (want > 0) {
			if ("scrollRestoration" in history) history.scrollRestoration = "manual";
			var stop = false, t0 = Date.now();
			var cancel = function() { stop = true; };
			["wheel", "touchstart", "keydown"].forEach(function(ev) { window.addEventListener(ev, cancel, { once: true, passive: true }); });
			(function tryRestore() {
				if (stop) return;
				var max = document.documentElement.scrollHeight - window.innerHeight;
				if (max >= want - 2) { window.scrollTo(0, want); return; }
				if (Date.now() - t0 > 2500) { window.scrollTo(0, Math.max(0, max)); return; }
				requestAnimationFrame(tryRestore);
			})();
		}
	}

	// ย้อนกลับแบบเบราว์เซอร์คืนหน้าเดิมจากแคช (bfcache) — ล้างชื่อที่ตั้งไว้ตอนออก ไม่ให้ค้างไปชนรอบหน้า
	window.addEventListener("pageshow", function(e) {
		if (!e.persisted) return;
		Array.prototype.forEach.call(document.querySelectorAll("img"), function(im) {
			if (im.style.viewTransitionName === NAME && !document.documentElement.matches(":active-view-transition")) im.style.viewTransitionName = "";
		});
	});
})();
