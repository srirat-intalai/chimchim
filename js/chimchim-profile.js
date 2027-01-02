// chimchim-profile.js
// หน้าโปรไฟล์ (profile.html) — โชว์ข้อมูลบัญชี, Food DNA, ร้านที่ Follow, ร้านของฉัน (บัญชีร้านค้า)

var session = getSession();
// โปรไฟล์ที่หน้านี้กำลังแสดง (ตรวจสิทธิ์แล้ว) — ตัวกำหนดว่าโพสต์ใหม่จะโพสต์ในนามใคร
// key: "self" หรือ numId ร้าน (รูปแบบเดียวกับ getActivePersona) / ตั้งครั้งเดียวต่อการโหลดหน้า ไม่เปลี่ยนกลางทาง
var profPage = { type: "self", shop: null, key: "self" };
var profBootSeq = 0;
// ?created=1 = เพิ่งสร้างโปรไฟล์ร้านสำเร็จ (อ่านเก็บไว้ก่อน — bootProfile แก้ URL ให้ตรงกับโปรไฟล์ที่แสดง)
var profJustCreated = new URLSearchParams(window.location.search).get("created") === "1";

/* --- Popup รายละเอียดใช้ร่วมกัน: Food DNA --- */
var profDetailPop = document.getElementById("profDetailPop");
function openProfDetailPop(titleHtml, bodyContent) {
	if (!profDetailPop) return;
	document.getElementById("pdTitle").innerHTML = titleHtml;
	var pdBody = document.getElementById("pdBody");
	pdBody.innerHTML = "";
	if (typeof bodyContent === "string") {
		pdBody.innerHTML = bodyContent;
	} else {
		pdBody.appendChild(bodyContent);
	}
	profDetailPop.classList.add("open");
	document.body.style.overflow = "hidden";
}
function closeProfDetailPop() {
	if (!profDetailPop) return;
	profDetailPop.classList.remove("open");
	document.body.style.overflow = "";
}
if (profDetailPop) {
	document.getElementById("pdClose").addEventListener("click", closeProfDetailPop);
	profDetailPop.addEventListener("click", function(e) {
		if (e.target === profDetailPop) closeProfDetailPop();
	});
	document.addEventListener("keydown", function(e) {
		if (e.key === "Escape") closeProfDetailPop();
	});
}

document.getElementById("profSignupBtn").addEventListener("click", function() {
	openAuthPop("register");
});

if (!session) {
	document.getElementById("profGuestBox").hidden = false;
	// มาจาก "+ เพิ่มโปรไฟล์ → บัญชีส่วนตัว" (ออกจากบัญชีเดิมแล้ว) — เปิดหน้าสมัครให้เลย
	if (new URLSearchParams(window.location.search).get("auth") === "register") openAuthPop("register");
} else {
	bootProfile();
}
// เพิ่งสร้างโปรไฟล์ร้านค้า → แจ้งเมื่อหน้าโปรไฟล์ร้านเปิดได้จริงแล้วเท่านั้น (ตรวจสิทธิ์+โหลดจากฐานข้อมูลผ่านแล้ว)
function toastIfJustCreated() {
	if (!profJustCreated) return;
	profJustCreated = false;
	if (profPage.type === "shop") showToast(t("shop.createdToast").replace("{name}", profPage.shop.name));
}

/* =====================================================================
   เริ่มหน้าโปรไฟล์ตามโปรไฟล์ที่ใช้งานอยู่ (สลับโปรไฟล์แบบ IG)
   ?as=self | ?as=shop:<id> = เปิดโปรไฟล์นั้นตรง ๆ (ลิงก์/เมนูสลับโปรไฟล์) ไม่ส่ง = ใช้โปรไฟล์ที่จำไว้ล่าสุด
   โปรไฟล์ร้าน: ตรวจสิทธิ์กับเซิร์ฟเวอร์ก่อนแสดงทุกครั้ง ระหว่างรอ/ตรวจไม่ผ่าน ไม่แสดงข้อมูลโปรไฟล์ใดเลย
   ===================================================================== */
// การ์ด "สร้างร้านของคุณฟรี" — โปรไฟล์ส่วนตัวที่ยังไม่มีร้านเท่านั้น
function paintCreateShopCta() {
	var card = document.getElementById("createShopCard");
	if (!card) return;
	card.hidden = !profPage || profPage.type !== "self" || (typeof getMyShopsForDisplay === "function" && getMyShopsForDisplay().length > 0);
}
function bootProfile() {
	var asParam = new URLSearchParams(window.location.search).get("as") || "";
	var requested = asParam === "self" ? "self" : (/^shop:\d+$/.test(asParam) ? asParam.slice(5) : null);
	// โปรไฟล์ส่วนตัวใช้ได้เสมอ ไม่ต้องรอตรวจสิทธิ์ร้าน
	if (requested === "self" || (!requested && getActivePersona() === "self")) {
		setActivePersona("self");
		profPage = { type: "self", shop: null, key: "self" };
		renderPersonalProfile();
		paintCreateShopCta();
		watchActiveProfile();
		toastIfJustCreated();
		return;
	}
	showProfState("loading");
	var seq = ++profBootSeq;
	resolveActiveProfile(requested).then(function(res) {
		if (seq !== profBootSeq) return;
		if (res.error) {
			showProfState("error");
			return;
		}
		hideProfState();
		var p = res.profile;
		profPage = p.type === "shop" ? { type: "shop", shop: p.shop, key: String(p.shop.numId) } : { type: "self", shop: null, key: "self" };
		// URL ให้ตรงกับโปรไฟล์ที่แสดงจริง (ไม่ค้าง id ร้านที่ไม่มีสิทธิ์ไว้ในแถบที่อยู่)
		if (window.history && history.replaceState) {
			history.replaceState(null, "", "profile.html?as=" + (profPage.type === "self" ? "self" : "shop:" + profPage.key));
		}
		if (profPage.type === "shop") renderShopProfile(profPage.shop);
		else renderPersonalProfile();
		paintCreateShopCta();
		if (res.notice) showToast(t(res.notice === "shop_forbidden" ? "switcher.forbidden" : "switcher.unavailable"));
		watchActiveProfile();
		toastIfJustCreated();
	});
}
function showProfState(kind) {
	document.getElementById("profContent").hidden = true;
	var box = document.getElementById("profStateBox");
	box.hidden = false;
	var msg = document.getElementById("profStateMsg");
	msg.innerHTML = kind === "loading" ? '<i class="fas fa-spinner fa-spin"></i> ' : "";
	msg.appendChild(document.createTextNode(t(kind === "loading" ? "profile.loadingProfile" : "profile.profileLoadFailed")));
	document.getElementById("profStateBtns").hidden = kind === "loading";
}
function hideProfState() {
	document.getElementById("profStateBox").hidden = true;
}
(function() {
	var retry = document.getElementById("profStateRetry");
	if (retry) retry.addEventListener("click", bootProfile);
	var useSelf = document.getElementById("profStateSelf");
	if (useSelf) useSelf.addEventListener("click", function() {
		setActivePersona("self");
		window.location.href = "profile.html?as=self";
	});
})();
// มีหน้าต่าง/แท็บอื่นสลับโปรไฟล์ → หน้านี้ยังแสดงโปรไฟล์เดิม แจ้งให้โหลดใหม่ และฟอร์มโพสต์จะไม่ยอมส่ง (ดู submit)
var profWatching = false;
function watchActiveProfile() {
	if (profWatching) return;
	profWatching = true;
	window.addEventListener("storage", function(e) {
		if (e.key !== CHIMCHIM_ACTIVE_PERSONA_KEY || getActivePersona() === profPage.key) return;
		if (document.getElementById("profStaleBar")) return;
		var bar = document.createElement("div");
		bar.className = "profstalebar";
		bar.id = "profStaleBar";
		bar.setAttribute("role", "alert");
		bar.innerHTML = '<i class="fas fa-triangle-exclamation"></i><span></span><button type="button"></button>';
		bar.querySelector("span").textContent = t("profile.profileChangedElsewhere");
		bar.querySelector("button").textContent = t("profile.reload");
		bar.querySelector("button").addEventListener("click", function() { window.location.href = "profile.html"; });
		var wrap = document.getElementById("profContent");
		wrap.insertBefore(bar, wrap.firstChild);
	});
}
// เปิดเมนูสลับโปรไฟล์ — ถ้ามีโพสต์ที่กำลังเขียนค้างอยู่ ถามก่อนทิ้ง (กันโพสต์ไปผิดบัญชีหลังสลับ)
function openProfileSwitcherFromProfile(extra) {
	openProfileSwitcher({
		highlight: extra && extra.highlight,
		beforeSwitch: function() {
			if (!hasPostDraft()) return Promise.resolve(true);
			return showConfirmDialog({ title: t("switcher.discardTitle"), message: t("switcher.discardMsg"), confirmText: t("switcher.discardBtn") });
		}
	});
}
function hasPostDraft() {
	var form = document.getElementById("postForm");
	if (!form || form.style.display === "none") return false;
	return !!(document.getElementById("postCaption").value.trim() || document.querySelectorAll("#postImgList .postimgthumb").length);
}
function wireSwitcherButtons() {
	["profSwitchBtn", "profAvatar", "postingAsRow"].forEach(function(id) {
		var el = document.getElementById(id);
		if (el && !el.__switchWired) {
			el.__switchWired = true;
			el.addEventListener("click", openProfileSwitcherFromProfile);
		}
	});
}

/* =====================================================================
   ไดอารี่ของฉัน (3 รายการล่าสุด) + สถิติการกิน + ร้านโปรด — อ่านจาก chimchim-diary-store.js
   ชุดเดียวกับหน้า diary.html ทุกตัวเลขคำนวณจากบันทึกจริง ไม่มีบันทึก = แสดงสถานะว่าง ไม่เติมค่าสมมติ
   ===================================================================== */
// ช่องไดอารี่ของวันหนึ่งบนโปรไฟล์ — คืน <li>
function diarySlot(key, entries) {
	var dayEntries = entries.filter(function(e) { return e.date === key; });
	var withPhoto = dayEntries.filter(function(e) { return e.img; })[0];
	// ป้ายสั้นพอดีช่องแคบบนมือถือ: วันนี้ / เมื่อวาน / "อ. 27"
	var label = key === diaryToday() ? t("diary.today")
		: key === diaryAddDays(diaryToday(), -1) ? t("diary.yesterday")
		: diaryFormatDate(key, { weekday: "short", day: "numeric" });
	var fullDate = diaryFormatDate(key, { weekday: "long", day: "numeric", month: "long" });
	var li = document.createElement("li");
	var el;
	if (dayEntries.length) {
		// มีบันทึก (รวมวันที่ปิดรับแล้ว) เปิดดูได้เสมอ: 1 รายการ = รายละเอียดเลย / หลายรายการ = วันนั้นในปฏิทิน
		el = document.createElement("a");
		el.className = "jslot has-entry";
		el.href = dayEntries.length === 1
			? "diary.html?entry=" + encodeURIComponent(dayEntries[0].id) + "&date=" + encodeURIComponent(key)
			: "diary.html?date=" + encodeURIComponent(key);
		el.innerHTML = (withPhoto ? '<img alt="" loading="lazy"/>' : '<span class="jslot-noimg" aria-hidden="true"><i class="fas fa-utensils"></i></span>') +
			(dayEntries.length > 1 ? '<span class="jslot-more"></span>' : "") + "<b></b><small></small>";
		if (withPhoto) el.querySelector("img").src = safeImgSrc(withPhoto.img);
		if (dayEntries.length > 1) el.querySelector(".jslot-more").textContent = t("diary.entryCount").replace("{n}", dayEntries.length);
		el.querySelector("b").textContent = (withPhoto || dayEntries[0]).dish;
	} else if (diaryCanRecord(key)) {
		el = document.createElement("a");
		el.className = "jslot is-open";
		el.href = "diary.html?new=1&return=profile&date=" + encodeURIComponent(key);
		el.innerHTML = '<span class="jslot-plus" aria-hidden="true"><i class="fas fa-plus"></i></span><small></small>';
		el.setAttribute("aria-label", t("profile.slotAdd") + " — " + fullDate);
	} else {
		// ผ่านกำหนดแล้วและไม่มีบันทึก — ช่องว่างธรรมดา มีแค่วันที่ ไม่ใช่ลิงก์ กดแล้วไม่เปิดฟอร์ม
		el = document.createElement("div");
		el.className = "jslot is-closed";
		// ข้อความสำหรับโปรแกรมอ่านหน้าจออยู่ในเนื้อหาจริง (aria-label บน div ที่กดไม่ได้ หลายตัวไม่อ่าน)
		el.innerHTML = '<span class="jslot-plus" aria-hidden="true"></span><small></small><span class="jvisually-hidden"></span>';
		el.querySelector(".jvisually-hidden").textContent = fullDate + " — " + t("profile.slotEmpty");
		el.querySelector("small").setAttribute("aria-hidden", "true");
	}
	el.querySelector("small").textContent = label;
	if (dayEntries.length) el.setAttribute("aria-label", fullDate + " — " + el.querySelector("b").textContent);
	li.appendChild(el);
	return li;
}
// ปุ่มลูกศรของแถบไดอารี่: ซ่อนเมื่อเลื่อนสุดทางแล้ว / เลื่อนทีละประมาณ 3 ช่อง
function updateDiaryNav() {
	var list = document.getElementById("profDiaryLatest");
	if (!list) return;
	document.getElementById("profDiaryPrev").hidden = list.scrollLeft <= 4;
	document.getElementById("profDiaryNext").hidden = list.scrollLeft >= list.scrollWidth - list.clientWidth - 4;
}
(function setupDiaryStrip() {
	var list = document.getElementById("profDiaryLatest");
	if (!list) return;
	var step = function(dir) {
		var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		list.scrollBy({ left: dir * list.clientWidth * 0.75, behavior: reduce ? "auto" : "smooth" });
	};
	document.getElementById("profDiaryPrev").addEventListener("click", function() { step(-1); });
	document.getElementById("profDiaryNext").addEventListener("click", function() { step(1); });
	list.addEventListener("scroll", updateDiaryNav, { passive: true });
	window.addEventListener("resize", updateDiaryNav);
})();
function renderProfileDiary() {
	if (typeof diaryLoad !== "function") return;
	document.getElementById("profDiaryCard").hidden = false;
	document.getElementById("profDiaryExtras").hidden = false;
	if (new URLSearchParams(window.location.search).get("diarySaved") === "1") {
		showToast(t("diary.saved"));
		history.replaceState(null, "", "profile.html?as=self");
	}
	paint(diarySort(diaryReadCache()));
	diaryLoad().then(function(res) {
		document.getElementById("profDiaryLatest").setAttribute("aria-busy", "false");
		var note = document.getElementById("profDiaryNote");
		note.hidden = res.source !== "cache";
		note.textContent = note.hidden ? "" : t("profile.diaryLoadFailed");
		paint(res.entries);
	});

	function paint(entries) {
		// แถบเลื่อนซ้าย-ขวา: วันจริงตามเวลาไทย เรียงเก่า → ใหม่ (ซ้าย → ขวา แบบปฏิทิน) "วันนี้" อยู่ขวาสุด เห็นทีละ ~4 วัน
		// ย้อนไปถึงวันที่มีบันทึกเก่าสุด (อย่างน้อย 2 สัปดาห์ สูงสุด 90 วัน) — เก่ากว่านั้นดูต่อได้ที่ปฏิทิน "ดูทั้งหมด"
		// มีบันทึก = รูป/ชื่อเมนูของวันนั้น / ไม่มี + ยังเปิดบันทึก (วันนี้/เมื่อวาน) = ช่อง + / ไม่มี + เลยกำหนด = ช่องว่างธรรมดา
		var list = document.getElementById("profDiaryLatest");
		var keepScroll = list.children.length && list.scrollLeft < list.scrollWidth - list.clientWidth - 4 ? list.scrollWidth - list.scrollLeft : null;
		list.innerHTML = "";
		var today = diaryToday();
		var dayNum = function(key) { var p = String(key).split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5; };
		var oldest = entries.reduce(function(min, e) { return e.date && e.date < min ? e.date : min; }, today);
		var back = Math.min(89, Math.max(13, Math.round(dayNum(today) - dayNum(oldest))));
		for (var i = back; i >= 0; i--) list.appendChild(diarySlot(diaryAddDays(today, -i), entries));
		// เปิดมาที่วันนี้ (ขวาสุด) — ถ้ากำลังเลื่อนดูอยู่แล้วตอนข้อมูลจากเซิร์ฟเวอร์มาถึง คงตำแหน่งเดิมไว้
		list.scrollLeft = keepScroll === null ? list.scrollWidth : list.scrollWidth - keepScroll;
		updateDiaryNav();
		document.getElementById("profDiaryStartMsg").hidden = entries.length > 0;
		var addText = document.getElementById("profDiaryAddText");
		addText.setAttribute("data-i18n", entries.length ? "profile.diaryAdd" : "profile.diaryStart"); // เปลี่ยนภาษาแล้วป้ายตามด้วย
		addText.textContent = t(addText.getAttribute("data-i18n"));

		paintProfStampBook(entries);
		var st = diaryStats(entries);
		var stats = document.getElementById("profStats");
		stats.innerHTML = "";
		if (st.total) {
			[["profile.statsTotal", st.total], ["profile.statsShops", diaryShopCount(entries)], ["profile.statsMonth", st.thisMonth]].forEach(function(row) {
				var div = document.createElement("div");
				div.innerHTML = "<dd></dd><dt></dt>";
				div.querySelector("dd").textContent = row[1];
				div.querySelector("dt").textContent = t(row[0]);
				stats.appendChild(div);
			});
		}
		stats.hidden = !st.total;
		document.getElementById("profStatsEmpty").hidden = st.total > 0;

		// ร้านโปรด = ร้านที่กลับไปกินซ้ำตามไดอารี่ (2 ครั้งขึ้นไป) ตามด้วยร้านที่กด "บันทึกร้าน" ไว้ — ไม่ซ้ำร้านเดิม
		// แสดงทุกร้านในกล่องพับได้ (หัวข้อบอกจำนวน) แทนการตัดเหลือ 5 ร้าน — บันทึกไว้เยอะหน้าก็ไม่รก
		var favs = st.favShops.map(function(s) { return { name: s.name, shopId: s.shopId, note: t("profile.favTimes").replace("{n}", s.count) }; });
		var seenIds = {};
		favs.forEach(function(f) { if (f.shopId) seenIds[f.shopId] = true; });
		(typeof getSavedShops === "function" ? getSavedShops() : []).forEach(function(id) {
			var r = typeof หาร้านจากId === "function" ? หาร้านจากId(id) : null;
			if (!r || seenIds[id]) return;
			seenIds[id] = true;
			favs.push({ name: r.ร้าน, shopId: id, note: t("profile.favSaved") });
		});
		var fav = document.getElementById("profFavList");
		fav.innerHTML = "";
		// การ์ดร้าน (รูป + ชื่อ + เหตุผลที่เป็นร้านโปรด) กดทั้งใบเข้าหน้าร้านได้ · ร้านที่พิมพ์ชื่อเอง (ไม่มีในแอป) = การ์ดเฉย ๆ
		favs.forEach(function(s) {
			var li = document.createElement("li");
			var card = s.shopId ? document.createElement("a") : document.createElement("div");
			card.className = "jfavcard" + (s.shopId ? "" : " is-plain");
			if (s.shopId) {
				card.href = "restaurant.html?id=" + encodeURIComponent(s.shopId) + "&from=profile";
				card.setAttribute("aria-label", t("profile.favOpen").replace("{name}", s.name));
			}
			var r = s.shopId && typeof หาร้านจากId === "function" ? หาร้านจากId(Number(s.shopId)) : null;
			card.innerHTML = '<span class="jfavcard-img"><i class="fas fa-utensils" aria-hidden="true"></i></span><b></b><small></small>';
			if (r && r.รูป) {
				var img = document.createElement("img");
				img.alt = "";
				img.loading = "lazy";
				img.decoding = "async";
				img.src = r.รูป;
				card.querySelector(".jfavcard-img").appendChild(img);
			}
			card.querySelector("b").textContent = s.name;
			card.querySelector("small").textContent = s.note;
			li.appendChild(card);
			fav.appendChild(li);
		});
		fav.hidden = !favs.length;
		fav.classList.toggle("is-single", favs.length === 1); // ร้านเดียวไม่ต้องมีเลขลำดับ (ไม่ใช่ตารางอันดับ)
		var favCount = document.getElementById("profFavCount");
		favCount.textContent = favs.length;
		favCount.hidden = !favs.length;
		// ยังไม่มีร้านโปรด: ไม่มีอะไรให้กาง — โชว์คำอธิบายใต้หัวข้อแทน
		var favBox = document.getElementById("profFavBox");
		favBox.classList.toggle("is-empty", !favs.length);
		document.getElementById("profFavEmpty").hidden = favs.length > 0;
	}
}
// จำว่าผู้ใช้กาง/พับกล่องร้านอาหารโปรดไว้ (เฉพาะเครื่องนี้ — ความสะดวกส่วนตัว ไม่ใช่ข้อมูลสำคัญ)
(function setupFavBox() {
	var box = document.getElementById("profFavBox");
	if (!box) return;
	// ร้านโปรดโชว์เป็นการ์ดตลอด (ไม่พับแล้ว) — หัวข้อไม่ใช่ปุ่มกาง/พับ
	box.open = true;
	box.querySelector("summary").addEventListener("click", function(e) { e.preventDefault(); });
})();
/* =====================================================================
   โปรไฟล์ร้าน — ข้อมูลจากแถวร้านที่ตรวจสิทธิ์แล้ว (เจ้าของจริงเท่านั้น), โพสต์ของร้าน, รีวิวจากลูกค้า
   ซ่อนส่วนของโปรไฟล์ส่วนตัวทั้งหมด (อีเมล เลเวล Food DNA ถูกใจ บันทึกไว้ รีวิวของฉัน กำลังติดตาม)
   ===================================================================== */
function renderShopProfile(shop) {
	var key = String(shop.numId);
	document.getElementById("profContent").hidden = false;
	document.body.classList.add("prof-shopmode");
	["profEmail", "profLevelCard", "dnaCardBtn", "selfBtnRow", "ptabLikes", "ptabReviews", "ptabSaves", "igFollowingBtn", "profDiaryCard", "profDiaryExtras", "profCover", "profQuick", "profEggRow", "createShopCard"].forEach(function(id) {
		var el = document.getElementById(id);
		if (el) el.hidden = true;
	});
	["shopBtnRow", "shopInfoCard", "ptabShopReviews"].forEach(function(id) { document.getElementById(id).hidden = false; });

	var avatarEl = document.getElementById("profAvatar");
	if (shop.img && cssUrl(shop.img)) {
		avatarEl.style.background = "var(--cream2) center/cover no-repeat url('" + cssUrl(shop.img) + "')";
		avatarEl.textContent = "";
	} else {
		avatarEl.style.background = "";
		avatarEl.textContent = (shop.name || "?").charAt(0).toUpperCase();
	}
	document.getElementById("profName").textContent = shop.name;
	// หัวข้อหลักของหน้า (ซ่อนจากตา) = ชื่อร้าน ให้โปรแกรมอ่านหน้าจอรู้ว่าเป็นโปรไฟล์ร้านไหน
	var pageH1 = document.querySelector("#profContent > h1");
	if (pageH1) { pageH1.removeAttribute("data-i18n"); pageH1.textContent = shop.name; }
	// ป้าย "ร้านค้า · หมวด" ในโหมดร้านเป็นข้อความเฉย ๆ (โหมดส่วนตัวเป็นปุ่มเปิดเลเวล) — ไม่ให้เป็นปุ่มที่กดแล้วไม่มีอะไร
	var roleBtn = document.getElementById("profRole");
	if (roleBtn && roleBtn.tagName === "BUTTON") {
		var roleSpan = document.createElement("span");
		roleSpan.className = roleBtn.className + " is-static";
		roleSpan.id = "profRole";
		roleBtn.replaceWith(roleSpan);
	}
	document.getElementById("profRole").innerHTML = '<i class="fas fa-store" aria-hidden="true"></i> ' + escapeHtml(t("profile.shopRole") + (shop.cat ? " · " + catLabel(shop.cat) : ""));
	var bioEl = document.getElementById("profBio");
	bioEl.textContent = shop.desc || "";
	bioEl.hidden = !shop.desc;
	document.getElementById("shopPageLink").href = "restaurant.html?id=" + encodeURIComponent(key);

	// ข้อมูลร้านที่มีอยู่จริงเท่านั้น (ช่องไหนว่างไม่แสดง ไม่เติมค่าสมมติ)
	// สถานะตรวจสอบโชว์ให้เจ้าของเห็นก่อนเสมอ — บอกว่าร้านเข้าระบบแนะนำหรือยัง และถ้าไม่ผ่านต้องแก้อะไร
	// สถานะเป็นแถบสีบนสุดของการ์ด (เรื่องแรกที่เจ้าของร้านใหม่อยากรู้) — ไม่ปนเป็นแถวข้อมูล
	// หมวดไม่ซ้ำในรายการ (อยู่ในป้าย "ร้านค้า · หมวด" ใต้ชื่อแล้ว)
	// แถบสถานะอยู่ใต้ชื่อร้าน (เรื่องแรกที่เจ้าของร้านใหม่อยากรู้) และบอกขั้นต่อไปตามสถานะ:
	// รอตรวจ = ระหว่างนี้ทำอะไรได้ · ไม่ผ่าน = เหตุผลจากทีม + ปุ่มแก้เลย · ผ่านแล้ว = ปุ่มคิวอาร์หน้าร้าน
	var status = shop.reviewStatus || "pending";
	if (["pending", "approved", "rejected", "local"].indexOf(status) === -1) status = "pending";
	var statusEl = document.getElementById("shopStatusBanner");
	if (!statusEl) {
		statusEl = document.createElement("div");
		statusEl.id = "shopStatusBanner";
		statusEl.setAttribute("role", "status");
		document.getElementById("shopBtnRow").insertAdjacentElement("beforebegin", statusEl);
	}
	var statusIcon = { pending: "fa-clock", approved: "fa-circle-check", rejected: "fa-triangle-exclamation", local: "fa-mobile-screen" }[status];
	statusEl.className = "shopstatus shopstatus-lead is-" + status;
	statusEl.innerHTML = '<i class="fas ' + statusIcon + '" aria-hidden="true"></i><div class="shopstatus-body"><b></b><span></span></div>';
	statusEl.querySelector("b").textContent = t("profile.status_" + status);
	var statusText = status === "rejected" && shop.reviewNote
		? t("profile.statusRejectedNote").replace("{note}", shop.reviewNote)
		: t("shop.review_" + status);
	statusEl.querySelector("span").textContent = statusText;
	var action = null;
	if (status === "rejected") {
		action = document.createElement("a");
		action.href = "settings.html?editShop=1";
		action.innerHTML = '<i class="fas fa-pen" aria-hidden="true"></i><span></span>';
		action.lastChild.textContent = t("profile.statusFixNow");
	} else if (status === "approved") {
		action = document.createElement("button");
		action.type = "button";
		action.setAttribute("aria-haspopup", "dialog");
		action.innerHTML = '<i class="fas fa-qrcode" aria-hidden="true"></i><span></span>';
		action.lastChild.textContent = t("profile.qrOpen");
		action.addEventListener("click", function() { openShopQr(shop); });
	}
	if (action) {
		action.className = "shopstatus-act";
		statusEl.querySelector(".shopstatus-body").appendChild(action);
	}
	var fmtBaht = function(n) { return "฿" + Number(n || 0).toLocaleString("en-US"); };
	var info = [
		[t("shop.featuredDish"), shop.dish],
		[t("profile.shopPrice"), (shop.priceLow || shop.priceHigh) ? fmtBaht(shop.priceLow) + " – " + fmtBaht(shop.priceHigh) : ""],
		[t("shop.hours"), shop.hours],
		[t("shop.promo"), shop.promo],
		[t("profile.shopUni"), shop.uni]
	].filter(function(r) { return r[1]; });
	var dl = document.getElementById("shopInfoList");
	dl.innerHTML = "";
	info.forEach(function(r) {
		var dt = document.createElement("dt");
		dt.textContent = r[0];
		var dd = document.createElement("dd");
		dd.textContent = r[1];
		dl.appendChild(dt);
		dl.appendChild(dd);
	});
	document.getElementById("shopInfoCard").hidden = false; // มีแถบสถานะเสมอ

	// ผู้ติดตามร้าน = คนที่กดติดตามร้านนี้ (นับจริงจาก Supabase) — ปุ่มไม่เปิดรายชื่อ (รายชื่อมีเฉพาะโปรไฟล์บุคคล)
	var followersBtn = document.getElementById("igFollowersBtn");
	followersBtn.disabled = true;
	followersBtn.removeAttribute("aria-haspopup");
	if (typeof sbCountRows === "function") {
		sbCountRows("follows", { target_type: "shop", target_id: key }).then(function(n) {
			if (n === null || profPage.key !== key) return;
			document.getElementById("igStatFollowers").textContent = formatLikeCount(n);
		});
	}

	var postsTitle = document.querySelector("#profPostsCard .profcardtit span");
	postsTitle.setAttribute("data-i18n", "profile.shopPosts");
	postsTitle.textContent = t("profile.shopPosts");
	// คำในแถบแท็บ/ช่องแคปชั่นเป็นของร้าน ไม่ใช่ "กิจกรรมของฉัน"/"มื้อนี้" แบบโปรไฟล์ส่วนตัว
	var tabsBar = document.getElementById("profTabs");
	tabsBar.setAttribute("data-i18n-aria", "profile.shopTabsLabel");
	tabsBar.setAttribute("aria-label", t("profile.shopTabsLabel"));
	var postsTab = document.getElementById("ptabPosts");
	postsTab.setAttribute("data-i18n-title", "profile.shopPosts");
	postsTab.title = t("profile.shopPosts");
	var captionEl = document.getElementById("postCaption");
	captionEl.setAttribute("data-i18n-ph", "profile.shopCaptionPlaceholder");
	captionEl.placeholder = t("profile.shopCaptionPlaceholder");
	// รูปมุมขวาบน = โปรไฟล์ที่ใช้งานอยู่ (แคชรายชื่อร้านเพิ่งได้จากการตรวจสิทธิ์ตอนเปิดหน้า)
	if (typeof refreshAuthUI === "function") refreshAuthUI();

	wireSwitcherButtons();
	initMyPosts();
	if (typeof syncPostsWithSupabase === "function") {
		syncPostsWithSupabase(function() { if (profPage.key === key) renderMyPosts(); });
	}
	setupShopTabs(shop);
}
/* --- คิวอาร์หน้าร้าน: ลิงก์ https://srirat-intalai.github.io/chimchim/restaurant.html?id=<id>&qr=1
   (รูปแบบที่ตกลงไว้ใน chimchim-qrscan.js — สแกนในแอป = บันทึกไดอารี่ร้านนี้ · กล้องมือถือปกติ = เปิดหน้าร้าน)
   วาดลงแคนวาส: คิวอาร์ + ชื่อร้าน + ChimChim แล้วดาวน์โหลดเป็น PNG ไปพิมพ์ติดร้าน · ไลบรารีโหลดเฉพาะตอนเปิด --- */
var CHIMCHIM_SITE = "https://srirat-intalai.github.io/chimchim/";
function shopPageUrl(shop, forQr) {
	return CHIMCHIM_SITE + "restaurant.html?id=" + encodeURIComponent(shop.numId) + (forQr ? "&qr=1" : "");
}
function loadQrLib() {
	if (window.qrcode) return Promise.resolve(window.qrcode);
	if (loadQrLib.p) return loadQrLib.p;
	loadQrLib.p = new Promise(function(res, rej) {
		var s = document.createElement("script");
		s.src = "js/vendor/qrcode-generator.js";
		s.onload = function() { window.qrcode ? res(window.qrcode) : rej(new Error("qr")); };
		s.onerror = function() { loadQrLib.p = null; rej(new Error("qr")); };
		document.head.appendChild(s);
	});
	return loadQrLib.p;
}
function drawShopQr(canvas, shop, qrcodeLib) {
	var qr = qrcodeLib(0, "M");
	qr.addData(shopPageUrl(shop, true));
	qr.make();
	var n = qr.getModuleCount();
	var W = canvas.width, H = canvas.height, k = W / 600; // วาดที่ 1200px ให้พิมพ์แล้วคม (ขนาดอ้างอิง 600)
	var quiet = 4, cell = Math.floor((W - 80 * k) / (n + quiet * 2));
	var size = cell * (n + quiet * 2);
	var top = 40 * k;
	var x0 = Math.round((W - size) / 2) + quiet * cell, y0 = top + quiet * cell;
	var ctx = canvas.getContext("2d");
	ctx.fillStyle = "#ffffff";
	ctx.fillRect(0, 0, W, H);
	ctx.fillStyle = "#1f1830";
	for (var r = 0; r < n; r++) {
		for (var c = 0; c < n; c++) {
			if (qr.isDark(r, c)) ctx.fillRect(x0 + c * cell, y0 + r * cell, cell, cell);
		}
	}
	// ชื่อร้าน (ย่อขนาดให้พอดีความกว้าง ยาวมากตัดท้าย) + บรรทัดบอกว่าสแกนด้วยอะไร
	var family = getComputedStyle(document.body).fontFamily || "sans-serif";
	var maxW = W - 60 * k;
	var name = String(shop.name || "");
	var fs = 44 * k;
	ctx.textAlign = "center";
	ctx.textBaseline = "top";
	ctx.font = "700 " + fs + "px " + family;
	while (fs > 26 * k && ctx.measureText(name).width > maxW) { fs -= 2 * k; ctx.font = "700 " + fs + "px " + family; }
	while (name.length > 1 && ctx.measureText(name).width > maxW) name = name.slice(0, -2) + "…";
	var nameTop = top + size + 10 * k;
	ctx.fillText(name, W / 2, nameTop);
	ctx.fillStyle = "#6842b5";
	ctx.font = "600 " + (26 * k) + "px " + family;
	ctx.fillText(t("profile.qrCaption"), W / 2, nameTop + fs + 18 * k);
	canvas.setAttribute("aria-label", t("profile.qrAlt").replace("{name}", shop.name || ""));
}
function openShopQr(shop) {
	var dlg = document.getElementById("shopQrDialog");
	if (!dlg) return;
	var canvas = document.getElementById("sqCanvas");
	var err = document.getElementById("sqErr");
	var dl = document.getElementById("sqDownload");
	err.hidden = true;
	dl.disabled = true;
	if (!dlg.dataset.wired) {
		dlg.dataset.wired = "1";
		dlg.querySelectorAll("[data-close]").forEach(function(b) { b.addEventListener("click", function() { dlg.close(); }); });
		dlg.addEventListener("click", function(e) { if (e.target === dlg) dlg.close(); });
		dl.addEventListener("click", function() {
			var s = dlg._shop;
			canvas.toBlob(function(blob) {
				if (!blob) return;
				var a = document.createElement("a");
				a.href = URL.createObjectURL(blob);
				a.download = "chimchim-qr-" + s.numId + ".png";
				document.body.appendChild(a);
				a.click();
				setTimeout(function() { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
			}, "image/png");
		});
		document.getElementById("sqShare").addEventListener("click", function() {
			var s = dlg._shop;
			var url = shopPageUrl(s, false);
			if (navigator.share) {
				navigator.share({ title: s.name, url: url }).catch(function() {});
			} else if (navigator.clipboard && navigator.clipboard.writeText) {
				navigator.clipboard.writeText(url).then(function() {
					if (typeof showToast === "function") showToast(t("profile.qrLinkCopied"));
				}, function() { if (typeof showToast === "function") showToast(url); });
			} else if (typeof showToast === "function") {
				showToast(url);
			}
		});
	}
	dlg._shop = shop;
	if (!dlg.open) dlg.showModal();
	loadQrLib().then(function(lib) {
		drawShopQr(canvas, shop, lib);
		dl.disabled = false;
	}, function() {
		err.textContent = t("profile.qrFailed");
		err.hidden = false;
	});
}
function renderShopReviews(shop) {
	var reviews = getReviews(shop.numId);
	var grid = document.getElementById("profShopReviewsList");
	grid.innerHTML = "";
	reviews.forEach(function(r) {
		var avg = Math.round((r.taste + r.atmosphere + r.service) / 3 * 10) / 10;
		var imgs = r.images || [];
		var score = '<span class="profgtile-score"><i class="fas fa-star" aria-hidden="true"></i>' + avg + "</span>";
		grid.appendChild(profGridTile({
			label: (r.author || "") + " " + avg,
			extraClass: imgs.length ? "" : "is-text",
			html: imgs.length
				? '<img loading="lazy" decoding="async" src="' + safeImgSrc(imgs[0]) + '" alt="" loading="lazy"/>' + score + '<span class="profgtile-cap">' + escapeHtml(r.author || "") + "</span>"
				: '<span class="profgtile-text"><b>' + escapeHtml(r.author || "") + '</b><span class="profgtile-quote">' + escapeHtml(r.text || t("restaurant.noReviewText")) + "</span></span>" + score,
			onOpen: function() { window.location.href = "restaurant.html?id=" + encodeURIComponent(shop.numId); }
		}));
	});
	document.getElementById("profShopReviewsEmpty").hidden = reviews.length > 0;
	document.getElementById("ptabCountShopReviews").textContent = reviews.length;
}
function setupShopTabs(shop) {
	var key = String(shop.numId);
	var bar = document.getElementById("profTabs");
	bar.hidden = false;
	bar.querySelectorAll(".proftab").forEach(function(b) {
		b.addEventListener("click", function() { showProfileTab(this.getAttribute("data-ptab")); });
	});
	var savedTab = null;
	try { savedTab = sessionStorage.getItem(profTabKey()); } catch (e) {}
	showProfileTab(savedTab || "posts");
	renderShopReviews(shop);
	if (typeof syncReviewsWithSupabase === "function") {
		syncReviewsWithSupabase(shop.numId, function() { if (profPage.key === key) renderShopReviews(shop); });
	}
}

function renderPersonalProfile() {
	document.getElementById("profContent").hidden = false;
	wireSwitcherButtons();

	var me = getMe() || session;
	function refreshProfileHeader(u) {
		var avatarEl = document.getElementById("profAvatar");
		if (u.avatar) {
			avatarEl.style.background = "var(--cream2) center/cover no-repeat url('" + cssUrl(u.avatar) + "')";
			avatarEl.textContent = "";
		} else {
			avatarEl.style.background = "";
			avatarEl.textContent = u.name.charAt(0).toUpperCase();
		}
		document.getElementById("profName").textContent = u.name;
		var handleEl = document.getElementById("profHandle");
		if (handleEl) {
			handleEl.textContent = u.username ? "@" + u.username : "";
			handleEl.hidden = !u.username;
		}
		var bioEl = document.getElementById("profBio");
		if (bioEl) {
			if (u.bio) {
				bioEl.textContent = u.bio;
				bioEl.hidden = false;
			} else {
				bioEl.hidden = true;
			}
		}
	}
	refreshProfileHeader(me);
	document.getElementById("profEmail").textContent = session.email;
	refreshLevelCard();
	renderProfileDiary();

	/* --- Food DNA (ทุกบัญชี) — กดปุ่มเพื่อดูรายละเอียดเป็น popup --- */
	var dnaCardBtn = document.getElementById("dnaCardBtn");
	var dnaCardHint = document.getElementById("dnaCardHint");
	function refreshDnaCard(u) {
		dnaCardBtn.onclick = null;
		if (u.foodDNA) {
			dnaCardHint.textContent = t("profile.dnaCardHintHas");
			var dna = u.foodDNA;
			var maxBudget = 300;
			var maxDist = 3000;
			var rows = [];
			if (dna.ชอบหมวด && dna.ชอบหมวด.length) {
				rows.push({ label: t("dna.category"), value: dna.ชอบหมวด.map(catLabel).join(", "), pct: 100 });
			}
			rows.push({ label: t("dna.cuisine"), value: dna.ชอบชาติอาหาร.map(catLabel).join(", "), pct: 100 });
			rows.push({ label: t("dna.flavor"), value: dna.ชอบรส.map(catLabel).join(", "), pct: 100 });
			rows.push({ label: t("dna.budget"), value: "฿" + dna.งบเฉลี่ยที่ใช้บ่อย, pct: Math.min(100, Math.round((dna.งบเฉลี่ยที่ใช้บ่อย / maxBudget) * 100)) });
			rows.push({ label: t("dna.distance"), value: distanceText(dna.ระยะที่ยอมไป), pct: Math.min(100, Math.round((dna.ระยะที่ยอมไป / maxDist) * 100)) });
			var dnaHtml = "";
			rows.forEach(function(r) {
				dnaHtml +=
					'<div class="obdnarow">' +
						'<div class="obdnalbl"><span>' + r.label + '</span><span>' + escapeHtml(r.value) + '</span></div>' +
						'<div class="obdnabar"><span style="width:' + r.pct + '%;"></span></div>' +
					"</div>";
			});
			dnaHtml += '<a href="profile-setup.html" class="rdghost" style="width:100%;margin-top:12px;"><i class="fas fa-rotate me-1"></i><span>' + t("profile.retakeTest") + "</span></a>";
			dnaCardBtn.onclick = function() {
				openProfDetailPop('<i class="fas fa-dna me-2"></i>' + t("profile.foodDna"), dnaHtml);
			};
		} else {
			dnaCardHint.textContent = t("profile.dnaCardHintNone");
			var noDnaHtml =
				'<p style="font-size:.82rem;color:#999;margin-bottom:14px;">' + t("profile.noDnaDesc") + "</p>" +
				'<a href="profile-setup.html" class="btn-red profbtn"><i class="fas fa-flask"></i><span>' + t("profile.takeTest") + "</span></a>";
			dnaCardBtn.onclick = function() {
				openProfDetailPop('<i class="fas fa-dna me-2"></i>' + t("profile.foodDna"), noDnaHtml);
			};
		}
	}
	refreshDnaCard(me);

	// กำลังติดตาม = นักชิม/เพจร้านที่ติดตาม + ร้านที่ติดตาม (เดิมนับแค่คน ร้านไม่ถูกนับ)
	function refreshFollowingStat() {
		var n = getFollowedUsers().length + getFollowedShops().length;
		document.getElementById("igStatFollowing").textContent = n;
		var c = document.getElementById("fsCountFollowing");
		if (c) c.textContent = n;
		refreshLevelCard(); // ติดตาม/เลิกติดตาม = XP เปลี่ยน
	}
	refreshFollowingStat();
	// ผู้ติดตาม = คนที่กดติดตามเรา นับจริงจาก Supabase (ไม่มีเน็ต/ยังไม่ต่อ Supabase → คง 0 ไว้)
	if (typeof sbCountRows === "function") {
		sbCountRows("follows", { target_type: "profile", target_id: me.id }).then(function(n) {
			if (n === null) return;
			document.getElementById("igStatFollowers").textContent = formatLikeCount(n);
			document.getElementById("fsCountFollowers").textContent = n;
		});
	}
	setupFollowSheet(me, refreshFollowingStat);

	// ดึงโปรไฟล์ (ชื่อ/bio/รูป/Food DNA)/โพสต์/ไลก์/ติดตามจริงจาก Supabase มาผสาน เผื่อทำไว้จากเครื่องอื่น (progressive enhancement)
	if (typeof syncMyProfileWithSupabase === "function") {
		syncMyProfileWithSupabase(function() {
			refreshProfileHeader(getMe());
			refreshDnaCard(getMe());
		});
	}
	if (typeof syncMyUsernameWithSupabase === "function") {
		syncMyUsernameWithSupabase(function() { refreshProfileHeader(getMe()); });
	}
	if (typeof syncLikesAndFollowsWithSupabase === "function") {
		// ผลเดียวกันใช้ทั้งตัวเลขติดตาม และแท็บร้านที่ถูกใจ (ไม่ยิงซ้ำสองรอบ)
		// ถูกใจ/ติดตาม ยังใช้คำนวณ XP (ไม่มีแท็บกิจกรรมแล้ว จึงไม่ต้องวาดแท็บใหม่)
		syncLikesAndFollowsWithSupabase(refreshFollowingStat);
	}
	// โปรไฟล์ส่วนตัว = โปรไฟล์ไดอารี่อาหาร ไม่มีโพสต์/แท็บกิจกรรม/ตัวเลขโพสต์-ผู้ติดตามแบบโซเชียลแล้ว
	// (ข้อมูลโพสต์เดิมยังอยู่ครบ ฟีดหน้าแรกและโปรไฟล์ร้านยังใช้) — โพสต์/รีวิวเดิมยังนับ XP เลยยัง sync ไว้
	// หัวโปรไฟล์แถวเดียว (รูปเล็ก ชื่อ ป้าย Lv bio) ให้ไดอารี่ขึ้นมาอยู่ในจอแรก — อีเมลดูได้ในหน้าตั้งค่า
	// การ์ด XP ย้ายไปอยู่ในป้าย Lv (กดแล้วเปิดรายละเอียด) ไม่เป็นการ์ดใหญ่บนหน้าไดอารี่แล้ว
	document.body.classList.add("prof-diarymode");
	document.querySelector("#profContent .ighead .igstats").hidden = true;
	document.getElementById("profEmail").hidden = true;
	document.getElementById("profLevelCard").hidden = true;
	// หัวโปรไฟล์ใหม่: ปก · วงแหวน XP · แถวตัวเลข · ไข่ของฉัน (โปรไฟล์ส่วนตัวเท่านั้น)
	document.getElementById("profCover").hidden = false;
	document.getElementById("profQuick").hidden = false;
	document.getElementById("pqLevel").onclick = function() { document.getElementById("profLevelCard").onclick(); };
	paintProfEggRow();
	if (typeof syncPostsWithSupabase === "function") syncPostsWithSupabase(refreshLevelCard);
	syncPersonalExtras(me);
	setupDiaryPrivacy();
}

// รีวิวของฉัน (นับ XP) และร้านที่บันทึกไว้ (ขึ้นใน "ร้านอาหารโปรด") จาก Supabase — เผื่อทำไว้จากเครื่องอื่น
function syncPersonalExtras(me) {
	if (typeof sbClient !== "undefined" && sbClient && me && /^[0-9a-f-]{36}$/i.test(me.id)) {
		Promise.resolve(sbClient.from("reviews").select("*").eq("user_id", me.id)).then(function(res) {
			if (res.error || !res.data) return;
			var byShop = {};
			res.data.forEach(function(row) {
				(byShop[row.shop_id] = byShop[row.shop_id] || []).push(sbReviewRowToLocal(row));
			});
			Object.keys(byShop).forEach(function(shopId) { mergeRemoteReviewsIntoLocal(shopId, byShop[shopId]); });
			refreshLevelCard();
		}).catch(function() {});
	}
	if (typeof syncSavedShopsWithSupabase === "function") syncSavedShopsWithSupabase(renderProfileDiary);
}

/* --- ความเป็นส่วนตัวของไดอารี่ — ปุ่มบนหัวโปรไฟล์บอกสถานะจริงจากฐานข้อมูล กดแล้วเลือก ส่วนตัว/สาธารณะ --- */
function setupDiaryPrivacy() {
	if (typeof diaryGetMyVisibility !== "function") return;
	var btn = document.getElementById("diaryPrivacyBtn");
	var dialog = document.getElementById("diaryPrivacyDialog");
	var form = document.getElementById("dpForm");
	var current = diaryCachedVisibility();
	var localOnly = !diaryUsesServer();
	function paintButton() {
		document.getElementById("diaryPrivacyIcon").className = "fas " + (current === "public" ? "fa-globe" : "fa-lock");
		var label = document.getElementById("diaryPrivacyLabel");
		label.setAttribute("data-i18n", current === "public" ? "profile.privacyPublic" : "profile.privacyPrivate");
		label.textContent = t(label.getAttribute("data-i18n"));
	}
	paintButton();
	diaryGetMyVisibility().then(function(res) {
		current = res.visibility;
		paintButton();
	});
	btn.addEventListener("click", function() {
		form.querySelector('input[value="' + current + '"]').checked = true;
		var pub = form.querySelector('input[value="public"]');
		pub.disabled = localOnly;
		var note = document.getElementById("dpNote");
		note.hidden = !localOnly;
		note.textContent = localOnly ? t("profile.privacyLocalOnly") : "";
		document.getElementById("dpErr").hidden = true;
		dialog.showModal();
	});
	dialog.querySelectorAll("[data-close]").forEach(function(b) {
		b.addEventListener("click", function() { dialog.close(); });
	});
	form.addEventListener("submit", function(e) {
		e.preventDefault();
		var picked = form.querySelector('input[name="dpVis"]:checked');
		if (!picked || picked.value === current) {
			dialog.close();
			return;
		}
		var save = document.getElementById("dpSave");
		save.disabled = true;
		diarySetMyVisibility(picked.value).then(function(res) {
			save.disabled = false;
			if (res.error) {
				// ไม่เปลี่ยนสถานะบนปุ่มถ้าฐานข้อมูลยังไม่ได้บันทึกจริง
				var err = document.getElementById("dpErr");
				err.textContent = t(res.error === "localOnly" ? "profile.privacyLocalOnly" : "profile.privacySaveFailed");
				err.hidden = false;
				return;
			}
			current = res.visibility;
			paintButton();
			dialog.close();
			showToast(t(current === "public" ? "profile.privacyNowPublic" : "profile.privacyNowPrivate"));
		});
	});
}

/* --- โพสต์ของฉัน: ฟอร์มเพิ่มโพสต์ + แสดงกริดโพสต์ ---
   (เวอร์ชันย่อของฟีเจอร์คอมมูนิตี้ - ภาพ + แคปชั่นเท่านั้น ยังไม่รองรับสตอรี่/รีล/วิดีโอ) */
var POST_MAX_IMAGES = CHIMCHIM_MAX_IMAGES; // 10 รูปต่อโพสต์ (ค่ากลางใน core.js)
function initMyPosts() {
	var toggle = document.getElementById("addPostToggle");
	var form = document.getElementById("postForm");
	var listBox = document.getElementById("postImgList");
	var submitBtn = document.getElementById("postSubmitBtn");
	var chosenImages = [];
	var editingPostId = null; // null = กำลังสร้างโพสต์ใหม่, มีค่า = กำลังแก้ไขโพสต์เดิม

	var uploadBox = document.getElementById("postImgUploadBox");
	var countEl = document.getElementById("postImgCount");
	function renderChosenImages() {
		listBox.innerHTML = "";
		chosenImages.forEach(function(src, idx) {
			var thumb = document.createElement("div");
			thumb.className = "postimgthumb" + (idx === 0 ? " iscover" : "");
			thumb.innerHTML = '<img loading="lazy" decoding="async" src="' + safeImgSrc(src) + '" alt=""/>' +
				(idx === 0 ? '<span class="postimgcover">' + t("profile.coverPhoto") + '</span>' : "") +
				'<button type="button" title="' + t("common.removePhoto") + '"><i class="fas fa-times"></i></button>';
			thumb.querySelector("button").addEventListener("click", function(e) {
				e.stopPropagation();
				chosenImages.splice(idx, 1);
				renderChosenImages();
			});
			// แตะรูปไหนก็ได้ = ตั้งเป็นรูปปก (ย้ายไปไว้รูปแรก ซึ่งเป็นรูปที่โชว์ในกริดโปรไฟล์/ฟีดก่อน)
			if (idx > 0) {
				thumb.title = t("profile.setAsCover");
				thumb.addEventListener("click", function() {
					chosenImages.unshift(chosenImages.splice(idx, 1)[0]);
					renderChosenImages();
				});
			}
			listBox.appendChild(thumb);
		});
		// ช่อง "+ เพิ่มรูป" ต่อท้ายตาราง แทนกล่องอัปโหลดใหญ่ (กล่องใหญ่โชว์เฉพาะตอนยังไม่มีรูปเลย)
		if (chosenImages.length && chosenImages.length < POST_MAX_IMAGES) {
			var addTile = document.createElement("label");
			addTile.className = "postimgadd";
			addTile.setAttribute("for", "postImgFile");
			addTile.innerHTML = '<i class="fas fa-plus"></i><span>' + t("profile.addMorePhotos") + "</span>";
			listBox.appendChild(addTile);
		}
		uploadBox.hidden = chosenImages.length > 0;
		countEl.hidden = chosenImages.length === 0;
		countEl.textContent = t("photos.count").replace("{n}", chosenImages.length).replace("{max}", POST_MAX_IMAGES);
		countEl.classList.toggle("full", chosenImages.length >= POST_MAX_IMAGES);
		document.getElementById("postImgFile").disabled = chosenImages.length >= POST_MAX_IMAGES;
	}

	function resetFormToCreateMode() {
		editingPostId = null;
		form.reset();
		chosenImages = [];
		renderChosenImages();
		submitBtn.innerHTML = '<i class="fas fa-paper-plane"></i><span>' + t("profile.postBtn") + "</span>";
	}

	// อัปโหลดรูปจริงจากเครื่องผู้ใช้เอง (แทนดรอปดาวน์เลือกรูปสต็อกเดิม) เลือกได้หลายรูปพร้อมกัน สูงสุด 10 รูปต่อโพสต์
	wireMultiImageUpload("postImgFile", function(dataUrls) {
		dataUrls.forEach(function(dataUrl) {
			if (chosenImages.length < POST_MAX_IMAGES) chosenImages.push(dataUrl);
		});
		renderChosenImages();
		// บนมือถือ พอเลือกรูปแล้วฟอร์มจะยาวขึ้นเยอะ ปุ่มโพสต์อาจตกขอบจอไปโดยไม่รู้ตัวว่าต้องเลื่อนลงไปกด
		// เลื่อนจอให้เห็นปุ่มเองเลย กันปัญหา "กดปุ่มไม่ติด" ทั้งที่จริง ๆ แค่มองไม่เห็นปุ่ม
		setTimeout(function() {
			submitBtn.scrollIntoView({ behavior: "smooth", block: "end" });
		}, 100);
	}, {
		// เกิน 10 รูป: ไฟล์ส่วนเกินไม่ถูกอ่านเลย + แจ้งเตือนว่าตัดไปกี่รูป (ดู แจ้งปัญหาการเลือกรูป)
		remaining: function() { return POST_MAX_IMAGES - chosenImages.length; },
		onBusy: function(on) {
			postImgBusy = on;
			document.getElementById("postImgBusy").hidden = !on;
		}
	});
	var postImgBusy = false;

	toggle.addEventListener("click", function() {
		if (form.style.display === "none") {
			resetFormToCreateMode();
			form.style.display = "block";
		} else {
			form.style.display = "none";
		}
		toggle.setAttribute("aria-expanded", form.style.display === "none" ? "false" : "true");
	});

	// เปิดฟอร์มเดิมมาแก้ไข พรีฟิลรูป+แคปชั่นของโพสต์นั้น สลับปุ่มเป็นโหมดแก้ไข
	window.startEditingPost = function(post) {
		editingPostId = post.id;
		chosenImages = getPostImages(post).slice();
		renderChosenImages();
		document.getElementById("postCaption").value = post.caption || "";
		submitBtn.innerHTML = '<i class="fas fa-floppy-disk"></i><span>' + t("profile.saveChangesPost") + "</span>";
		form.style.display = "block";
		form.scrollIntoView({ behavior: "smooth", block: "nearest" });
	};

	form.addEventListener("submit", function(e) {
		e.preventDefault();
		var errBox = document.getElementById("postErr");
		errBox.classList.remove("show");
		var caption = document.getElementById("postCaption").value.trim();
		// โพสต์ได้ทั้ง ข้อความล้วน / รูปล้วน / รูป+ข้อความ — แค่ต้องมีอย่างใดอย่างหนึ่ง
		if (chosenImages.length === 0 && !caption) {
			errBox.textContent = t("profile.needCaptionOrPhoto");
			errBox.classList.add("show");
			return;
		}

		if (postImgBusy) {
			errBox.textContent = t("photos.waitPreparing");
			errBox.classList.add("show");
			return;
		}
		// กันกดซ้ำ: ปุ่มถูกปิดตั้งแต่กดครั้งแรกจนได้ผลจริง (กด Enter ในช่องแคปชั่นซ้ำ ๆ ก็ไม่ส่งซ้ำ)
		if (submitBtn.disabled) return;
		// โปรไฟล์ที่ใช้งานถูกเปลี่ยน (จากหน้าต่างอื่น) หลังเปิดหน้านี้ → ไม่ส่ง กันโพสต์ผิดบัญชี
		if (getActivePersona() !== profPage.key) {
			errBox.textContent = t("profile.profileChangedElsewhere");
			errBox.classList.add("show");
			return;
		}
		var submitHtml = submitBtn.innerHTML;
		submitBtn.disabled = true;
		function showStatus(text) {
			submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i><span>' + escapeHtml(text) + "</span>";
		}
		showStatus(chosenImages.length ? t("photos.uploading").replace("{n}", chosenImages.length) : t("photos.saving"));
		function onProgress(p) {
			if (p.stage === "uploading") showStatus(t("photos.uploadingProgress").replace("{done}", p.done).replace("{total}", p.total));
			else if (p.stage === "saving") showStatus(t("photos.saving"));
		}
		function finish(result, okToast) {
			submitBtn.disabled = false;
			if (!result.ok) {
				// ฟอร์มยังเก็บรูป/แคปชั่นไว้ครบ กดโพสต์ใหม่ได้ทันที (รูปที่อัปไปแล้วรอบก่อนถูกลบทิ้งแล้ว ไม่ซ้ำ)
				submitBtn.innerHTML = submitHtml;
				errBox.textContent = t("postSaveFailed." + (result.reason || "server"));
				errBox.classList.add("show");
				errBox.scrollIntoView({ behavior: "smooth", block: "nearest" });
				return;
			}
			resetFormToCreateMode();
			form.style.display = "none";
			showToast(okToast);
			renderMyPosts();
		}

		if (editingPostId) {
			updatePost(editingPostId, { images: chosenImages, caption: caption }, onProgress).then(function(result) {
				finish(result, t("profile.postUpdatedToast"));
			});
			return;
		}

		var activePage = getActivePostingPage(); // ตรวจสิทธิ์แล้วตอนเปิดหน้า + addPost ถามเซิร์ฟเวอร์ซ้ำ + RLS บังคับอีกชั้น
		addPost(session.id, chosenImages, caption, activePage ? activePage.numId : null, onProgress).then(function(result) {
			finish(result, activePage ? t("profile.postedAsToast").replace("{name}", activePage.name) : t("profile.postedToast"));
		});
	});

	renderMyPosts();
}

// เพจที่กำลังใช้โพสต์อยู่ตอนนี้ (ถ้าเลือก "โพสต์ในนามเพจ" ไว้ใน Settings) — คืนค่า null ถ้าโพสต์ในนามตัวเอง
// = โปรไฟล์ร้านที่หน้านี้แสดงอยู่ (ตรวจสิทธิ์กับเซิร์ฟเวอร์แล้วตอนเปิดหน้า) ไม่ใช่ค่าใน localStorage ตรง ๆ
function getActivePostingPage() {
	if (profPage.type !== "shop") return null;
	var s = profPage.shop;
	return { numId: s.numId, name: s.name, img: s.img };
}

function closeAllPostMenus() {
	document.querySelectorAll("#myPostGrid .ppostmenu").forEach(function(m) { m.remove(); });
	document.querySelectorAll("#myPostGrid .ppost.menuopen").forEach(function(el) { el.classList.remove("menuopen"); });
}
// แตะที่อื่นนอกเมนู ⋯ ของโพสต์ = ปิดเมนู
document.addEventListener("click", function(e) {
	if (!e.target.closest || !e.target.closest(".ppost")) closeAllPostMenus();
});
function renderMyPosts() {
	refreshLevelCard(); // โพสต์ใหม่/ลบโพสต์/sync โพสต์เสร็จ = XP เปลี่ยน
	var grid = document.getElementById("myPostGrid");
	var emptyMsg = document.getElementById("myPostEmpty");
	var activePage = getActivePostingPage();

	/* --- แถบ "กำลังโพสต์ในนาม" เหนือปุ่มเพิ่มโพสต์ --- */
	var row = document.getElementById("postingAsRow");
	if (row) {
		var meNow = getMe() || session;
		var asName = activePage ? activePage.name : meNow.name;
		var asImg = activePage ? activePage.img : meNow.avatar;
		var av = document.getElementById("postingAsAvatar");
		av.style.backgroundImage = asImg && cssUrl(asImg) ? "url('" + cssUrl(asImg) + "')" : "";
		av.textContent = asImg && cssUrl(asImg) ? "" : (asName || "?").charAt(0).toUpperCase();
		document.getElementById("postingAsLabel").textContent = t("profile.postingAsName").replace("{name}", asName);
		row.hidden = false;
	}

	grid.innerHTML = "";
	var posts = activePage ? getPostsByPage(activePage.numId) : getPostsByUser(session.id);
	var igStatPosts = document.getElementById("igStatPosts");
	if (igStatPosts) igStatPosts.textContent = posts.length;
	var tabCountPosts = document.getElementById("ptabCountPosts");
	if (tabCountPosts) tabCountPosts.textContent = posts.length;
	if (posts.length === 0) {
		emptyMsg.textContent = t(activePage ? "profile.emptyShopPosts" : "profile.emptyPosts");
		emptyMsg.hidden = false;
		return;
	}
	emptyMsg.hidden = true;
	var posterName = activePage ? activePage.name : session.name;
	var posterColor = activePage ? "var(--cream2)" : "var(--avatar-grad, linear-gradient(135deg, #4a4852, #1f1e24))";
	posts.forEach(function(p) {
		var images = getPostImages(p);
		var el = document.createElement("div");
		el.className = "ppost card-enter";
		el.innerHTML =
			postCoverHtml(images, p.caption) +
			(images.length > 1 ? '<i class="fas fa-clone ppostmulti" title="' + t("common.photoCount").replace("{n}", images.length) + '"></i>' : "") +
			(images.length ? '<div class="ppostcap">' + escapeHtml(p.caption) + '</div>' : "") +
			// ปุ่ม ⋯ มุมขวาบนปุ่มเดียว รวม แก้ไข/ลบ ไว้ในเมนู (เดิมเป็นปุ่มดินสอ + ✕ แยกกัน และ ✕ ลบทันทีไม่ถามก่อน)
			'<button type="button" class="ppostmore" aria-label="' + t("profile.postOptions") + '"><i class="fas fa-ellipsis"></i></button>';
		el.addEventListener("click", function() {
			if (el.querySelector(".ppostmenu")) {
				closeAllPostMenus();
				return;
			}
			openPostView({ id: p.id, images: images, caption: p.caption, posterName: posterName, posterColor: posterColor, posterId: p.userId });
		});
		el.querySelector(".ppostmore").addEventListener("click", function(e) {
			e.stopPropagation();
			var open = el.querySelector(".ppostmenu");
			closeAllPostMenus();
			if (open) return;
			var menu = document.createElement("div");
			menu.className = "ppostmenu";
			menu.innerHTML =
				'<button type="button" data-act="edit"><i class="fas fa-pen"></i>' + t("common.editPost") + "</button>" +
				'<button type="button" data-act="delete" class="danger"><i class="fas fa-trash-can"></i>' + t("common.deletePost") + "</button>";
			menu.addEventListener("click", function(ev) {
				ev.stopPropagation();
				var btn = ev.target.closest("button");
				if (!btn) return;
				closeAllPostMenus();
				if (btn.getAttribute("data-act") === "edit") {
					startEditingPost(p);
				} else {
					// หน้าต่างยืนยันก่อนลบ — โชว์รูปปก + แคปชั่นของโพสต์นั้น ให้แน่ใจว่ากำลังลบโพสต์ที่ถูกอัน
					showConfirmDialog({
						title: t("profile.deletePostTitle"),
						message: (p.caption ? "“" + p.caption + "” — " : "") + t("profile.confirmDeletePost"),
						confirmText: t("common.deletePost"),
						image: images[0]
					}).then(function(yes) {
						if (!yes) return;
						deletePost(p.id);
						renderMyPosts();
						showToast(t("profile.postDeletedToast"));
					});
				}
			});
			el.appendChild(menu);
			el.classList.add("menuopen");
		});
		grid.appendChild(el);
	});
}


/* =====================================================================
   รายชื่อผู้ติดตาม / กำลังติดตาม (แผ่นเลื่อนขึ้นจากล่าง) — กดเลขบนหัวโปรไฟล์แล้วดูได้ในหน้านี้เลย
   กำลังติดตาม: นักชิม + ร้าน (มีปุ่มเลิกติดตามในแถว) / ผู้ติดตาม: ดึงจาก Supabase (มีปุ่ม "ติดตามกลับ")
   ===================================================================== */
function setupFollowSheet(me, onFollowChanged) {
	var sheet = document.getElementById("followSheet");
	var list = document.getElementById("fsheetList");
	if (!sheet || !list) return;
	var currentTab = "following";
	var profileCache = {}; // uuid → { name, avatar } จาก Supabase
	var lastFocus = null;

	function isUuid(id) { return /^[0-9a-f-]{36}$/i.test(String(id)); }
	function avatarHtml(row) {
		return row.avatar
			? '<span class="fsrow-avatar" style="background-image:url(\'' + cssUrl(row.avatar) + '\')"></span>'
			: '<span class="fsrow-avatar fsrow-letter">' + escapeHtml((row.name || "?").trim().charAt(0).toUpperCase()) + "</span>";
	}
	// แปลง id ที่ติดตามอยู่ → ข้อมูลแถว (ชื่อ รูป ลิงก์) — หาไม่เจอคืน null
	function resolveUser(id) {
		if (/^bu-/.test(id)) {
			var bu = หาเพจร้านBUจากId(id.slice(3));
			return bu ? { key: id, kind: "user", name: bu.name, avatar: bu.avatar, sub: t("following.restaurants"), link: "public-profile.html?u=" + encodeURIComponent(id) } : null;
		}
		if (typeof getPageById === "function") {
			var page = getPageById(id);
			if (page) return { key: id, kind: "user", name: page.name, avatar: page.avatar, sub: t("following.restaurants"), link: "public-profile.html?u=page-" + encodeURIComponent(id) };
		}
		var local = getUsers().filter(function(u) { return u.id === id; })[0];
		var info = profileCache[id] || (local ? { name: local.name, avatar: local.avatar || null } : null);
		if (!info || !info.name) return null;
		return { key: id, kind: "user", name: info.name, avatar: info.avatar, sub: t("following.foodie"), link: "public-profile.html?u=" + encodeURIComponent(id) };
	}
	function followingRows() {
		var rows = [];
		getFollowedUsers().forEach(function(id) {
			var r = resolveUser(id);
			if (r) rows.push(r);
		});
		getFollowedShops().forEach(function(shopId) {
			var shop = หาร้านจากId(shopId);
			if (shop) rows.push({ key: shopId, kind: "shop", name: shop.ร้าน, avatar: shop.รูป, sub: catLabel(shop.หมวด), link: "restaurant.html?id=" + shopId });
		});
		return rows;
	}
	function isFollowing(row) {
		return row.kind === "shop" ? isShopFollowed(row.key) : isUserFollowed(row.key);
	}
	function buildRow(row) {
		var el = document.createElement("div");
		el.className = "fsrow";
		el.innerHTML =
			'<a class="fsrow-main" href="' + row.link + '">' + avatarHtml(row) +
				'<span class="fsrow-text"><b></b><small></small></span></a>' +
			'<button type="button" class="fsrow-btn"></button>';
		el.querySelector("b").textContent = row.name;
		el.querySelector("small").textContent = row.sub || "";
		var btn = el.querySelector(".fsrow-btn");
		function paint() {
			var on = isFollowing(row);
			btn.classList.toggle("is-on", on);
			btn.textContent = on ? t("common.following") : (currentTab === "followers" ? t("profile.followBack") : t("common.follow"));
		}
		paint();
		btn.addEventListener("click", function() {
			var r = row.kind === "shop" ? toggleFollowShop(row.key) : toggleFollowUser(row.key);
			if (r === null) return; // ยังไม่ล็อกอิน
			paint();
			if (typeof onFollowChanged === "function") onFollowChanged();
		});
		return el;
	}
	function renderList(rows, emptyKey) {
		list.innerHTML = "";
		if (!rows.length) {
			list.innerHTML = '<p class="fsheet-empty"></p>';
			list.querySelector("p").textContent = t(emptyKey);
			return;
		}
		rows.forEach(function(r) { list.appendChild(buildRow(r)); });
	}
	function fetchProfiles(ids) {
		var need = ids.filter(function(id) { return isUuid(id) && !profileCache[id]; });
		if (!need.length || typeof sbClient === "undefined" || !sbClient) return Promise.resolve();
		return Promise.resolve(sbClient.from("profiles").select("id, name, avatar_url").in("id", need)).then(function(res) {
			if (res.error) return Promise.resolve(sbClient.from("profiles").select("id, name").in("id", need));
			return res;
		}).then(function(res) {
			((res && res.data) || []).forEach(function(p) { profileCache[p.id] = { name: p.name, avatar: p.avatar_url || null }; });
		}).catch(function() {});
	}
	function showTab(tab) {
		currentTab = tab;
		sheet.querySelectorAll(".fsheet-tab").forEach(function(b) {
			var on = b.getAttribute("data-tab") === tab;
			b.classList.toggle("active", on);
			b.setAttribute("aria-selected", on ? "true" : "false");
		});
		if (tab === "following") {
			renderList(followingRows(), "profile.followingEmpty");
			// ชื่อนักชิมที่เครื่องนี้ไม่เคยเห็น → ถาม Supabase แล้ววาดใหม่
			fetchProfiles(getFollowedUsers()).then(function() {
				if (currentTab === "following") renderList(followingRows(), "profile.followingEmpty");
			});
			return;
		}
		list.innerHTML = '<p class="fsheet-empty"><i class="fas fa-spinner fa-spin"></i></p>';
		if (typeof sbClient === "undefined" || !sbClient) {
			renderList([], "profile.followersEmpty");
			return;
		}
		Promise.resolve(sbClient.from("follows").select("follower_id, created_at").eq("target_type", "profile").eq("target_id", me.id).order("created_at", { ascending: false })).then(function(res) {
			var ids = res.error ? [] : (res.data || []).map(function(r) { return r.follower_id; });
			document.getElementById("fsCountFollowers").textContent = ids.length;
			return fetchProfiles(ids).then(function() { return ids; });
		}).then(function(ids) {
			if (currentTab !== "followers") return;
			var rows = ids.map(function(id) {
				var info = profileCache[id];
				return info ? { key: id, kind: "user", name: info.name, avatar: info.avatar, sub: t("following.foodie"), link: "public-profile.html?u=" + encodeURIComponent(id) } : null;
			}).filter(Boolean);
			renderList(rows, "profile.followersEmpty");
		}).catch(function() { renderList([], "profile.followersEmpty"); });
	}
	function open(tab) {
		lastFocus = document.activeElement;
		sheet.hidden = false;
		document.body.style.overflow = "hidden";
		requestAnimationFrame(function() { sheet.classList.add("open"); });
		showTab(tab);
		var active = sheet.querySelector(".fsheet-tab.active");
		if (active) active.focus();
	}
	function close() {
		sheet.classList.remove("open");
		document.body.style.overflow = "";
		setTimeout(function() { sheet.hidden = true; }, 200);
		if (lastFocus && lastFocus.focus) lastFocus.focus();
	}
	document.getElementById("igFollowersBtn").addEventListener("click", function() { open("followers"); });
	document.getElementById("igFollowingBtn").addEventListener("click", function() { open("following"); });
	sheet.querySelectorAll(".fsheet-tab").forEach(function(b) {
		b.addEventListener("click", function() { showTab(this.getAttribute("data-tab")); });
	});
	document.getElementById("fsheetClose").addEventListener("click", close);
	sheet.addEventListener("click", function(e) { if (e.target === sheet) close(); });
	document.addEventListener("keydown", function(e) {
		if (e.key === "Escape" && !sheet.hidden) close();
	});
}


/* =====================================================================
   เลเวลนักชิมบนหน้าโปรไฟล์ — ป้าย "Lv.N ชื่อระดับ" ใต้ชื่อ + การ์ด XP/แถบความคืบหน้า
   กดการ์ดแล้วเห็นรายละเอียดว่าได้ XP จากกิจกรรมไหนบ้าง และต้องทำอะไรต่อเพื่อเลื่อนระดับ
   ===================================================================== */
/* ---- หัวโปรไฟล์ใหม่: ปกจากรูปไดอารี่ล่าสุด + สมุดตราประทับ + จำนวนตราประทับ ----
   ตราประทับ = บันทึกที่ผูกร้าน (สแกนคิวอาร์เช็กอินร้าน) · นับ "ร้านต่อวัน" แบบเดียวกับ XP (ไม่จำกัด 3 ตอนแสดง) */
function paintProfStampBook(entries) {
	var withImg = entries.filter(function(e) { return e.img; })[0];
	var cover = document.getElementById("profCoverImg");
	if (cover) {
		cover.hidden = !withImg;
		if (withImg) cover.src = withImg.img;
		document.getElementById("profCover").classList.toggle("has-photo", !!withImg);
	}
	var stamps = [], seen = {};
	entries.forEach(function(e) {
		if (!e.shopId) return;
		var k = e.date + ":" + e.shopId;
		if (seen[k]) return;
		seen[k] = true;
		var r = typeof หาร้านจากId === "function" ? หาร้านจากId(Number(e.shopId)) : null;
		stamps.push({ id: e.shopId, date: e.date, name: (r && r.ร้าน) || e.shop || "", img: r && r.รูป });
	});
	document.getElementById("pqStampsN").textContent = stamps.length;
	var list = document.getElementById("profStampList");
	var empty = document.getElementById("profStampEmpty");
	list.innerHTML = "";
	empty.hidden = stamps.length > 0;
	list.hidden = !stamps.length;
	stamps.slice(0, 8).forEach(function(s, i) {
		var li = document.createElement("li");
		var a = document.createElement("a");
		a.className = "pstamp";
		a.href = "diary.html?date=" + encodeURIComponent(s.date);
		a.style.setProperty("--tilt", ((i % 3) - 1) * 7 + "deg");
		a.innerHTML = '<span class="pstamp-ring"><img alt="" loading="lazy" decoding="async"/><i class="fas fa-store" aria-hidden="true"></i></span><small></small>';
		var img = a.querySelector("img");
		if (s.img) img.src = s.img; else img.remove();
		a.querySelector("small").textContent = diaryFormatDate(s.date, { day: "numeric", month: "short" });
		a.setAttribute("aria-label", t("profile.stampLabel").replace("{name}", s.name).replace("{date}", diaryFormatDate(s.date, { day: "numeric", month: "long" })));
		a.title = s.name;
		li.appendChild(a);
		list.appendChild(li);
	});
}
// ไข่ของฉัน: สกินที่ใส่อยู่ (จำไว้ในเครื่องจากหน้าสุ่ม แล้วถามเซิร์ฟเวอร์อีกที) — บัญชีจริงเท่านั้น กดแล้วไปหน้าสุ่ม (มีร้านสกิน)
function paintProfEggRow() {
	var row = document.getElementById("profEggRow");
	var session = getSession();
	if (!row || !session || !/^[0-9a-f-]{36}$/i.test(session.id || "")) return;
	var cached = null;
	try { cached = JSON.parse(localStorage.getItem("chimchim_egg_skin:" + session.id)); } catch (e) {}
	function paint(skin, name) {
		document.getElementById("profEggImg").src = skin && skin.image ? skin.image : "img/Dino/3.png";
		document.getElementById("profEggName").textContent = skin ? (name || t("profile.myEggWearing")) : t("profile.myEggPlain");
	}
	row.hidden = false;
	paint(cached, null);
	if (typeof sbSkinState !== "function") return;
	sbSkinState().then(function(st) {
		if (!st || !Array.isArray(st.skins)) return;
		var eq = st.equipped ? st.skins.filter(function(s) { return s.id === st.equipped; })[0] : null;
		var owned = st.skins.filter(function(s) { return s.owned; }).length;
		paint(eq, eq ? (getLang() === "en" ? eq.nameEn : eq.nameTh) : null);
		if (owned) document.getElementById("profEggName").textContent += " · " + t("profile.myEggOwned").replace("{n}", owned);
	});
}
// XP จากฐานข้อมูล (SQL Phase 29: รวมเช็กอิน/สแกนร้าน/ไดอารี่ + ฉายาที่เลือก) — บัญชีจริงใช้ตัวนี้ ไม่งั้นนับจากในเครื่อง
var profServerXp = null, profServerXpLoading = false, profServerXpAt = 0;
function loadProfServerXp() {
	if (typeof sbMyXp !== "function" || profServerXpLoading || Date.now() - profServerXpAt < 4000) return;
	var session = getSession();
	if (!session || !/^[0-9a-f-]{36}$/i.test(session.id || "")) return;
	profServerXpLoading = true;
	sbMyXp().then(function(x) {
		profServerXpLoading = false;
		profServerXpAt = Date.now();
		if (x) { profServerXp = x; refreshLevelCard(true); }
	});
}
function levelTitleName(titleLevel, lv) {
	return titleLevel && titleLevel <= lv.level ? t(CHIMCHIM_LEVELS[titleLevel - 1].name) : lv.name;
}
function refreshLevelCard(fromServer) {
	var session = getSession();
	var card = document.getElementById("profLevelCard");
	if (!session || !card || profPage.type === "shop") return; // โปรไฟล์ร้านไม่มีเลเวลนักชิม
	if (!fromServer) loadProfServerXp();
	var local = คำนวณXP(session.id);
	var info = profServerXp ? { xp: profServerXp.xp, counts: profServerXp } : local;
	var lv = เลเวลจากXP(info.xp);
	var titleLevel = profServerXp ? profServerXp.titleLevel || null : null;
	var title = levelTitleName(titleLevel, lv);
	document.getElementById("profRole").innerHTML = '<i class="fas fa-medal"></i> Lv.' + lv.level + " " + escapeHtml(title);
	document.getElementById("profLevelBadge").textContent = "Lv." + lv.level;
	document.getElementById("profLevelName").textContent = title;
	document.getElementById("profLevelXp").textContent = lv.next ? (info.xp + " / " + lv.next + " XP") : (info.xp + " XP");
	document.getElementById("profLevelBar").style.width = Math.round(lv.progress * 100) + "%";
	document.getElementById("profAvRing").style.setProperty("--xp", Math.round(lv.progress * 100));
	document.getElementById("profAvRing").title = lv.next ? (info.xp + " / " + lv.next + " XP") : (info.xp + " XP");
	document.getElementById("pqLevelN").textContent = "Lv." + lv.level;
	document.getElementById("profLevelNext").textContent = lv.next
		? t("level.toNext").replace("{n}", lv.next - info.xp).replace("{name}", lv.nextName)
		: t("level.maxed");
	card.setAttribute("aria-label", "Lv." + lv.level + " " + title + ", " + info.xp + " XP");
	// โปรไฟล์ไดอารี่ไม่แสดงการ์ด XP บนหน้า — กดป้าย Lv ข้างชื่อแล้วเปิดรายละเอียดเลเวลชุดเดียวกัน
	var rolePill = document.getElementById("profRole");
	rolePill.setAttribute("aria-label", t("level.title") + ": Lv." + lv.level + " " + title + ", " + info.xp + " XP");
	rolePill.onclick = function() { card.onclick(); };
	card.onclick = function() {
		// แหล่ง XP จากฐานข้อมูล (เช็กอิน/สแกนร้าน/ไดอารี่) แสดงเฉพาะเมื่อถามเซิร์ฟเวอร์ได้ — ไม่โชว์ 0 หลอก ๆ
		var rows = CHIMCHIM_XP_RULES.filter(function(r) { return !r.server || profServerXp; }).map(function(r) {
			var n = info.counts[r.key] || 0;
			return '<div class="lvlrow"><i class="fas fa-' + r.icon + '"></i><span>' + escapeHtml(t(r.label)) +
				'<small>' + escapeHtml(t("level.perEach").replace("{xp}", r.xp)) + "</small></span><b>" + n + " × " + r.xp + " = " + (n * r.xp) + " XP</b></div>";
		}).join("");
		// ฉายา: เลเวลที่ถึงแล้วกด "ใช้" ได้ (บัญชีจริงเท่านั้น — ฐานข้อมูลตรวจเลเวลอีกชั้น)
		var canPick = !!profServerXp && typeof sbSetTitle === "function";
		var ladder = CHIMCHIM_LEVELS.map(function(l, i) {
			var reached = info.xp >= l.min;
			var btn = "";
			if (canPick && reached) {
				var using = titleLevel === i + 1;
				btn = '<button type="button" class="lvltitlebtn' + (using ? " is-on" : "") + '" data-title="' + (i + 1) + '"' + (using ? ' aria-pressed="true"' : ' aria-pressed="false"') + ">" +
					escapeHtml(t(using ? "level.titleUsing" : "level.titleUse")) + "</button>";
			}
			return '<li class="' + (i + 1 === lv.level ? "cur" : (reached ? "done" : "")) + '"><span>Lv.' + (i + 1) + " " + escapeHtml(t(l.name)) + "</span><b>" + l.min + " XP</b>" + btn + "</li>";
		}).join("");
		var auto = canPick ? '<p class="lvltitlehint">' + escapeHtml(t("level.titleHint")) +
			' <button type="button" class="lvltitlebtn' + (!titleLevel ? " is-on" : "") + '" data-title="" aria-pressed="' + (!titleLevel) + '">' + escapeHtml(t("level.titleAuto")) + "</button></p>" : "";
		openProfDetailPop('<i class="fas fa-medal me-2"></i>' + escapeHtml(t("level.title")),
			'<p class="lvlsum">' + escapeHtml(t("level.youAre").replace("{lv}", lv.level).replace("{name}", lv.name).replace("{xp}", info.xp)) + "</p>" +
			'<div class="lvlrows">' + rows + "</div>" +
			'<div class="lvlladdertit">' + escapeHtml(t("level.allLevels")) + "</div>" + auto +
			'<ol class="lvlladder">' + ladder + "</ol>");
		document.querySelectorAll("#pdBody .lvltitlebtn").forEach(function(b) {
			b.addEventListener("click", function() {
				var v = b.getAttribute("data-title");
				b.disabled = true;
				sbSetTitle(v ? Number(v) : null).then(function(res) {
					if (!res || res.status !== "ok") { b.disabled = false; showToast(t("level.titleFailed")); return; }
					profServerXp.titleLevel = res.titleLevel || null;
					refreshLevelCard(true);
					card.onclick();
					showToast(t("level.titleSaved"));
				});
			});
		});
	};
}


/* =====================================================================
   กิจกรรมของฉัน (แถบแท็บไอคอนแบบ IG ใต้ข้อมูลโปรไฟล์) — ย้ายมาจากหน้าตั้งค่า
   โพสต์ (ตารางรูปเดิม) / ร้านที่ถูกใจ / รีวิวของฉัน / บันทึกไว้ — ข้อมูลจริงของผู้ที่ล็อกอินอยู่เท่านั้น
   สลับแท็บแล้วเปลี่ยนแค่เนื้อหาด้านล่าง ไม่โหลดหน้าใหม่ จำแท็บล่าสุดไว้ระหว่างเปิดแอป
   ===================================================================== */
// หมายเหตุ: setupProfileTabs ถูกเรียกจากโค้ดตั้งต้นด้านบนไฟล์ ก่อนบรรทัดนี้จะทำงาน
// จึงใช้ฟังก์ชัน (hoist ทั้งตัว) แทนตัวแปรที่มีค่าเริ่มต้น และไม่กำหนดค่าเริ่มให้ profReviewsLoading (ไม่งั้นจะทับค่า true)
function profTabKey() { return profPage.type === "shop" ? "chimchim_profile_tab_shop" : "chimchim_profile_tab"; }
function profPanes() {
	return profPage.type === "shop"
		? { posts: "profPostsCard", shopreviews: "ppaneShopReviews" }
		: { posts: "profPostsCard", likes: "ppaneLikes", reviews: "ppaneReviews", saves: "ppaneSaves" };
}
var profReviewsLoading;

// id ร้าน → ข้อมูลร้านจริง (ตัดร้านที่ถูกลบไปแล้ว และ id ซ้ำ ไม่ให้นับเกิน)
function ร้านจากรายการId(ids) {
	var seen = {};
	return ids.filter(function(id) {
		if (seen[id]) return false;
		seen[id] = true;
		return true;
	}).map(function(id) { return หาร้านจากId(id); }).filter(Boolean);
}

function showProfileTab(tab) {
	var panes = profPanes();
	if (!panes[tab]) tab = "posts";
	document.querySelectorAll("#profTabs .proftab").forEach(function(b) {
		var on = b.getAttribute("data-ptab") === tab;
		b.classList.toggle("active", on);
		b.setAttribute("aria-selected", on ? "true" : "false");
		b.tabIndex = on ? 0 : -1;
	});
	["profPostsCard", "ppaneLikes", "ppaneReviews", "ppaneSaves", "ppaneShopReviews"].forEach(function(id) {
		document.getElementById(id).hidden = panes[tab] !== id;
	});
	try { sessionStorage.setItem(profTabKey(), tab); } catch (e) {}
}

// แท็บ ร้านที่ถูกใจ / รีวิว / บันทึกไว้ + ตัวเลขบนแท็บ (โพสต์นับใน renderMyPosts)
/* --- ช่องในตาราง (แบบ IG/TikTok): โพสต์ / ร้าน / รีวิว — ทุกช่องสี่เหลี่ยมจัตุรัสเท่ากัน รูปเต็มช่อง (object-fit: cover) --- */
function profGridTile(opts) {
	var tile = document.createElement("button");
	tile.type = "button";
	tile.className = "profgtile" + (opts.extraClass ? " " + opts.extraClass : "");
	tile.setAttribute("aria-label", opts.label || "");
	tile.innerHTML = opts.html;
	tile.addEventListener("click", opts.onOpen);
	return tile;
}
function profPostTile(item) {
	return profGridTile({
		label: item.caption || item.posterName || "",
		extraClass: item.images.length ? "" : "is-text",
		html: item.images.length
			? '<img loading="lazy" decoding="async" src="' + safeImgSrc(item.images[0]) + '" alt="" loading="lazy"/>' +
				(item.images.length > 1 ? '<i class="fas fa-clone profgtile-ico" aria-hidden="true"></i>' : "")
			: '<span class="profgtile-text"><b>' + escapeHtml(item.posterName || "") + '</b><span class="profgtile-quote">' + escapeHtml(item.caption || "") + "</span></span>",
		onOpen: function() {
			openPostView({ id: item.id, images: item.images, caption: item.caption, posterName: item.posterName, posterColor: item.posterColor, posterAvatarUrl: item.posterAvatarUrl, posterId: item.userId });
		}
	});
}
function profShopTile(ร้าน) {
	return profGridTile({
		label: ร้าน.ร้าน,
		html: '<img loading="lazy" decoding="async" src="' + safeImgSrc(ร้าน.รูป) + '" alt="" loading="lazy"/>' +
			'<i class="fas fa-store profgtile-ico" aria-hidden="true"></i>' +
			'<span class="profgtile-cap">' + escapeHtml(ร้าน.ร้าน) + "</span>",
		onOpen: function() { window.location.href = "restaurant.html?id=" + ร้าน.id; }
	});
}
// รีวิว: ใช้รูปที่แนบในรีวิวเป็นภาพหลัก ไม่มีรูป = การ์ดข้อความ (ไม่ใช้รูปร้านแทน ไม่สร้างรูปปลอม)
function profReviewTile(r, ร้าน) {
	var avg = Math.round((r.taste + r.atmosphere + r.service) / 3 * 10) / 10;
	var score = '<span class="profgtile-score"><i class="fas fa-star" aria-hidden="true"></i>' + avg + "</span>";
	var html = r.images.length
		? '<img loading="lazy" decoding="async" src="' + safeImgSrc(r.images[0]) + '" alt="" loading="lazy"/>' + score +
			(r.images.length > 1 ? '<i class="fas fa-clone profgtile-ico" aria-hidden="true"></i>' : "") +
			'<span class="profgtile-cap">' + escapeHtml(ร้าน.ร้าน) + "</span>"
		: '<span class="profgtile-text">' +
				'<b>' + escapeHtml(ร้าน.ร้าน) + "</b>" +
				'<span class="profgtile-quote">' + escapeHtml(r.text || t("restaurant.noReviewText")) + "</span>" +
			"</span>" + score;
	return profGridTile({
		label: ร้าน.ร้าน + " " + avg,
		extraClass: r.images.length ? "" : "is-text",
		html: html,
		onOpen: function() { openMyReviewDetail(r, ร้าน); }
	});
}
// รายละเอียดรีวิว (ป๊อปอัปเดิมของหน้าโปรไฟล์): ร้าน คะแนน 3 ด้าน ข้อความ รูป (กดดูใหญ่ได้) + ไปหน้าร้าน
function openMyReviewDetail(r, ร้าน) {
	var avg = Math.round((r.taste + r.atmosphere + r.service) / 3 * 10) / 10;
	var box = document.createElement("div");
	box.className = "profrevdetail";
	box.innerHTML =
		'<div class="profrevdetail-shop"><img src="' + safeImgSrc(ร้าน.รูป) + '" alt=""/><div><b>' + escapeHtml(ร้าน.ร้าน) + "</b><span>" +
			escapeHtml(new Date(r.date).toLocaleDateString(getLang() === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short", year: "numeric" })) + "</span></div>" +
			'<span class="profgtile-score is-static"><i class="fas fa-star" aria-hidden="true"></i>' + avg + "</span></div>" +
		'<div class="profrevdetail-sub"><span>' + escapeHtml(t("review.taste")) + " " + r.taste + "</span><span>" + escapeHtml(t("review.atmosphere")) + " " + r.atmosphere + "</span><span>" + escapeHtml(t("review.service")) + " " + r.service + "</span></div>" +
		'<p class="profrevdetail-txt">' + escapeHtml(r.text || t("restaurant.noReviewText")) + "</p>" +
		(r.images.length ? '<div class="rdreviewimgs">' + r.images.map(function(src, i) {
			return '<button type="button" class="rdreviewimg" data-idx="' + i + '"><img src="' + safeImgSrc(src) + '" alt=""/></button>';
		}).join("") + "</div>" : "") +
		'<a class="rdghost" style="width:100%;margin-top:14px;" href="restaurant.html?id=' + ร้าน.id + '"><i class="fas fa-store me-1"></i><span>' + escapeHtml(t("profile.openShop")) + "</span></a>";
	box.querySelectorAll(".rdreviewimg").forEach(function(btn) {
		btn.addEventListener("click", function() { openPhotoViewer(r.images, parseInt(btn.getAttribute("data-idx"), 10)); });
	});
	openProfDetailPop('<i class="fas fa-pen me-2"></i>' + escapeHtml(t("profile.tabReviews")), box);
}

// แท็บ ถูกใจ / รีวิว / บันทึกไว้ + ตัวเลขบนแท็บ (โพสต์นับใน renderMyPosts) — ข้อมูลจริงของผู้ที่ล็อกอินอยู่เท่านั้น
function renderProfileActivity() {
	var session = getSession();
	if (!session || !document.getElementById("profTabs")) return;

	// ถูกใจ = โพสต์ที่กดถูกใจ + ร้านที่กดถูกใจ
	var likedPosts = typeof โพสต์ที่ถูกใจ === "function" ? โพสต์ที่ถูกใจ() : [];
	var likedShops = ร้านจากรายการId(getLikedShops());
	var likeGrid = document.getElementById("profLikesList");
	likeGrid.innerHTML = "";
	likedPosts.forEach(function(item) { likeGrid.appendChild(profPostTile(item)); });
	likedShops.forEach(function(ร้าน) { likeGrid.appendChild(profShopTile(ร้าน)); });
	var likeCount = likedPosts.length + likedShops.length;
	document.getElementById("profLikesEmpty").hidden = likeCount > 0;
	document.getElementById("ptabCountLikes").textContent = likeCount;

	var reviewGrid = document.getElementById("profReviewsList");
	reviewGrid.innerHTML = "";
	var shownReviews = 0;
	getReviewsByUser(session.id).forEach(function(r) {
		var ร้าน = หาร้านจากId(r.shopId);
		if (!ร้าน) return; // ร้านของรีวิวนี้หาไม่เจอแล้ว (ถูกลบ) — ไม่นับ
		reviewGrid.appendChild(profReviewTile(r, ร้าน));
		shownReviews++;
	});
	var reviewEmpty = document.getElementById("profReviewsEmpty");
	reviewEmpty.hidden = shownReviews > 0;
	// ยังไม่มีรีวิวในเครื่อง + กำลังดึงจาก Supabase → แสดงว่ากำลังโหลด แทนการบอกว่าไม่มี
	if (!shownReviews && profReviewsLoading) {
		reviewEmpty.hidden = true;
		reviewGrid.innerHTML = '<p class="profpane-empty profgrid-full"><i class="fas fa-spinner fa-spin"></i></p>';
	}
	document.getElementById("ptabCountReviews").textContent = shownReviews;

	// บันทึกไว้ = โพสต์ที่บันทึก + ร้านที่บันทึก ในตารางเดียว
	var savedPosts = typeof โพสต์ที่บันทึกไว้ === "function" ? โพสต์ที่บันทึกไว้() : [];
	var savedShops = ร้านจากรายการId(getSavedShops());
	var saveGrid = document.getElementById("profSavesList");
	saveGrid.innerHTML = "";
	savedPosts.forEach(function(item) { saveGrid.appendChild(profPostTile(item)); });
	savedShops.forEach(function(ร้าน) { saveGrid.appendChild(profShopTile(ร้าน)); });
	var saveCount = savedPosts.length + savedShops.length;
	document.getElementById("profSavesEmpty").hidden = saveCount > 0;
	document.getElementById("ptabCountSaves").textContent = saveCount;
}

function setupProfileTabs(me) {
	var bar = document.getElementById("profTabs");
	if (!bar) return;
	bar.hidden = false;
	var tabs = Array.prototype.slice.call(bar.querySelectorAll(".proftab")).filter(function(b) { return !b.hidden; });
	tabs.forEach(function(b, i) {
		b.addEventListener("click", function() { showProfileTab(this.getAttribute("data-ptab")); });
		// ลูกศรซ้าย/ขวาสลับแท็บได้ (รูปแบบ tablist มาตรฐาน)
		b.addEventListener("keydown", function(e) {
			var dir = e.key === "ArrowRight" ? 1 : (e.key === "ArrowLeft" ? -1 : 0);
			if (!dir) return;
			e.preventDefault();
			var next = tabs[(i + dir + tabs.length) % tabs.length];
			next.focus();
			showProfileTab(next.getAttribute("data-ptab"));
		});
	});
	var savedTab = null;
	try { savedTab = sessionStorage.getItem(profTabKey()); } catch (e) {}
	showProfileTab(savedTab || "posts");
	renderProfileActivity();

	// รีวิวของฉันจาก Supabase (เผื่อเขียนจากเครื่องอื่น) — รวมเข้ากับในเครื่องแบบไม่ซ้ำ (mergeRemoteReviewsIntoLocal)
	if (typeof sbClient !== "undefined" && sbClient && me && /^[0-9a-f-]{36}$/i.test(me.id)) {
		profReviewsLoading = true;
		renderProfileActivity();
		Promise.resolve(sbClient.from("reviews").select("*").eq("user_id", me.id)).then(function(res) {
			if (res.error || !res.data) return;
			var byShop = {};
			res.data.forEach(function(row) {
				(byShop[row.shop_id] = byShop[row.shop_id] || []).push(sbReviewRowToLocal(row));
			});
			Object.keys(byShop).forEach(function(shopId) { mergeRemoteReviewsIntoLocal(shopId, byShop[shopId]); });
		}).catch(function() {}).then(function() {
			profReviewsLoading = false;
			renderProfileActivity();
			refreshLevelCard();
		});
	}
	// ร้านที่บันทึกไว้จริงจาก Supabase (กดจากเครื่องอื่น) → วาดแท็บใหม่ (ถูกใจ sync พร้อมตัวเลขติดตามด้านบนแล้ว)
	if (typeof syncSavedShopsWithSupabase === "function") syncSavedShopsWithSupabase(renderProfileActivity);
	if (typeof syncSavedPostsWithSupabase === "function") syncSavedPostsWithSupabase(renderProfileActivity);
}
