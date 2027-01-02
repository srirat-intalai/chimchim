// chimchim-shop.js
// หน้า Settings: สร้าง/แก้ไข "ร้านของฉัน" — รวมทั้งข้อมูลสำหรับ Match %/Discovery Feed/AI Finder
// (ราคา/ระยะทาง/หมวด/เมนูเด่น) และความสามารถแบบเพจร้าน (โพสต์รูป, สลับโพสต์ในนาม) ไว้ในที่เดียว
// เดิมแยกเป็น "เพจร้านอาหาร" (chimchim-page.js) กับ "ร้านของฉัน" คนละระบบกัน ตอนนี้รวมเป็นเอนทิตีเดียว
// (ร้านเก่า/เพจเก่าที่เคยแยกกันไว้ จะถูกรวมอัตโนมัติผ่าน migratePageIntoShop() ใน chimchim-core.js)
// บันทึกผ่าน createOrUpdateMyShop() ใน chimchim-core.js

(function() {
	var guestCard = document.getElementById("shopGuestCard");
	var formCard = document.getElementById("shopFormCard");
	var personaCard = document.getElementById("personaCard");
	if (!guestCard || !formCard) return;

	// ?newShop=1 = มาจากการ์ด "สร้างร้านของคุณฟรี" ในหน้าโปรไฟล์ / เมนูสลับโปรไฟล์ — ฟอร์มว่างสำหรับสร้างร้านใหม่ ไม่แก้ร้านเดิม
	// โหมดนี้เป็น "หน้าสร้างร้าน": ซ่อนการตั้งค่าอื่นทั้งหมด หัวหน้าเป็น "สร้างร้านของฉัน" (CSS body.is-createshop)
	// ?editShop=1 = มาจากปุ่ม "แก้ไขข้อมูลร้าน" ในโปรไฟล์ร้าน — หน้าแบบเดียวกัน แต่โหลดร้านเดิมมาแก้
	// หน้าตั้งค่าปกติไม่มีฟอร์มร้านแล้ว (ซ่อนด้วย CSS: body:not(.is-createshop) #shopFormCard)
	var qs = new URLSearchParams(window.location.search);
	var newShopMode = qs.get("newShop") === "1";
	var editShopMode = !newShopMode && qs.get("editShop") === "1";
	if (newShopMode || editShopMode) {
		var pageKey = newShopMode ? "shop.createTitle" : "shop.editMyShop";
		document.body.classList.add("is-createshop");
		var pageTitle = document.querySelector(".obstepnum");
		if (pageTitle) { pageTitle.setAttribute("data-i18n", pageKey); pageTitle.textContent = t(pageKey); }
		document.title = t(pageKey) + " - ChimChim";
	}

	var session = getSession();
	if (!session) {
		guestCard.hidden = false;
		return;
	}
	formCard.hidden = false;
	var myShop = newShopMode ? null : getMyShop();

	/* --- ตัวเลือกมหาวิทยาลัยใกล้เคียง --- */
	var uniSelect = document.getElementById("shopUni");
	มหาวิทยาลัยทั้งหมด.forEach(function(uni) {
		var opt = document.createElement("option");
		opt.value = uni;
		opt.textContent = uni;
		uniSelect.appendChild(opt);
	});

	/* --- อัปโหลดรูปเมนูเด่นเอง --- */
	wireImageUpload("shopImageFile", "shopImage", "shopImagePreviewImg", "shopImageUploadBox", myShop ? myShop.img : null);

	/* --- ตำแหน่งร้านจริง (บังคับ) — 2 ทาง: กด "ใช้ตำแหน่งปัจจุบัน" ตอนอยู่ที่ร้าน หรือวางลิงก์ Google Maps ของร้าน
	   ลิงก์เต็มดึงพิกัดในเครื่องได้เลย / ลิงก์ย่อ (maps.app.goo.gl) ให้ server.js เปิดปลายทางให้ (เบราว์เซอร์อ่านเองไม่ได้)
	   ทีมงานใช้ตำแหน่งนี้ตรวจว่าร้านมีอยู่จริง และผู้ชมเห็นระยะทางคำนวณสดจากตำแหน่งจริง (shopToร้าน() ใน core)
	   ไม่มีช่องกรอกระยะทางแล้ว — ระยะจากมหาลัย (ใช้เรียงร้านตอนผู้ชมไม่เปิดตำแหน่ง) คำนวณจากตำแหน่งนี้ให้เอง --- */
	var shopLat = myShop && typeof myShop.lat === "number" ? myShop.lat : null;
	var shopLng = myShop && typeof myShop.lng === "number" ? myShop.lng : null;
	var locBox = document.getElementById("shopLoc");
	var coordsEl = document.getElementById("shopMapCoords");
	var linkInput = document.getElementById("shopMapsLink");
	var linkBtn = document.getElementById("shopMapsLinkBtn");
	// ระยะจากตำแหน่งร้านถึงมหาลัยที่เลือก (เมตร ปัดหลักสิบ ไม่เกินเพดานในฐานข้อมูล) — ยังไม่มีตำแหน่ง = 0
	function pinDistanceFromUni() {
		var c = typeof มหาวิทยาลัยพิกัด !== "undefined" && มหาวิทยาลัยพิกัด[uniSelect.value];
		if (shopLat === null || !c) return 0;
		return Math.min(CHIMCHIM_SHOP_NUMBER_RULES.distance.max, Math.max(0, Math.round(ระยะทางฮาเวอร์ไซน์(shopLat, shopLng, c.lat, c.lng) / 10) * 10));
	}
	function showLocStatus(text, isError) {
		coordsEl.innerHTML = "";
		coordsEl.classList.toggle("is-error", !!isError);
		var span = document.createElement("span");
		span.textContent = text;
		coordsEl.appendChild(span);
		if (!isError && shopLat !== null) {
			var a = document.createElement("a");
			a.href = "https://www.google.com/maps/search/?api=1&query=" + shopLat + "," + shopLng;
			a.target = "_blank";
			a.rel = "noopener";
			a.textContent = t("shop.viewOnMaps");
			coordsEl.appendChild(document.createTextNode(" · "));
			coordsEl.appendChild(a);
		}
	}
	// เจ้าของเลือกมหาลัยเองแล้ว (หรือแก้ร้านเดิมที่มีมหาลัยอยู่แล้ว) = ไม่เลือกทับให้
	var uniTouched = !!(myShop && myShop.uni);
	uniSelect.addEventListener("change", function() { uniTouched = true; });
	// ปักหมุดร้านแล้ว → เลือกมหาลัยที่ใกล้ร้านที่สุดให้อัตโนมัติ (ไม่ต้องหาเองในรายการยาว) ยังเปลี่ยนเองได้
	function pickNearestUni() {
		if (uniTouched || shopLat === null || typeof มหาวิทยาลัยพิกัด === "undefined") return;
		var best = null, bestD = Infinity;
		Array.prototype.forEach.call(uniSelect.options, function(o) {
			var c = มหาวิทยาลัยพิกัด[o.value];
			if (!c) return;
			var d = ระยะทางฮาเวอร์ไซน์(shopLat, shopLng, c.lat, c.lng);
			if (d < bestD) { bestD = d; best = o.value; }
		});
		if (!best) return;
		uniSelect.value = best;
		uniSelect.classList.remove("is-invalid");
		var note = document.getElementById("shopUniAuto");
		if (note) { note.textContent = t("shop.uniAuto").replace("{uni}", best); note.hidden = false; }
	}
	function setShopLocation(lat, lng) {
		shopLat = Math.round(lat * 1e6) / 1e6;
		shopLng = Math.round(lng * 1e6) / 1e6;
		locBox.classList.remove("is-invalid");
		showLocStatus(t("shop.pinSet").replace("{lat}", shopLat.toFixed(5)).replace("{lng}", shopLng.toFixed(5)), false);
		pickNearestUni();
		if (typeof window.chimchimShopStepsRefresh === "function") window.chimchimShopStepsRefresh();
	}
	// ดึงพิกัดจากลิงก์ Google Maps / ข้อความพิกัด — คืน { lat, lng } หรือ null
	// !3d…!4d = พิกัดของหมุดร้านจริง (แม่นกว่า) / @lat,lng = จุดกึ่งกลางแผนที่ / ?q= ?query= ?ll= / "lat, lng" ตรง ๆ
	function parseMapsCoords(text) {
		var str = String(text || "");
		try { str = decodeURIComponent(str); } catch (e) {}
		var pats = [/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/, /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/, /[?&](?:q|query|ll|center|destination|daddr)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/, /^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/];
		for (var i = 0; i < pats.length; i++) {
			var m = pats[i].exec(str);
			if (m) {
				var lat = parseFloat(m[1]), lng = parseFloat(m[2]);
				if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) return { lat: lat, lng: lng };
			}
		}
		return null;
	}
	function isShortMapsLink(text) {
		return /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//i.test(String(text || "").trim());
	}
	function useMapsLink() {
		var raw = linkInput.value.trim();
		if (!raw) { linkInput.focus(); showLocStatus(t("shop.mapsLinkEmpty"), true); return; }
		var direct = parseMapsCoords(raw);
		if (direct) { setShopLocation(direct.lat, direct.lng); return; }
		if (!isShortMapsLink(raw) || typeof CHIMCHIM_AI_SERVER === "undefined") { showLocStatus(t("shop.mapsLinkNoCoords"), true); return; }
		linkBtn.disabled = true;
		showLocStatus(t("shop.mapsLinkResolving"), false);
		fetch(CHIMCHIM_AI_SERVER + "/api/resolve-maps-link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: raw }) })
			.then(function(res) { return res.ok ? res.json() : null; })
			.catch(function() { return null; })
			.then(function(data) {
				linkBtn.disabled = false;
				var found = data && data.url ? parseMapsCoords(data.url) : null;
				if (found) setShopLocation(found.lat, found.lng);
				else showLocStatus(t(data ? "shop.mapsLinkNoCoords" : "shop.mapsLinkServerDown"), true);
			});
	}
	linkBtn.addEventListener("click", useMapsLink);
	linkInput.addEventListener("keydown", function(e) {
		if (e.key === "Enter") { e.preventDefault(); useMapsLink(); }
	});
	var useLocationBtn = document.getElementById("shopUseLocationBtn");
	useLocationBtn.addEventListener("click", function() {
		useLocationBtn.disabled = true;
		ขอตำแหน่งผู้ใช้().then(function(loc) {
			useLocationBtn.disabled = false;
			setShopLocation(loc.lat, loc.lng);
		}).catch(function() {
			useLocationBtn.disabled = false;
			showLocStatus(t("shop.locationFailedHint"), true);
		});
	});
	function initShopLocation() {
		if (shopLat !== null) setShopLocation(shopLat, shopLng);
		else showLocStatus(t("shop.pinNotSet"), false);
	}

	/* --- สถานะตรวจร้าน (ร้านที่สร้างแล้ว) — ถามสถานะล่าสุดจากฐานข้อมูล บัญชีทดลองในเครื่องบอกตรง ๆ ว่าไม่ได้ส่งตรวจ --- */
	var REVIEW_ICON = { pending: "fa-hourglass-half", approved: "fa-circle-check", rejected: "fa-circle-exclamation" };
	function showShopStatus(status, note) {
		var box = document.getElementById("shopStatus");
		box.hidden = false;
		box.className = "shopstatus is-" + status;
		document.getElementById("shopStatusIcon").className = "fas " + (REVIEW_ICON[status] || "fa-circle-info");
		document.getElementById("shopStatusTitle").textContent = t("shop.statusTitle_" + status);
		document.getElementById("shopStatusText").textContent = t("shop.review_" + status) + (status === "rejected" && note ? " — " + note : "");
	}
	function refreshShopStatus(shop) {
		if (!shop) { document.getElementById("shopStatus").hidden = true; return; }
		if (!(typeof ต้องบันทึกขึ้นเซิร์ฟเวอร์ === "function" && ต้องบันทึกขึ้นเซิร์ฟเวอร์())) { showShopStatus("local"); return; }
		showShopStatus(shop.reviewStatus || "pending", shop.reviewNote);
		Promise.resolve(sbClient.from("shops").select("review_status, review_note").eq("id", shop.numId).single()).then(function(res) {
			if (!res.error && res.data) showShopStatus(res.data.review_status || "pending", res.data.review_note);
		}).catch(function() {});
	}

	/* --- หมวดอาหารแบบพิมพ์ค้นหาได้ (ไทย/อังกฤษ) ---
	   <select id="shopCat"> เดิมยังเป็นที่เก็บค่าจริง (ซ่อนไว้) ค่าที่บันทึก = value ของ option = ชื่อหมวดภาษาไทยตามเดิม
	   รายการสร้างจาก option ใน select ทุกตัว (หมวดเดิมไม่หาย) คำค้น = ชื่อหมวด + ชื่อใน CHIMCHIM_CAT_LABEL + CHIMCHIM_CAT_SEARCH
	   พิมพ์แล้วไม่ได้เลือก = ไม่เปลี่ยนหมวด (ออกจากช่องแล้วกลับเป็นหมวดเดิม) --- */
	// ตัวพิมพ์เล็ก ตัดช่องว่างเกิน ไม่สนวรรณยุกต์ไทย (หมาล่า = หม่าล่า, สเต็ก = สเต๊ก)
	function catNorm(str) {
		return String(str || "").toLowerCase().replace(/[\u0E48-\u0E4B]/g, "").replace(/\s+/g, " ").trim();
	}
	// คำไทยไม่มีช่องว่างคั่น → หาแบบมีคำนี้อยู่ในคำค้น / คำอังกฤษ → ต้องเป็นต้นคำ (กัน "ice" ไปเจอ "rice", "tea" เจอ "steak")
	function catTokenMatches(token, term) {
		if (/[\u0E00-\u0E7F]/.test(token)) return term.indexOf(token) !== -1;
		return term.split(/[\s\/\-]+/).some(function(w) { return w.indexOf(token) === 0; }) || term.indexOf(token) === 0;
	}
	function catSearch(items, query) {
		var q = catNorm(query);
		if (!q) return items.slice();
		var tokens = q.split(" ");
		var scored = [];
		items.forEach(function(item, order) {
			// ทุกคำที่พิมพ์ต้องเจอในคำค้นสักคำของหมวดนี้ (พิมพ์ไทยปนอังกฤษได้ เช่น "อาหาร japan")
			if (!tokens.every(function(tok) { return item.terms.some(function(term) { return catTokenMatches(tok, term); }); })) return;
			var score = 3;
			if (item.terms.some(function(term) { return term === q; })) score = 0;          // ตรงชื่อ/คำค้นทั้งคำ
			else if (catNorm(item.label).indexOf(q) === 0 || catNorm(item.value).indexOf(q) === 0) score = 1; // ชื่อขึ้นต้นด้วยคำที่พิมพ์
			else if (item.terms.some(function(term) { return term.indexOf(q) === 0; })) score = 2;
			scored.push({ item: item, score: score, order: order });
		});
		scored.sort(function(a, b) { return a.score - b.score || a.order - b.order; });
		return scored.map(function(x) { return x.item; });
	}
	function wireCategorySearch(select) {
		if (!select || select.dataset.searchWired) return;
		select.dataset.searchWired = "1";
		var items = [];
		Array.prototype.forEach.call(select.options, function(opt) {
			if (!opt.value) return; // ตัวเลือกว่าง "เลือกหมวดอาหาร" = ยังไม่ได้เลือก ไม่ใช่หมวด
			var group = opt.parentNode && opt.parentNode.tagName === "OPTGROUP" ? opt.parentNode : null;
			var value = opt.value;
			var emoji = (opt.textContent.match(/^\s*(\S+)\s/) || [])[1];
			var label = catLabel(value);
			var terms = [value, label, opt.textContent, CHIMCHIM_CAT_LABEL.en[value], CHIMCHIM_CAT_LABEL.th[value]].concat(CHIMCHIM_CAT_SEARCH[value] || [])
				.filter(Boolean).map(catNorm);
			items.push({
				value: value,
				label: label,
				display: (emoji && !/[\u0E00-\u0E7Fa-z]/i.test(emoji) ? emoji + " " : "") + label,
				group: group ? (group.getAttribute("data-group-key") ? t(group.getAttribute("data-group-key")) : group.label) : "",
				terms: terms
			});
		});

		var wrap = document.createElement("div");
		wrap.className = "catcombo";
		var listId = select.id + "List";
		wrap.innerHTML =
			'<input class="fctrl catcombo-input" type="text" id="' + select.id + 'Search" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="' + listId + '" autocomplete="off" autocapitalize="off" spellcheck="false"/>' +
			'<i class="fas fa-chevron-down catcombo-caret" aria-hidden="true"></i>' +
			'<ul class="catcombo-list" id="' + listId + '" role="listbox" hidden></ul>' +
			'<span class="catcombo-status" aria-live="polite"></span>';
		select.parentNode.insertBefore(wrap, select);
		select.classList.add("catcombo-native");
		select.setAttribute("aria-hidden", "true");
		select.tabIndex = -1;
		var input = wrap.querySelector("input");
		var list = wrap.querySelector("ul");
		var status = wrap.querySelector(".catcombo-status");
		input.placeholder = t("shop.catSearchPlaceholder");
		// ป้าย "หมวดอาหาร" เดิมผูกกับช่องค้นหาให้โปรแกรมอ่านหน้าจออ่านชื่อช่องถูก
		var labelEl = wrap.previousElementSibling;
		if (labelEl && labelEl.classList.contains("flbl")) {
			labelEl.id = labelEl.id || select.id + "Label";
			labelEl.setAttribute("for", input.id);
			list.setAttribute("aria-labelledby", labelEl.id);
		}

		var shown = [];
		var active = -1;
		function current() {
			return items.filter(function(it) { return it.value === select.value; })[0] || null;
		}
		function showSelected() {
			var cur = current();
			input.value = cur ? cur.display : "";
		}
		function setActive(i) {
			var opts = list.querySelectorAll('[role="option"]');
			if (!opts.length) { active = -1; input.removeAttribute("aria-activedescendant"); return; }
			active = Math.max(0, Math.min(i, opts.length - 1));
			opts.forEach(function(o, k) {
				o.classList.toggle("is-active", k === active);
				o.setAttribute("aria-selected", o.getAttribute("data-value") === select.value ? "true" : "false");
			});
			input.setAttribute("aria-activedescendant", opts[active].id);
			opts[active].scrollIntoView({ block: "nearest" });
		}
		function render(query) {
			shown = catSearch(items, query);
			list.innerHTML = "";
			var grouped = !catNorm(query); // ยังไม่พิมพ์ = แสดงทั้งหมดเป็นกลุ่มเหมือน dropdown เดิม
			var lastGroup = null;
			shown.forEach(function(it, k) {
				if (grouped && it.group && it.group !== lastGroup) {
					lastGroup = it.group;
					var h = document.createElement("li");
					h.className = "catcombo-group";
					h.setAttribute("role", "presentation");
					h.textContent = it.group;
					list.appendChild(h);
				}
				var li = document.createElement("li");
				li.id = listId + "-" + k;
				li.className = "catcombo-opt" + (it.value === select.value ? " is-selected" : "");
				li.setAttribute("role", "option");
				li.setAttribute("data-value", it.value);
				li.textContent = it.display;
				if (it.value === select.value) {
					var tick = document.createElement("i");
					tick.className = "fas fa-check";
					tick.setAttribute("aria-hidden", "true");
					li.appendChild(tick);
				}
				list.appendChild(li);
			});
			if (!shown.length) {
				var empty = document.createElement("li");
				empty.className = "catcombo-empty";
				empty.setAttribute("role", "presentation");
				empty.textContent = t("shop.catNoMatch");
				list.appendChild(empty);
			}
			status.textContent = shown.length ? t("shop.catResults").replace("{n}", shown.length) : t("shop.catNoMatch");
			// ไม่ได้พิมพ์: ชี้ที่หมวดที่เลือกอยู่ / พิมพ์แล้ว: ชี้ผลแรก (ตรงที่สุด) ให้กด Enter เลือกได้เลย
			var selIdx = shown.indexOf(current());
			setActive(grouped && selIdx !== -1 ? selIdx : 0);
		}
		function open(query) {
			var wasHidden = list.hidden;
			list.hidden = false;
			wrap.classList.add("is-open");
			input.setAttribute("aria-expanded", "true");
			render(query);
			// ช่องอยู่ใกล้ขอบล่างจอ (บนมือถือเจอบ่อย) → เลื่อนหน้าให้เห็นรายการทั้งหมด ไม่ยื่นหลุดจอ
			if (wasHidden) setTimeout(function() { if (!list.hidden) list.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, 0);
		}
		function close(revert) {
			list.hidden = true;
			wrap.classList.remove("is-open");
			input.setAttribute("aria-expanded", "false");
			input.removeAttribute("aria-activedescendant");
			if (revert) showSelected(); // พิมพ์แล้วไม่ได้เลือก = หมวดเดิม
		}
		function choose(value) {
			if (select.value !== value) {
				select.value = value;
				select.dispatchEvent(new Event("change", { bubbles: true }));
			}
			showSelected();
			close(false);
		}

		input.addEventListener("focus", function() {
			open("");
			input.select(); // พิมพ์ทับชื่อหมวดเดิมได้ทันที
		});
		input.addEventListener("click", function() { if (list.hidden) open(""); });
		input.addEventListener("input", function() { open(input.value); });
		input.addEventListener("keydown", function(e) {
			if (e.key === "ArrowDown" || e.key === "ArrowUp") {
				e.preventDefault();
				if (list.hidden) { open(""); return; }
				setActive(active + (e.key === "ArrowDown" ? 1 : -1));
			} else if (e.key === "Enter") {
				if (list.hidden) return;
				e.preventDefault(); // ไม่ส่งฟอร์มตอนกำลังเลือกหมวด
				if (shown[active]) choose(shown[active].value);
			} else if (e.key === "Escape") {
				if (!list.hidden) { e.preventDefault(); close(true); }
			} else if (e.key === "Tab") {
				close(true);
			}
		});
		// mousedown แทน click — เลือกได้ก่อนช่องเสียโฟกัส (ไม่งั้น blur ปิดรายการไปก่อน)
		list.addEventListener("mousedown", function(e) {
			e.preventDefault();
			var li = e.target.closest('[role="option"]');
			if (li) choose(li.getAttribute("data-value"));
		});
		input.addEventListener("blur", function() { close(true); });
		wrap.querySelector(".catcombo-caret").addEventListener("mousedown", function(e) {
			e.preventDefault();
			if (list.hidden) input.focus(); else close(true);
		});
		select.addEventListener("change", showSelected); // เผื่อมีโค้ดอื่นตั้งค่า select
		showSelected();
	}

	/* --- เวลาเปิด-ปิด: 2 ช่อง <input type="time"> (มือถือเปิดวงล้อเลือกเวลา) → รวมเป็นข้อความใน #shopHours "10:00 – 20:00"
	   รูปแบบเดียวกับที่ร้านเดิมพิมพ์ไว้ หน้าอื่น/AI อ่านค่าเดิมได้ไม่ต้องแก้ · ปิดหลังเที่ยงคืนได้ (เช่น 18:00 – 02:00) บอกใต้ช่อง
	   ร้านเดิมที่พิมพ์เวลาแบบอ่านไม่ออก (เช่น "ทุกวัน 10 โมง") = คงข้อความเดิมไว้ บอกให้เห็น แล้วเลือกใหม่ทับได้ --- */
	var hoursOpen = document.getElementById("shopHoursOpen");
	var hoursClose = document.getElementById("shopHoursClose");
	var hoursHidden = document.getElementById("shopHours");
	var hoursNote = document.getElementById("shopHoursNote");
	var hoursLegacy = "";
	function hoursNoteText(text) { hoursNote.textContent = text || ""; hoursNote.hidden = !text; }
	/* วันหยุดประจำสัปดาห์: ปุ่มเลือกวัน 7 ปุ่ม (จ.–อา.) → ต่อท้ายข้อความเวลา "10:00 – 20:00 · หยุดทุกวันจันทร์, อังคาร"
	   ข้อความเก็บตามภาษาที่เจ้าของร้านใช้ตอนบันทึก (เหมือนชื่อร้าน/โปรโมชัน) · ตอนโหลดอ่านชื่อวันได้ทั้งไทยและอังกฤษ
	   หยุดครบ 7 วันไม่ได้ (ร้านต้องเปิดอย่างน้อย 1 วัน) */
	var DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
	var DAY_NAMES = {
		th: { mon: "จันทร์", tue: "อังคาร", wed: "พุธ", thu: "พฤหัสบดี", fri: "ศุกร์", sat: "เสาร์", sun: "อาทิตย์" },
		en: { mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat", sun: "Sun" }
	};
	var daysOffBox = document.getElementById("shopDaysOff");
	var daysOff = {};
	function daysOffText() {
		var on = DAY_KEYS.filter(function(k) { return daysOff[k]; });
		if (!on.length) return "";
		var lang = typeof getLang === "function" && getLang() === "en" ? "en" : "th";
		return t("shop.daysOffFmt").replace("{days}", on.map(function(k) { return DAY_NAMES[lang][k]; }).join(", "));
	}
	function paintDaysOff() {
		if (!daysOffBox) return;
		daysOffBox.querySelectorAll("button[data-day]").forEach(function(b) {
			var on = !!daysOff[b.getAttribute("data-day")];
			b.classList.toggle("is-on", on);
			b.setAttribute("aria-pressed", on ? "true" : "false");
		});
	}
	if (daysOffBox) {
		daysOffBox.innerHTML = DAY_KEYS.map(function(k) {
			return '<button type="button" class="daysoff-day" data-day="' + k + '" aria-pressed="false" aria-label="' + escapeHtml(t("shop.day." + k)) + '">' + escapeHtml(t("shop.dayShort." + k)) + "</button>";
		}).join("");
		daysOffBox.addEventListener("click", function(e) {
			var b = e.target.closest("button[data-day]");
			if (!b) return;
			var k = b.getAttribute("data-day");
			if (!daysOff[k] && DAY_KEYS.filter(function(d) { return daysOff[d]; }).length >= 6) {
				hoursNoteText(t("shop.daysOffAll"));
				return;
			}
			daysOff[k] = !daysOff[k];
			paintDaysOff();
			syncHours();
		});
	}
	function syncHours() {
		var o = hoursOpen.value, c = hoursClose.value;
		[hoursOpen, hoursClose].forEach(function(el) { if (el.value) el.classList.remove("is-invalid"); });
		if (o && c && o === c) { hoursHidden.value = ""; hoursNoteText(t("shop.hoursSame")); return; }
		if (o && c) {
			var off = daysOffText();
			hoursHidden.value = o + " – " + c + (off ? " · " + off : "");
			hoursNoteText(c < o ? t("shop.hoursOvernight") : "");
			return;
		}
		hoursHidden.value = o || c ? "" : hoursLegacy; // เลือกไปช่องเดียว = ยังไม่ครบ
		hoursNoteText(!o && !c && hoursLegacy ? t("shop.hoursLegacy").replace("{text}", hoursLegacy) : "");
	}
	function hoursMissingId() { return hoursOpen.value ? "shopHoursClose" : "shopHoursOpen"; }
	window.chimchimLoadHours = function(text) {
		var m = String(text || "").match(/(\d{1,2})\s*[:.]\s*(\d{2})[^\d]+?(\d{1,2})\s*[:.]\s*(\d{2})/);
		var pad = function(h, mm) { h = +h; return h > 23 || +mm > 59 ? "" : (h < 10 ? "0" : "") + h + ":" + mm; };
		var o = m ? pad(m[1], m[2]) : "", c = m ? pad(m[3], m[4]) : "";
		// วันหยุดที่บันทึกไว้หลัง " · " (ชื่อวันไทยหรืออังกฤษ)
		daysOff = {};
		var rest = m ? String(text).slice(String(text).indexOf(m[0]) + m[0].length) : "";
		DAY_KEYS.forEach(function(k) {
			if (rest.indexOf(DAY_NAMES.th[k]) !== -1 || new RegExp("\\b" + DAY_NAMES.en[k] + "\\b", "i").test(rest)) daysOff[k] = true;
		});
		paintDaysOff();
		hoursOpen.value = o && c ? o : "";
		hoursClose.value = o && c ? c : "";
		hoursLegacy = o && c ? "" : String(text || "").trim();
		syncHours();
	};
	hoursOpen.addEventListener("input", syncHours);
	hoursClose.addEventListener("input", syncHours);
	hoursOpen.addEventListener("change", syncHours);
	// แตะตรงไหนของช่องก็เปิดตัวเลือกเวลา (Chrome บนคอม/Android เปิดให้เฉพาะตอนแตะไอคอนนาฬิกา — iPhone เปิดวงล้อเองอยู่แล้ว)
	[hoursOpen, hoursClose].forEach(function(el) {
		el.addEventListener("click", function() { try { if (el.showPicker) el.showPicker(); } catch (e) {} });
	});
	hoursClose.addEventListener("change", syncHours);

	/* --- ช่องตัวเลข (ราคาต่ำ/ราคาสูง) — ไม่มีปุ่มลูกศร (type="text" + inputmode="numeric")
	   รับแบบยืดหยุ่น (กฎของ Postel): เลขไทย/เลขเต็มความกว้าง แปลงเป็น 0-9 · ฿ บาท จุลภาค ช่องว่าง ตัดทิ้ง · .00 ท้ายตัดทิ้ง
	   (normalizeNumberText ใน core — ใช้ทั้งตอนพิมพ์/วาง และตอนตรวจก่อนบันทึก) เช่น "฿1,200" → 1200 · "๔๐ บาท" → 40
	   ตัวอักษรอื่น/ทศนิยมจริง (เช่น 12.5) = ขอบแดงและข้อความเตือนใต้ช่อง แล้วคืนค่าที่ถูกล่าสุด แก้จนถูกแล้วเตือนหายเอง
	   ลบจนว่างได้ระหว่างพิมพ์ (ไม่เติม 0 ให้เอง) — ช่องว่าง/ช่วงค่า/ราคาต่ำ>สูง ตรวจตอนออกจากช่องและตอนบันทึก --- */
	var NUM_FIELDS = { shopPriceLow: "priceLow", shopPriceHigh: "priceHigh" };
	function numError(input, text) {
		var errEl = document.getElementById(input.id + "Err");
		input.classList.toggle("is-invalid", !!text);
		input.setAttribute("aria-invalid", text ? "true" : "false");
		if (errEl) errEl.textContent = text || "";
	}
	function numMessage(r) {
		return t(r.key).replace("{min}", r.min).replace("{max}", r.max);
	}
	// ใส่จุลภาคหลักพันให้เองระหว่างพิมพ์ (1200 → 1,200) — ค่าที่บันทึกยังเป็นตัวเลขล้วน (normalizeNumberText ตัดจุลภาคทิ้ง)
	var NUM_MAX_DIGITS = 6; // สูงสุด 100,000 ตามกฎ CHIMCHIM_SHOP_NUMBER_RULES
	function withCommas(digits) { return String(digits).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
	// เขียนค่าใหม่แล้ววางเคอร์เซอร์ไว้หลัง "ตัวเลขตัวที่ n" เดิม (จุลภาคที่งอกขึ้น/หายไปไม่ทำให้เคอร์เซอร์กระโดด)
	function setGrouped(input, digits, digitsBeforeCaret) {
		var out = withCommas(digits);
		input.value = out;
		var pos = 0, seen = 0;
		while (pos < out.length && seen < digitsBeforeCaret) { if (/\d/.test(out[pos])) seen++; pos++; }
		try { if (document.activeElement === input) input.setSelectionRange(pos, pos); } catch (e) {}
	}
	window.chimchimFormatPriceInput = function(input) { // ใช้ตอนโหลดร้านเดิมมาแก้
		var d = normalizeNumberText(input.value);
		if (/^\d+$/.test(d)) input.value = withCommas(d);
	};
	Object.keys(NUM_FIELDS).forEach(function(id) {
		var input = document.getElementById(id);
		var lastValid = "";
		var digitsWarn = false;
		// ค่าที่ใส่จากโค้ด (โหลดร้านเดิมมาแก้) ไม่ยิง input event — จำค่าตอนเริ่มแก้แทน
		input.addEventListener("focus", function() { if (/^[\d,]*$/.test(input.value)) lastValid = input.value; });
		// ลบข้ามจุลภาค: Backspace หลัง "," / Delete หน้า "," = ลบตัวเลขถัดไปแทน (ไม่งั้นจุลภาคหายแล้วงอกกลับ ดูเหมือนกดไม่ติด)
		input.addEventListener("keydown", function(e) {
			var p0 = input.selectionStart;
			if (p0 !== input.selectionEnd || p0 == null) return;
			if (e.key === "Backspace" && input.value.charAt(p0 - 1) === ",") input.setSelectionRange(p0 - 1, p0 - 1);
			else if (e.key === "Delete" && input.value.charAt(p0) === ",") input.setSelectionRange(p0 + 1, p0 + 1);
		});
		function warnDigits() {
			digitsWarn = true;
			numError(input, t("shop.numOnlyDigits"));
		}
		// รับแบบยืดหยุ่น: พิมพ์/วาง เลขไทย ฿ บาท จุลภาค ได้ — แปลงเป็นตัวเลขล้วนให้เอง (normalizeNumberText ใน core)
		// เตือนเฉพาะเมื่อมีตัวอักษรที่แปลงไม่ได้จริง ๆ (เช่น ตัวอักษร/ทศนิยม) แล้วคืนค่าที่ถูกล่าสุด
		input.addEventListener("paste", function(e) {
			var text = ((e.clipboardData || window.clipboardData) || { getData: function() { return ""; } }).getData("text");
			var clean = normalizeNumberText(String(text || "").trim());
			e.preventDefault();
			if (!/^\d+$/.test(clean)) { warnDigits(); return; }
			var start = input.selectionStart, end = input.selectionEnd;
			var next = input.value.slice(0, start) + clean + input.value.slice(end);
			if (normalizeNumberText(next).length > NUM_MAX_DIGITS) { warnDigits(); return; }
			input.value = next;
			input.setSelectionRange(start + clean.length, start + clean.length);
			input.dispatchEvent(new Event("input", { bubbles: true }));
		});
		input.addEventListener("input", function() {
			var clean = normalizeNumberText(input.value);
			if (!/^\d*$/.test(clean) || clean.length > NUM_MAX_DIGITS) {
				input.value = lastValid;
				warnDigits();
				return;
			}
			clean = clean.replace(/^0+(?=\d)/, ""); // 0050 → 50
			var caret = input.selectionStart == null ? input.value.length : input.selectionStart;
			var digitsBefore = normalizeNumberText(input.value.slice(0, caret)).length;
			if (withCommas(clean) !== input.value) setGrouped(input, clean, Math.min(digitsBefore, clean.length));
			lastValid = input.value;
			if (digitsWarn || input.classList.contains("is-invalid")) {
				digitsWarn = false;
				numError(input, "");
			}
		});
		input.addEventListener("blur", function() {
			// ปล่อยว่างไว้ก่อนได้ — บังคับกรอกตอนบันทึก
			if (input.value !== "") {
				var r = checkShopNumber(NUM_FIELDS[id], input.value);
				numError(input, r.ok ? "" : numMessage(r));
				if (!r.ok) return;
			}
			// ราคาต่ำ > ราคาสูง (เมื่อกรอกถูกทั้งสองช่อง) → เตือนที่ช่องราคาต่ำ / แก้แล้วเตือนนี้หาย
			var low = document.getElementById("shopPriceLow"), high = document.getElementById("shopPriceHigh");
			var lo = checkShopNumber("priceLow", low.value), hi = checkShopNumber("priceHigh", high.value);
			if (lo.ok && hi.ok) numError(low, lo.value > hi.value ? t("shop.priceOrderError") : "");
		});
	});
	// ตรวจทุกช่องตัวเลขก่อนบันทึก — คืนค่าตัวเลขจริง หรือ null (พร้อมเตือนสีแดงที่ช่องแรกที่ผิด)
	function readShopNumbers() {
		Object.keys(NUM_FIELDS).forEach(function(id) { numError(document.getElementById(id), ""); });
		var raw = {
			priceLow: document.getElementById("shopPriceLow").value,
			priceHigh: document.getElementById("shopPriceHigh").value,
			distance: String(pinDistanceFromUni())
		};
		var r = validateShopNumbers(raw);
		if (r.ok) return r.values;
		var badId = Object.keys(NUM_FIELDS).filter(function(id) { return NUM_FIELDS[id] === r.field; })[0];
		var bad = badId && document.getElementById(badId);
		if (!bad) { // ระยะทางคำนวณจากหมุด ไม่มีช่องให้เตือน — บอกที่กล่องข้อความแทน
			var errBox = document.getElementById("shopErr");
			errBox.textContent = numMessage(r);
			errBox.classList.add("show");
			return null;
		}
		numError(bad, numMessage(r));
		bad.focus();
		return null;
	}

	function refreshViewLink(shop) {
		var viewLink = document.getElementById("shopViewLink");
		if (!shop) {
			viewLink.hidden = true;
			return;
		}
		viewLink.hidden = false;
		viewLink.href = "restaurant.html?id=" + shop.numId;
	}

	/* --- ลบร้านของฉัน — ลบทิ้งทั้งเครื่องนี้และ Supabase จริง (โพสต์ในนามร้านนี้จะถูกลบตามไปด้วยอัตโนมัติ
	   ผ่าน on delete cascade ฝั่ง Supabase) มีป๊อปอัพยืนยันก่อนเสมอเพราะเป็นการลบที่กู้คืนไม่ได้ --- */
	var deleteBtn = document.getElementById("shopDeleteBtn");
	function refreshDeleteBtn(shop) {
		if (!deleteBtn) return;
		deleteBtn.hidden = !shop;
	}
	if (deleteBtn) {
		deleteBtn.addEventListener("click", function() {
			// หน้าต่างยืนยันของแอป (แบบเดียวกับลบโพสต์/คอมเมนต์/รีวิว) — โชว์รูปร้านให้แน่ใจว่าลบร้านที่ถูก
			var shop = typeof getMyShop === "function" ? getMyShop() : null;
			showConfirmDialog({
				title: t("shop.deleteTitle"),
				message: (shop && shop.name ? "“" + shop.name + "” — " : "") + t("shop.confirmDelete"),
				confirmText: t("shop.deleteMyShop"),
				image: shop && shop.img ? shop.img : null,
				icon: "store-slash"
			}).then(function(yes) {
				if (!yes) return;
				deleteMyShop();
				showToast(t("shop.deletedToast"));
				setTimeout(function() { window.location.reload(); }, 400);
			});
		});
	}

	/* --- โพสต์ในนาม (= โปรไฟล์ที่ใช้งานอยู่) — แสดงโปรไฟล์ปัจจุบัน แตะเพื่อเปิดเมนูสลับโปรไฟล์ตัวเดียวกับหน้าโปรไฟล์ --- */
	function refreshPersonaUI(shop) {
		if (!personaCard) return;
		if (!shop) {
			personaCard.hidden = true;
			return;
		}
		personaCard.hidden = false;
		var me = getMe() || session;
		var active = getActivePersona();
		var activeShop = active === "self" ? null : getMyShopsForDisplay().filter(function(s) { return String(s.numId) === active; })[0];
		var name = activeShop ? activeShop.name : me.name;
		var img = activeShop ? activeShop.img : me.avatar;
		var av = document.getElementById("personaAvatar");
		av.style.backgroundImage = img && cssUrl(img) ? "url('" + cssUrl(img) + "')" : "";
		av.textContent = img && cssUrl(img) ? "" : (name || "?").charAt(0).toUpperCase();
		document.getElementById("personaPageLabel").textContent = t("profile.postingAsName").replace("{name}", name);
	}

	if (myShop) {
		var titleEl = document.getElementById("shopFormTitle");
		titleEl.setAttribute("data-i18n", "shop.editMyShop");
		titleEl.textContent = t("shop.editMyShop");
		document.getElementById("shopName").value = myShop.name;
		document.getElementById("shopDish").value = myShop.dish;
		// หมวดเก่าที่ไม่มีในรายการแล้ว (เช่น "ข้าว" จากระบบก่อน) — เพิ่มเป็นตัวเลือกไว้ ไม่ให้ select เด้งไปหมวดแรก
		// แล้วบันทึกทับหมวดจริงของร้านโดยไม่รู้ตัว
		var catSelect = document.getElementById("shopCat");
		if (myShop.cat && !Array.prototype.some.call(catSelect.options, function(o) { return o.value === myShop.cat; })) {
			var keepOpt = document.createElement("option");
			keepOpt.value = myShop.cat;
			keepOpt.textContent = myShop.cat;
			catSelect.appendChild(keepOpt);
		}
		catSelect.value = myShop.cat;
		document.getElementById("shopPriceLow").value = myShop.priceLow;
		document.getElementById("shopPriceHigh").value = myShop.priceHigh;
		["shopPriceLow", "shopPriceHigh"].forEach(function(id) { if (window.chimchimFormatPriceInput) chimchimFormatPriceInput(document.getElementById(id)); });
		document.getElementById("shopUni").value = myShop.uni;
		document.getElementById("shopDesc").value = myShop.desc || "";
		document.getElementById("shopHours").value = myShop.hours || "";
		if (window.chimchimLoadHours) chimchimLoadHours(myShop.hours || "");
		document.getElementById("shopPromo").value = myShop.promo || "";
		document.getElementById("shopSubmitBtn").innerHTML = '<i class="fas fa-floppy-disk"></i><span>' + t("shop.saveChanges") + "</span>";
	}
	wireCategorySearch(document.getElementById("shopCat"));
	initShopLocation();
	refreshShopStatus(myShop);

	if (newShopMode) {
		// หัวหน้าเขียนว่า "สร้างร้านของฉัน" อยู่แล้ว — ไม่ต้องมีหัวการ์ดชื่อซ้ำอีกชื่อ
		var newTitleEl = document.getElementById("shopFormTitle");
		newTitleEl.parentNode.hidden = true;
		document.getElementById("shopSubmitBtn").innerHTML = '<i class="fas fa-store"></i><span>' + escapeHtml(t("shop.createShopBtn")) + "</span>";
		// หน้าสร้างร้านมีแค่ฟอร์มนี้แล้ว ไม่ต้องเลื่อนหา (ให้เห็นหัวหน้า "สร้างร้านของฉัน" กับปุ่มย้อนกลับ)
	}
	refreshViewLink(myShop);
	refreshPersonaUI(newShopMode ? getMyShop() : myShop);
	refreshDeleteBtn(myShop);

	/* --- ฟอร์มสร้าง/แก้ร้านแบบทีละขั้น (ข้อมูลร้าน → ที่ตั้ง → เวลาเปิด) — เห็นทีละขั้น ไม่โผล่ทั้งฟอร์มพร้อมกัน
	   "ถัดไป" ตรวจเฉพาะช่องบังคับของขั้นนั้น (เตือนแดงเฉพาะช่องในขั้นนั้น) · ขั้นสุดท้ายถึงมีปุ่มบันทึกร้าน
	   แถบขั้นตอนด้านบน: ขั้นที่ครบแล้วขึ้นเครื่องหมายถูก แตะย้อนไปขั้นก่อนหน้าได้เสมอ ไปข้างหน้าได้ถ้าขั้นก่อนหน้าครบ --- */
	(function() {
		var stepsEl = document.getElementById("shopSteps");
		var form = document.getElementById("shopForm");
		if (!stepsEl || !form) return;
		var errBox = document.getElementById("shopErr");
		var nav = document.getElementById("shopNav");
		var backBtn = document.getElementById("shopBackBtn");
		var nextBtn = document.getElementById("shopNextBtn");
		var submitBtn = document.getElementById("shopSubmitBtn");
		var LAST = 3;
		var val = function(id) { var el = document.getElementById(id); return el ? String(el.value || "").trim() : ""; };
		// ช่องบังคับของแต่ละขั้น: [ยังขาดไหม, id ช่องที่เตือนแดง, ชื่อช่อง]
		var CHECKS = {
			1: function() { return [[!val("shopName"), "shopName", "shop.shopName"], [!val("shopDish"), "shopDish", "shop.featuredDish"], [!val("shopCat"), "shopCatSearch", "shop.category"], [!val("shopImage"), "shopImageUploadBox", "shop.featuredImage"], [!val("shopPriceLow"), "shopPriceLow", "shop.priceLow"], [!val("shopPriceHigh"), "shopPriceHigh", "shop.priceHigh"]]; },
			2: function() { return [[shopLat === null || shopLng === null, "shopLoc", "shop.mapLabel"], [!val("shopUni"), "shopUni", "shop.nearUni"]]; },
			// เวลาเปิด/ปิด: ขาดช่องไหนเตือนช่องนั้น (ขาดทั้งคู่ = เตือนทั้งคู่) · เลือกเวลาเดียวกัน = เตือนช่องปิด
			3: function() {
				if (val("shopHours")) return [];
				var o = val("shopHoursOpen"), c = val("shopHoursClose");
				if (!o && !c) return [[true, "shopHoursOpen", "shop.hours"], [true, "shopHoursClose", "shop.hours"]];
				return [[true, o ? "shopHoursClose" : "shopHoursOpen", "shop.hours"]];
			}
		};
		var missingOf = function(n) { return CHECKS[n]().filter(function(f) { return f[0]; }); };
		var done = function(n) { return missingOf(n).length === 0; };

		// แบ่งลูกของฟอร์มเป็นขั้นตามหัวข้อ #shopSec1–3 (ช่องแจ้งเตือนกับแถบปุ่มอยู่ทุกขั้น)
		var stepOf = 0;
		Array.prototype.forEach.call(form.children, function(el) {
			var m = /^shopSec(\d)$/.exec(el.id || "");
			if (m) stepOf = +m[1];
			if (el === errBox || el === nav || !stepOf) return;
			el.setAttribute("data-fstep", stepOf);
		});

		var btns = stepsEl.querySelectorAll("button[data-step]");
		var current = 1;
		function paint() {
			btns.forEach(function(b) {
				var n = +b.getAttribute("data-step");
				var ok = done(n);
				var reachable = n <= current || [1, 2, 3].every(function(k) { return k >= n || done(k); });
				b.classList.toggle("is-done", ok && n !== current);
				b.classList.toggle("is-current", n === current);
				// ขั้นที่ยังไปไม่ได้ยังกดได้ (ไม่ใช้ disabled) — กดแล้วบอกว่าต้องทำอะไรก่อน
				b.classList.toggle("is-locked", !reachable);
				if (reachable) b.removeAttribute("aria-disabled"); else b.setAttribute("aria-disabled", "true");
				if (n === current) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
				b.setAttribute("aria-label", b.querySelector(".ss-lbl").textContent + (ok ? " — " + t("shop.stepDone") : !reachable ? " — " + t("shop.stepLocked") : ""));
			});
		}
		function clearErrors() {
			errBox.classList.remove("show");
			form.querySelectorAll(".is-invalid").forEach(function(el) { el.classList.remove("is-invalid"); });
			form.querySelectorAll(".fixhint").forEach(function(el) { el.remove(); });
		}
		// คำบอกวิธีแก้ใต้ช่องที่ยังขาด (ข้อความด้านบนบอกว่าขาดอะไร ข้อความใต้ช่องบอกว่าต้องทำอย่างไร)
		function addFixHint(id) {
			var el = document.getElementById(id);
			var key = "shop.fix." + id;
			if (!el || t(key) === key) return;
			var anchor = el.closest(".numfield, .hoursrow") || el;
			// ขาดทั้งเวลาเปิดและปิด = คำแนะนำบรรทัดเดียว "เลือกเวลาเปิดและเวลาปิด" (ไม่ซ้อน 2 บรรทัดสลับลำดับ)
			var prevHint = anchor.classList.contains("hoursrow") && anchor.nextElementSibling;
			if (prevHint && prevHint.classList.contains("fixhint")) {
				prevHint.lastChild.textContent = t("shop.fix.shopHours");
				el.setAttribute("aria-describedby", prevHint.id);
				return;
			}
			var hint = document.createElement("p");
			hint.className = "fixhint";
			hint.id = "fix-" + id;
			hint.innerHTML = '<i class="fas fa-circle-info" aria-hidden="true"></i><span></span>';
			hint.lastChild.textContent = t(key);
			anchor.insertAdjacentElement("afterend", hint);
			var target = /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) ? el : null;
			if (target) target.setAttribute("aria-describedby", ((target.getAttribute("aria-describedby") || "").replace(/\s*fix-\S+/g, "") + " fix-" + id).trim());
		}
		function show(n, moveFocus) {
			current = Math.max(1, Math.min(LAST, n));
			form.querySelectorAll("[data-fstep]").forEach(function(el) {
				el.classList.toggle("is-offstep", +el.getAttribute("data-fstep") !== current);
			});
			backBtn.hidden = current === 1;
			nextBtn.hidden = current === LAST;
			submitBtn.hidden = current !== LAST;
			paint();
			// ขั้นใหม่เริ่มจากหัวฟอร์ม (ถ้าเลื่อนลงไปแล้ว) และโฟกัสหัวข้อขั้นให้โปรแกรมอ่านจอบอกว่าอยู่ขั้นไหน
			var top = formCard.getBoundingClientRect().top + window.scrollY - 12;
			if (window.scrollY > top) window.scrollTo({ top: top, behavior: "auto" });
			if (moveFocus) {
				var sec = document.getElementById("shopSec" + current);
				if (sec) { sec.setAttribute("tabindex", "-1"); sec.focus({ preventScroll: true }); }
			}
		}
		// ตรวจขั้นนี้ — ขาดช่องไหนเตือนแดงเฉพาะช่องในขั้นนี้ แล้วพาไปช่องแรกที่ขาด
		function checkStep(n) {
			clearErrors();
			var missing = missingOf(n);
			if (missing.length) {
				var names = [];
				missing.forEach(function(f) { var n = t(f[2]); if (names.indexOf(n) === -1) names.push(n); });
				errBox.textContent = t("shop.missingField").replace("{field}", names.join(", "));
				errBox.classList.add("show");
				missing.forEach(function(f) { var el = document.getElementById(f[1]); if (el) el.classList.add("is-invalid"); addFixHint(f[1]); });
				var first = document.getElementById(missing[0][1]);
				if (first) {
					first.scrollIntoView({ behavior: "smooth", block: "center" });
					if (first.focus && /^(INPUT|TEXTAREA|SELECT)$/.test(first.tagName)) first.focus({ preventScroll: true });
				}
				return false;
			}
			if (n === 1 && !readShopNumbers()) return false; // ราคาต่ำสุด/สูงสุดต้องถูกต้องก่อนไปต่อ
			return true;
		}
		function next() {
			if (!checkStep(current)) return;
			show(current + 1, true);
		}
		nextBtn.addEventListener("click", next);
		backBtn.addEventListener("click", function() { clearErrors(); show(current - 1, true); });
		btns.forEach(function(b) {
			b.addEventListener("click", function() {
				var n = +b.getAttribute("data-step");
				if (n === current) return;
				if (n < current) { clearErrors(); show(n, true); return; }
				// ไปข้างหน้า: ต้องผ่านทุกขั้นก่อนหน้า — ขั้นแรกที่ยังไม่ครบ = พาไปขั้นนั้นแล้วบอกว่าขาดอะไร
				for (var k = current; k < n; k++) {
					if (k !== current) show(k, false);
					if (!checkStep(k)) return;
				}
				clearErrors();
				show(n, true);
			});
		});
		// กด Enter ในช่องกรอกระหว่างขั้น 1–2 = ถัดไป (ไม่ส่งทั้งฟอร์ม/ไม่ขึ้นแดงทั้งฟอร์ม)
		// ขั้นสุดท้าย: ตรวจทุกขั้นด้วยกฎเดียวกับปุ่ม "ถัดไป" (ขอบแดง + คำแนะนำใต้ช่องทุกช่องที่ขาด) ขาดขั้นไหนพาไปขั้นนั้น
		form.addEventListener("submit", function(e) {
			if (current === LAST) {
				for (var k = 1; k <= LAST; k++) {
					if (done(k)) continue;
					e.preventDefault();
					e.stopImmediatePropagation();
					if (k !== current) show(k, false);
					checkStep(k);
					return;
				}
				return;
			}
			e.preventDefault();
			e.stopImmediatePropagation();
			next();
		}, true);
		// ตอนบันทึก ถ้ายังขาดช่องในขั้นอื่น (เช่น ลบค่าทิ้งหลังผ่านขั้นนั้นมาแล้ว) พาย้อนไปขั้นที่ขาดก่อน
		window.chimchimShopShowStepOf = function(el) {
			var holder = el && el.closest && el.closest("[data-fstep]");
			if (holder && +holder.getAttribute("data-fstep") !== current) show(+holder.getAttribute("data-fstep"), false);
		};
		window.chimchimShopStepsRefresh = function() {
			paint();
			if (shopLat !== null) { var h = document.getElementById("fix-shopLoc"); if (h) h.remove(); }
		};
		form.addEventListener("input", function(e) {
			var h = e.target && e.target.id && document.getElementById("fix-" + e.target.id);
			if (h && String(e.target.value || "").trim()) { h.remove(); e.target.classList.remove("is-invalid"); }
		});
		// แก้ครบทุกช่องของขั้นนี้แล้ว = ข้อความ "ยังขาด…" ด้านบนหายเอง (ไม่ค้างทั้งที่แก้แล้ว)
		function clearBannerIfFixed() {
			if (errBox.classList.contains("show") && done(current) && !form.querySelector("[aria-invalid='true']")) errBox.classList.remove("show");
		}
		form.addEventListener("input", clearBannerIfFixed);
		form.addEventListener("change", clearBannerIfFixed);
		form.addEventListener("input", paint);
		form.addEventListener("change", paint);
		// รูปเมนูเด่นตั้งค่าช่องซ่อน #shopImage จากโค้ด (ไม่มี input event) — ดูการเปลี่ยนของรูปตัวอย่างแทน
		var prev = document.getElementById("shopImagePreviewImg");
		if (prev && window.MutationObserver) new MutationObserver(function() {
			paint();
			if (val("shopImage")) {
				var h = document.getElementById("fix-shopImageUploadBox");
				if (h) h.remove();
				document.getElementById("shopImageUploadBox").classList.remove("is-invalid");
			}
		}).observe(prev, { attributes: true, attributeFilter: ["src", "hidden"] });
		show(1, false);
	})();

	document.getElementById("shopForm").addEventListener("submit", function(e) {
		e.preventDefault();
		var errBox = document.getElementById("shopErr");
		errBox.classList.remove("show");

		var name = document.getElementById("shopName").value.trim();
		var dish = document.getElementById("shopDish").value.trim();
		var cat = document.getElementById("shopCat").value;
		var img = document.getElementById("shopImage").value;

		var uni = document.getElementById("shopUni").value;
		var desc = document.getElementById("shopDesc").value.trim();
		var hours = document.getElementById("shopHours").value.trim();
		var promo = document.getElementById("shopPromo").value.trim();

		// ต้องกรอกครบทุกช่องที่มี * (ฐานข้อมูลบังคับซ้ำอีกชั้น SQL Phase 25) — บอกช่องแรกที่ยังขาดแล้วพาไปที่ช่องนั้น
		var missing = [
			[!name, "shopName", "shop.shopName"],
			[!dish, "shopDish", "shop.featuredDish"],
			[!cat, "shopCatSearch", "shop.category"],
			[!img, "shopImageUploadBox", "shop.featuredImage"],
			[!uni, "shopUni", "shop.nearUni"],
			[shopLat === null || shopLng === null, "shopLoc", "shop.mapLabel"],
			[!hours, hoursMissingId(), "shop.hours"]
		].filter(function(f) { return f[0]; });
		document.querySelectorAll("#shopForm .is-invalid").forEach(function(el) { el.classList.remove("is-invalid"); });
		if (missing.length) {
			errBox.textContent = t("shop.missingField").replace("{field}", missing.map(function(f) { return t(f[2]); }).join(", "));
			errBox.classList.add("show");
			missing.forEach(function(f) { var el = document.getElementById(f[1]); if (el) el.classList.add("is-invalid"); });
			var first = document.getElementById(missing[0][1]);
			if (first && typeof window.chimchimShopShowStepOf === "function") window.chimchimShopShowStepOf(first);
			if (first) {
				first.scrollIntoView({ behavior: "smooth", block: "center" });
				if (first.focus && /^(INPUT|TEXTAREA|SELECT)$/.test(first.tagName)) first.focus({ preventScroll: true });
			}
			return;
		}
		// ตรวจตัวเลขซ้ำก่อนบันทึกเสมอ (ไม่เชื่อว่าช่องกันไว้แล้ว) — ผิดช่องไหนเตือนแดงที่ช่องนั้น
		var nums = readShopNumbers();
		if (!nums) return;
		var priceLow = nums.priceLow, priceHigh = nums.priceHigh, distance = nums.distance;

		var submitBtn = document.getElementById("shopSubmitBtn");
		if (submitBtn.disabled) return; // กันกดซ้ำระหว่างส่งขึ้นเซิร์ฟเวอร์ (สร้างร้านซ้ำ)
		var shopData = {
			name: name,
			dish: dish,
			cat: cat,
			img: img,
			priceLow: priceLow,
			priceHigh: priceHigh,
			distance: distance,
			uni: uni,
			desc: desc,
			hours: hours,
			promo: promo,
			lat: shopLat,
			lng: shopLng
		};
		// ยังไม่มีร้าน (ฟอร์ม "โพสต์ร้านของฉัน" ครั้งแรก) หรือมาจาก "+ เพิ่มโปรไฟล์" = สร้างร้านใหม่
		if (newShopMode || !getMyShop()) {
			createShopProfile(shopData);
			return;
		}
		updateShopProfile(shopData);
	});

	/* --- ผลบันทึกร้าน → ข้อความที่ตรงกับสาเหตุจริง (+ เตือนแดงที่ช่องที่ต้องแก้ ถ้ารู้ว่าช่องไหน) --- */
	var SHOP_FIELD_INPUT = { name: "shopName", dish: "shopDish", cat: "shopCatSearch", img: "shopImageUploadBox", priceLow: "shopPriceLow", priceHigh: "shopPriceHigh", distance: "shopLoc" };
	function showShopSaveError(result) {
		var errBox = document.getElementById("shopErr");
		var key = "shop.saveFailed." + (result.error || "server");
		errBox.textContent = t(key) === key ? t("shop.saveFailed.server") : t(key);
		errBox.classList.add("show");
		var el = result.field && document.getElementById(SHOP_FIELD_INPUT[result.field]);
		if (el && /^shopPrice/.test(el.id)) numError(el, t("shop.saveFailed.validation"));
		(el || errBox).scrollIntoView({ behavior: "smooth", block: "center" });
	}
	function setShopBusy(on, html) {
		var btn = document.getElementById("shopSubmitBtn");
		btn.disabled = on;
		btn.innerHTML = on ? '<i class="fas fa-spinner fa-spin"></i><span>' + escapeHtml(t("photos.saving")) + "</span>" : html;
	}
	function serverFirst() {
		return typeof sbSaveShop === "function" && ต้องบันทึกขึ้นเซิร์ฟเวอร์();
	}

	/* --- สร้างโปรไฟล์ร้านค้าใหม่ — บัญชีจริง: ต้องบันทึกลงฐานข้อมูลสำเร็จก่อน (ได้ id จริง เจ้าของ = uid ในเซสชัน)
	   สำเร็จ → สลับโปรไฟล์ที่ใช้งานเป็นร้านใหม่ → เปิดหน้าโปรไฟล์ร้านนั้นทันที (หน้าโปรไฟล์ตรวจสิทธิ์+โหลดข้อมูลจากฐานข้อมูลเอง)
	   ไม่สำเร็จ → ถอนร้านในเครื่องออก (ไม่มีร้านค้าง/ร้านซ้ำ) ฟอร์มยังเก็บข้อมูลไว้ แจ้งสาเหตุจริง
	   กดซ้ำ: ปุ่มถูกปิดระหว่างบันทึก + sbSaveShop ไม่ insert ซ้ำถ้าร้านเดียวกันเพิ่งบันทึกสำเร็จไปแล้ว --- */
	function createShopProfile(data) {
		var errBox = document.getElementById("shopErr");
		var submitBtn = document.getElementById("shopSubmitBtn");
		var html = submitBtn.innerHTML;
		var shop = createNewShop(data);
		if (!shop) {
			errBox.textContent = t("shop.storageFullError");
			errBox.classList.add("show");
			return;
		}
		if (!serverFirst()) { // บัญชีทดลองในเครื่อง: ร้านอยู่ในเครื่องนี้อย่างเดียวเหมือนเดิม
			setActivePersona(String(shop.numId));
			window.location.href = "profile.html?as=shop:" + encodeURIComponent(shop.numId) + "&created=1";
			return;
		}
		setShopBusy(true);
		sbSaveShop(shop).then(function(result) {
			if (result.error) {
				discardLocalShop(shop.numId);
				setShopBusy(false, html);
				showShopSaveError(result);
				return;
			}
			var numId = result.shop.numId;
			reconcileShopNumId(shop.numId, numId);
			if (typeof sbSaveMyShopLocation === "function" && data.lat !== null) sbSaveMyShopLocation(numId, data.lat, data.lng);
			setActivePersona(String(numId));
			window.location.href = "profile.html?as=shop:" + encodeURIComponent(numId) + "&created=1";
		});
	}
	/* --- แก้ไขร้านเดิม — บัญชีจริง: บันทึกลงฐานข้อมูลก่อน สำเร็จแล้วค่อยแก้ในเครื่อง + บอกว่าบันทึกแล้ว
	   (เดิมแก้ในเครื่องแล้วขึ้น "บันทึกแล้ว" ทันที แม้ฐานข้อมูลไม่รับ) --- */
	function updateShopProfile(data) {
		var current = getMyShop();
		var html = document.getElementById("shopSubmitBtn").innerHTML;
		function applyLocal(serverId) {
			var shop = createOrUpdateMyShop(data);
			if (!shop) {
				var errBox = document.getElementById("shopErr");
				errBox.textContent = t("shop.storageFullError");
				errBox.classList.add("show");
				return;
			}
			if (serverId && serverId !== shop.numId) reconcileShopNumId(shop.numId, serverId);
			document.getElementById("shopSubmitBtn").innerHTML = '<i class="fas fa-floppy-disk"></i><span>' + t("shop.saveChanges") + "</span>";
			refreshViewLink(getMyShop());
			refreshPersonaUI(getMyShop());
			refreshDeleteBtn(getMyShop());
			refreshShopStatus(getMyShop());
			if (typeof showToast === "function") showToast(t("shop.savedForReviewToast").replace("{name}", data.name));
		}
		if (!serverFirst()) { applyLocal(null); return; }
		setShopBusy(true);
		var nums = validateShopNumbers(data);
		var candidate = Object.assign({}, current, data, nums.ok ? nums.values : {});
		delete candidate.pendingInsert;
		sbSaveShop(candidate).then(function(result) {
			setShopBusy(false, html);
			if (result.error) { showShopSaveError(result); return; }
			applyLocal(result.shop.numId);
			if (typeof sbSaveMyShopLocation === "function" && data.lat !== null) sbSaveMyShopLocation(result.shop.numId, data.lat, data.lng);
		});
	}

	if (personaCard) {
		document.getElementById("personaSwitchBtn").addEventListener("click", function() {
			openProfileSwitcher({ forceNavigate: true });
		});
	}
})();
