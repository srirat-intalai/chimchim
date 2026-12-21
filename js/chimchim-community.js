// chimchim-community.js
// UI: ป็อปอัพเข้าสู่ระบบ/สมัครสมาชิก, ปุ่มบัญชีบน apptop, โพสต์ร้านเข้าชุมชน, toast แจ้งเตือน
// ต้องโหลดหลัง js/chimchim-core.js (ใช้ getSession/getUsers/getShops ฯลฯ จากที่นั่น)
// โหลดในทุกหน้า เพราะแถบบนสุด (apptop) กับป็อปอัพเข้าสู่ระบบใช้ร่วมกันทุกหน้า

/* =====================================================================
   หน้าต่างยืนยันของแอป (แทน confirm() ของเบราว์เซอร์ที่หน้าตาไม่เข้ากับแอป และบนมือถือโชว์ชื่อเว็บแปลก ๆ)
   showConfirmDialog({ title, message, confirmText, cancelText, image, icon }) → Promise<boolean>
   ปุ่มที่โฟกัสไว้ก่อนคือ "ยกเลิก" (กด Enter เผลอ ๆ จะไม่ลบ) / Esc หรือแตะพื้นหลัง = ยกเลิก
   ===================================================================== */
function showConfirmDialog(opts) {
	opts = opts || {};
	return new Promise(function(resolve) {
		var overlay = document.createElement("div");
		overlay.className = "ccdialog";
		overlay.setAttribute("role", "alertdialog");
		overlay.setAttribute("aria-modal", "true");
		var visual = opts.image
			? '<div class="ccdialog-thumb"><img src="' + safeImgSrc(opts.image) + '" alt=""/><span><i class="fas fa-trash-can"></i></span></div>'
			: '<div class="ccdialog-icon"><i class="fas fa-' + (opts.icon || "trash-can") + '"></i></div>';
		overlay.innerHTML =
			'<div class="ccdialog-box">' +
				visual +
				'<h3 class="ccdialog-title"></h3>' +
				'<p class="ccdialog-msg"></p>' +
				'<div class="ccdialog-btns">' +
					'<button type="button" class="ccdialog-ok"></button>' +
					'<button type="button" class="ccdialog-cancel"></button>' +
				"</div>" +
			"</div>";
		// ข้อความใส่ด้วย textContent เสมอ (อาจมีชื่อ/แคปชั่นจากผู้ใช้ปนมา)
		overlay.querySelector(".ccdialog-title").textContent = opts.title || "";
		overlay.querySelector(".ccdialog-msg").textContent = opts.message || "";
		overlay.querySelector(".ccdialog-msg").hidden = !opts.message;
		var okBtn = overlay.querySelector(".ccdialog-ok");
		var cancelBtn = overlay.querySelector(".ccdialog-cancel");
		okBtn.textContent = opts.confirmText || t("common.delete");
		cancelBtn.textContent = opts.cancelText || t("community.commentCancel");

		var prevFocus = document.activeElement;
		function close(result) {
			document.removeEventListener("keydown", onKey, true);
			overlay.classList.remove("open");
			setTimeout(function() { overlay.remove(); }, 180);
			if (prevFocus && prevFocus.focus) prevFocus.focus();
			resolve(result);
		}
		function onKey(e) {
			if (e.key === "Escape") {
				// กันไม่ให้ Esc ไปปิดหน้าดูโพสต์ที่เปิดอยู่ข้างหลังด้วย
				e.stopPropagation();
				close(false);
			}
		}
		okBtn.addEventListener("click", function() { close(true); });
		cancelBtn.addEventListener("click", function() { close(false); });
		overlay.addEventListener("click", function(e) {
			if (e.target === overlay) close(false);
		});
		document.addEventListener("keydown", onKey, true);
		document.body.appendChild(overlay);
		requestAnimationFrame(function() { overlay.classList.add("open"); });
		cancelBtn.focus();
	});
}

/* =====================================================================
   TOAST แจ้งเตือนแบบลอยด้านล่าง (แทนมาสคอตลอยมุมจอเดิม)
   ===================================================================== */
function showToast(msg) {
	var toast = document.getElementById("appToast");
	if (!toast) return;
	toast.textContent = msg;
	toast.classList.add("show");
	clearTimeout(toast.__hideTimer);
	toast.__hideTimer = setTimeout(function() {
		toast.classList.remove("show");
	}, 2800);
}

// แชร์ลิงก์จริง: มือถือเปิดเมนูแชร์ของระบบ ถ้าไม่มีก็คัดลอกลงคลิปบอร์ด — คัดลอกไม่ได้ก็บอกตรง ๆ
function shareLink(url, title, copiedMsg) {
	if (navigator.share) {
		navigator.share({ title: title, url: url }).catch(function(e) {
			if (e && e.name === "AbortError") return; // ผู้ใช้ปิดเมนูแชร์เอง
			copyLink();
		});
		return;
	}
	copyLink();
	function copyLink() {
		if (!navigator.clipboard || !navigator.clipboard.writeText) { legacyCopy(); return; }
		navigator.clipboard.writeText(url).then(function() {
			showToast(copiedMsg || t("common.linkCopied"));
		}, legacyCopy);
	}
	// สำรอง: เบราว์เซอร์เก่า/หน้าที่ไม่ใช่ https ไม่มี Clipboard API — คัดลอกผ่านช่องข้อความชั่วคราว
	// ทำไม่ได้จริง ๆ ค่อยบอกให้คัดลอกจากแถบที่อยู่
	function legacyCopy() {
		var ok = false;
		try {
			var ta = document.createElement("textarea");
			ta.value = url;
			ta.setAttribute("readonly", "");
			ta.style.position = "fixed";
			ta.style.top = "-1000px";
			document.body.appendChild(ta);
			ta.select();
			ok = document.execCommand && document.execCommand("copy");
			document.body.removeChild(ta);
		} catch (e) { ok = false; }
		showToast(ok ? (copiedMsg || t("common.linkCopied")) : t("common.shareFailed"));
	}
}

/* =====================================================================
   แถบบนสุด (apptop) — ปุ่มเข้าสู่ระบบ / ไอคอนโปรไฟล์
   ===================================================================== */
function refreshAuthUI() {
	var session = getSession();
	var loginBtn = document.getElementById("loginBtn");
	var avatarLink = document.getElementById("userAvatarLink");
	var avatarIco = document.getElementById("userAvatarIco");
	if (session) {
		if (loginBtn) loginBtn.hidden = true;
		if (avatarLink) {
			avatarLink.hidden = false;
			var me = typeof getMe === "function" ? getMe() : null;
			// รูปบนแถบบนเป็นของโปรไฟล์ที่ใช้งานอยู่ (เหมือน IG) — ร้านจากแคชแสดงผลเท่านั้น สิทธิ์จริงตรวจตอนเปิดโปรไฟล์
			var activeShop = activeShopForDisplay();
			if (activeShop) {
				if (avatarIco) avatarIco.textContent = activeShop.img ? "" : (activeShop.name || "?").charAt(0).toUpperCase();
				avatarLink.style.background = activeShop.img ? "var(--cream2) center/cover no-repeat url('" + cssUrl(activeShop.img) + "')" : "";
				avatarLink.title = activeShop.name || "";
			} else if (avatarIco) {
				avatarLink.title = "";
				if (me && me.avatar) {
					avatarIco.textContent = "";
					avatarLink.style.background = "var(--cream2) center/cover no-repeat url('" + cssUrl(me.avatar) + "')";
				} else {
					avatarIco.textContent = session.name.charAt(0).toUpperCase();
					avatarLink.style.background = "";
				}
			}
		}
	} else {
		if (loginBtn) loginBtn.hidden = false;
		if (avatarLink) avatarLink.hidden = true;
	}
}

function activeShopForDisplay() {
	if (typeof getActivePersona !== "function") return null;
	var persona = getActivePersona();
	if (persona === "self") return null;
	return getMyShopsForDisplay().filter(function(sh) { return String(sh.numId) === persona; })[0] || null;
}

/* =====================================================================
   เมนูสลับโปรไฟล์ (แบบ IG) — บัญชีส่วนตัว + ร้านทุกร้านที่เป็นเจ้าของจริง
   รายการร้านจากแคชขึ้นก่อนให้เห็นทันที แล้วตรวจกับเซิร์ฟเวอร์ใหม่ (loadMyShopsVerified) — ร้านที่ไม่ผ่านถูกเอาออก
   เลือกแล้ว: ตรวจสิทธิ์ (resolveActiveProfile) → จำไว้ → เปิดหน้าโปรไฟล์ของโปรไฟล์นั้น (โหลดใหม่ทั้งหน้า ไม่มีข้อมูลเก่าค้าง)
   opts.beforeSwitch() → Promise<boolean> ให้หน้าที่เรียกถามก่อนทิ้งงานที่ค้าง (เช่น โพสต์ที่กำลังเขียน)
   ===================================================================== */
var profileSwitchSeq = 0;
function openProfileSwitcher(opts) {
	opts = opts || {};
	var me = getSession();
	if (!me) return;
	var old = document.getElementById("profSwitchSheet");
	if (old) old.remove();
	var sheet = document.createElement("div");
	sheet.className = "fsheet psw";
	sheet.id = "profSwitchSheet";
	sheet.innerHTML =
		'<div class="fsheet-box" role="dialog" aria-modal="true">' +
			'<div class="fsheet-handle" aria-hidden="true"></div>' +
			'<div class="fsheet-head"><button type="button" class="fsheet-close psw-back" hidden><i class="fas fa-arrow-left"></i></button><b class="psw-title"></b>' +
				'<button type="button" class="fsheet-close psw-x" aria-label="' + escapeHtml(t("common.close")) + '"><i class="fas fa-xmark"></i></button></div>' +
			// รายการโปรไฟล์เลื่อนได้ในตัว ส่วนปุ่ม "+ เพิ่มโปรไฟล์" อยู่นอกรายการ = อยู่ล่างสุดของหน้าต่างเสมอ ไม่หลุดจอแม้มีหลายโปรไฟล์
			'<div class="fsheet-list psw-list" role="listbox"></div>' +
			'<div class="fsheet-list psw-types" hidden></div>' +
			'<p class="psw-msg" role="status" aria-live="polite" hidden></p>' +
			'<div class="psw-foot"><button type="button" class="fsrow psw-row psw-add">' +
				'<span class="fsrow-avatar psw-addico"><i class="fas fa-plus" aria-hidden="true"></i></span>' +
				'<span class="fsrow-text"><b></b></span></button></div>' +
		"</div>";
	sheet.querySelector(".psw-title").textContent = t("switcher.title");
	sheet.querySelector(".psw-add b").textContent = t("switcher.addProfile");
	sheet.querySelector(".psw-back").setAttribute("aria-label", t("switcher.back"));
	sheet.setAttribute("aria-label", t("switcher.title"));
	document.body.appendChild(sheet);
	var list = sheet.querySelector(".psw-list");
	var msg = sheet.querySelector(".psw-msg");
	var lastFocus = document.activeElement;
	var busy = false;

	function close() {
		profileSwitchSeq++; // ผลตรวจสิทธิ์ที่ยังค้างอยู่ใช้ไม่ได้แล้ว
		sheet.classList.remove("open");
		document.body.style.overflow = "";
		document.removeEventListener("keydown", onKey);
		setTimeout(function() { sheet.remove(); }, 200);
		if (lastFocus && lastFocus.focus) lastFocus.focus();
	}
	function onKey(e) { if (e.key === "Escape") close(); }
	function showMsg(text) {
		msg.hidden = !text;
		msg.textContent = text || "";
	}
	function row(item, active) {
		var el = document.createElement("button");
		el.type = "button";
		el.className = "fsrow psw-row" + (active ? " is-active" : "");
		el.setAttribute("role", "option");
		el.setAttribute("aria-selected", active ? "true" : "false");
		el.setAttribute("data-key", item.key);
		el.innerHTML =
			(item.avatar
				? '<span class="fsrow-avatar" style="background-image:url(\'' + cssUrl(item.avatar) + '\')"></span>'
				: '<span class="fsrow-avatar fsrow-letter">' + escapeHtml((item.name || "?").trim().charAt(0).toUpperCase()) + "</span>") +
			'<span class="fsrow-text"><b></b><small></small></span>' +
			'<i class="fas ' + (active ? "fa-circle-check" : "fa-circle") + ' psw-check" aria-hidden="true"></i>';
		el.querySelector("b").textContent = item.name;
		el.querySelector("small").textContent = item.sub + (active ? " · " + t("switcher.active") : "") + (opts.highlight && String(opts.highlight) === item.key ? " · " + t("switcher.justAdded") : "");
		if (opts.highlight && String(opts.highlight) === item.key) el.classList.add("is-new");
		el.addEventListener("click", function() { choose(item.key); });
		return el;
	}
	function render(shops, checking) {
		var active = getActivePersona();
		var meFull = (typeof getMe === "function" && getMe()) || me;
		list.innerHTML = "";
		list.appendChild(row({ key: "self", name: meFull.name, avatar: meFull.avatar || null, sub: t("switcher.personal") }, active === "self"));
		shops.forEach(function(sh) {
			list.appendChild(row({ key: String(sh.numId), name: sh.name, avatar: sh.img || null, sub: t("switcher.shop") + (sh.cat ? " · " + catLabel(sh.cat) : "") }, active === String(sh.numId)));
		});
		if (checking) {
			var wait = document.createElement("p");
			wait.className = "fsheet-empty psw-checking";
			wait.innerHTML = '<i class="fas fa-spinner fa-spin"></i> ';
			wait.appendChild(document.createTextNode(t("switcher.checking")));
			list.appendChild(wait);
		}
	}
	function choose(key) {
		// ล็อกทันทีที่แตะ (ก่อนรออะไรทั้งนั้น) — แตะรัว ๆ หลายแถว = ใช้แถวแรกที่แตะเท่านั้น ไม่มีผลลัพธ์สลับไปมา
		if (busy) return;
		busy = true;
		var current = getActivePersona();
		if (key === current && /profile\.html$/.test(location.pathname) && !opts.forceNavigate) { close(); return; }
		var go = key === current ? Promise.resolve(true) : (typeof opts.beforeSwitch === "function" ? opts.beforeSwitch() : Promise.resolve(true));
		go.then(function(yes) {
			if (!yes) { busy = false; return; }
			sheet.classList.add("is-busy");
			showMsg("");
			var seq = ++profileSwitchSeq;
			resolveActiveProfile(key).then(function(res) {
				if (seq !== profileSwitchSeq) return; // กดเลือกอันใหม่/ปิดเมนูไปแล้ว — ผลนี้เก่า ทิ้ง
				busy = false;
				sheet.classList.remove("is-busy");
				if (res.error) { showMsg(t("switcher.loadFailed")); return; }
				var got = res.profile.type === "self" ? "self" : String(res.profile.shop.numId);
				if (got !== key) { showMsg(t("switcher.forbidden")); render(verifiedShops || [], false); return; }
				close();
				window.location.href = "profile.html?as=" + (got === "self" ? "self" : "shop:" + got);
			});
		});
	}

	var verifiedShops = null;
	render(getMyShopsForDisplay(), true);
	document.addEventListener("keydown", onKey);
	sheet.querySelector(".psw-x").addEventListener("click", close);

	/* --- + เพิ่มโปรไฟล์ → เลือกประเภท (หน้าต่างเดิม เปลี่ยนเนื้อหา มีปุ่มย้อนกลับ) --- */
	var types = sheet.querySelector(".psw-types");
	var backBtn = sheet.querySelector(".psw-back");
	function typeRow(icon, title, desc, onPick) {
		var el = document.createElement("button");
		el.type = "button";
		el.className = "fsrow psw-row psw-type";
		el.innerHTML = '<span class="fsrow-avatar psw-addico"><i class="fas fa-' + icon + '" aria-hidden="true"></i></span>' +
			'<span class="fsrow-text"><b></b><small></small></span><i class="fas fa-chevron-right psw-check" aria-hidden="true"></i>';
		el.querySelector("b").textContent = title;
		el.querySelector("small").textContent = desc;
		el.addEventListener("click", onPick);
		return el;
	}
	function showTypes(on) {
		list.hidden = on;
		types.hidden = !on;
		backBtn.hidden = !on;
		sheet.querySelector(".psw-foot").hidden = on;
		showMsg("");
		sheet.querySelector(".psw-title").textContent = t(on ? "switcher.addProfile" : "switcher.title");
		var focusEl = on ? types.querySelector(".psw-row") : sheet.querySelector(".psw-add");
		if (focusEl) focusEl.focus();
	}
	types.appendChild(typeRow("user", t("switcher.typePersonal"), t("switcher.typePersonalDesc"), function() {
		// บัญชีส่วนตัวเพิ่ม = อีกอีเมลหนึ่ง (Supabase Auth) — ระบบล็อกอินได้ครั้งละ 1 บัญชี จึงต้องออกจากบัญชีนี้ก่อน
		showConfirmDialog({ title: t("switcher.addPersonalTitle"), message: t("switcher.addPersonalMsg"), confirmText: t("switcher.addPersonalBtn") }).then(function(yes) {
			if (!yes) return;
			setActivePersona("self");
			clearSession();
			var done = typeof sbSignOut === "function" ? Promise.resolve(sbSignOut()).catch(function() {}) : Promise.resolve();
			done.then(function() { window.location.href = "profile.html?auth=register"; });
		});
	}));
	types.appendChild(typeRow("store", t("switcher.typeShop"), t("switcher.typeShopDesc"), function() {
		// สร้างร้านใหม่ในฟอร์มร้านเดิมของ Settings (โหมดสร้างใหม่ — ไม่แก้ร้านที่มีอยู่)
		window.location.href = "settings.html?newShop=1";
	}));
	sheet.querySelector(".psw-add").addEventListener("click", function() { showTypes(true); });
	backBtn.addEventListener("click", function() { showTypes(false); });
	sheet.addEventListener("click", function(e) { if (e.target === sheet) close(); });
	document.body.style.overflow = "hidden";
	requestAnimationFrame(function() { sheet.classList.add("open"); });
	var seq0 = profileSwitchSeq;
	loadMyShopsVerified().then(function(res) {
		if (seq0 !== profileSwitchSeq || !document.body.contains(sheet)) return;
		if (res.error) {
			// ตรวจสิทธิ์ไม่ได้ — ไม่โชว์ร้านจากแคช (ไม่รู้ว่ายังมีสิทธิ์ไหม) เหลือบัญชีส่วนตัวให้เลือกได้
			render([], false);
			showMsg(t("switcher.loadFailed"));
			return;
		}
		verifiedShops = res.shops;
		render(res.shops, false);
	});
	var first = list.querySelector(".psw-row");
	if (first) first.focus();
}

/* --- เปิด/ปิด popup เข้าสู่ระบบ (เฉพาะหน้าที่มี #authPop อยู่จริง) --- */
var authPop = document.getElementById("authPop");
var authPopBox = authPop ? authPop.querySelector(".apbox") : null;
var authPopReturnFocus = null;
// screen reader รู้ว่าเป็นหน้าต่าง dialog และชื่อเปลี่ยนตามแท็บ (เข้าสู่ระบบ / สมัครสมาชิก)
if (authPopBox) {
	authPopBox.setAttribute("role", "dialog");
	authPopBox.setAttribute("aria-modal", "true");
}
function openAuthPop(tab) {
	if (!authPop) return;
	authPopReturnFocus = document.activeElement;
	var pending = !getSession() && pendingVerifyEmail();
	if (pending && tab !== "verify") {
		authPop.classList.add("open");
		document.body.style.overflow = "hidden";
		openVerifyStep(pending, false);
		return;
	}
	switchAuthTab(tab || "login");
	document.getElementById("loginErr").classList.remove("show");
	document.getElementById("registerErr").classList.remove("show");
	authPop.classList.add("open");
	document.body.style.overflow = "hidden";
	var field = document.getElementById(tab === "register" ? "registerName" : "loginEmail");
	if (field) setTimeout(function() { field.focus({ preventScroll: true }); }, 60);
}
function closeAuthPop() {
	if (!authPop) return;
	authPop.classList.remove("open");
	document.body.style.overflow = "";
	if (authPopReturnFocus && authPopReturnFocus.focus && document.body.contains(authPopReturnFocus)) authPopReturnFocus.focus();
	authPopReturnFocus = null;
}
function switchAuthTab(tab) {
	var isLogin = tab === "login";
	var isVerify = tab === "verify";
	var verifyForm = document.getElementById("verifyForm");
	if (authPopBox) authPopBox.setAttribute("aria-label", t(isVerify ? "auth.verifyTitle" : isLogin ? "auth.login" : "auth.register"));
	document.getElementById("apTabLogin").classList.toggle("active", isLogin);
	document.getElementById("apTabRegister").classList.toggle("active", !isLogin && !isVerify);
	var tabs = document.querySelector("#authPop .aptabs");
	if (tabs) tabs.style.display = isVerify ? "none" : "";
	document.getElementById("loginForm").style.display = isLogin ? "block" : "none";
	document.getElementById("registerForm").style.display = !isLogin && !isVerify ? "block" : "none";
	if (verifyForm) verifyForm.style.display = isVerify ? "block" : "none";
}

/* --- ยืนยันอีเมลด้วยรหัส (แทนการให้ออกจากแอปไปกดลิงก์ในอีเมล แล้วหลายคนไม่กลับมา)
   สมัครเสร็จ/ล็อกอินด้วยอีเมลที่ยังไม่ยืนยัน → หน้าต่างเดิมเปลี่ยนเป็นช่องกรอกรหัสทันที กรอกแล้วเข้าแอปเลย
   จำอีเมลที่รอยืนยันไว้ (sessionStorage) — ออกไปเปิดอีเมลแล้วกลับมาเปิดหน้าต่างเข้าสู่ระบบ = เจอช่องกรอกรหัสต่อเลย --- */
var PENDING_VERIFY_KEY = "chimchim_pending_verify_email";
var verifyResendTimer = null;
function pendingVerifyEmail() {
	try { return sessionStorage.getItem(PENDING_VERIFY_KEY) || ""; } catch (e) { return ""; }
}
function setPendingVerifyEmail(email) {
	try { if (email) sessionStorage.setItem(PENDING_VERIFY_KEY, email); else sessionStorage.removeItem(PENDING_VERIFY_KEY); } catch (e) {}
}
function startResendCooldown(seconds) {
	var btn = document.getElementById("verifyResend");
	if (!btn) return;
	clearInterval(verifyResendTimer);
	var left = seconds;
	function paint() {
		btn.disabled = left > 0;
		btn.textContent = left > 0 ? t("auth.resendIn").replace("{s}", left) : t("auth.resendCode");
	}
	paint();
	verifyResendTimer = setInterval(function() {
		left--;
		paint();
		if (left <= 0) clearInterval(verifyResendTimer);
	}, 1000);
}
function openVerifyStep(email, justSent) {
	setPendingVerifyEmail(email);
	if (!authPop.classList.contains("open")) openAuthPop("verify");
	switchAuthTab("verify");
	document.getElementById("verifyEmailShow").textContent = email;
	document.getElementById("verifyErr").classList.remove("show");
	var input = document.getElementById("verifyCode");
	input.value = "";
	startResendCooldown(justSent ? 60 : 0);
	setTimeout(function() { input.focus({ preventScroll: true }); }, 60);
}
function setAuthFormBusy(form, busy, loadingKey) {
	var button = form.querySelector('button[type="submit"]');
	var label = button && button.querySelector("[data-i18n]");
	form.dataset.busy = busy ? "true" : "false";
	if (!button || !label) return;
	button.disabled = busy;
	if (busy) {
		button.setAttribute("aria-busy", "true");
		label.textContent = t(loadingKey);
	} else {
		button.removeAttribute("aria-busy");
		label.textContent = t(label.getAttribute("data-i18n"));
	}
}
var loginBtnEl = document.getElementById("loginBtn");
if (loginBtnEl) {
	loginBtnEl.addEventListener("click", function() {
		openAuthPop("login");
	});
}

if (authPop) {
	document.getElementById("apClose").addEventListener("click", closeAuthPop);
	authPop.addEventListener("click", function(e) {
		if (e.target === authPop) closeAuthPop();
	});
	document.getElementById("apTabLogin").addEventListener("click", function() {
		switchAuthTab("login");
	});
	document.getElementById("apTabRegister").addEventListener("click", function() {
		switchAuthTab("register");
	});
	document.querySelectorAll("[data-switch]").forEach(function(a) {
		a.addEventListener("click", function(e) {
			e.preventDefault();
			switchAuthTab(this.getAttribute("data-switch"));
		});
	});

	/* --- สมัครสมาชิก — ผ่าน Supabase Auth จริง (ดู js/chimchim-supabase-client.js) ---
	   รหัสผ่านตรวจสอบ/เก็บฝั่งเซิร์ฟเวอร์ทั้งหมด ไม่แตะ localStorage เรื่องรหัสผ่านอีกต่อไป --- */
	document.getElementById("registerForm").addEventListener("submit", function(e) {
		e.preventDefault();
		var form = this;
		if (form.dataset.busy === "true") return;
		var errBox = document.getElementById("registerErr");
		errBox.classList.remove("show");

		var name = document.getElementById("registerName").value.trim();
		var email = document.getElementById("registerEmail").value.trim().toLowerCase();
		var password = document.getElementById("registerPassword").value;

		if (!name || !email) {
			errBox.textContent = t("auth.fillAllFields");
			errBox.classList.add("show");
			return;
		}
		// รหัสผ่าน: อย่างน้อย 6 ตัว + ไม่ใช่รหัสยอดฮิต/เดาง่าย (ตรงกับรายการเงื่อนไขใต้ช่อง) — ผิดเมื่อกดสมัครถึงเตือนแดง
		var pwProblem = chimchimPasswordProblem(password, name, email);
		if (pwProblem) {
			errBox.textContent = t(pwProblem);
			errBox.classList.add("show");
			if (typeof window.chimchimPwRevealErrors === "function") window.chimchimPwRevealErrors();
			document.getElementById("registerPassword").focus();
			return;
		}

		setAuthFormBusy(form, true, "auth.registering");
		Promise.resolve().then(function() {
			return sbSignUp(name, email, password);
		}).then(function(res) {
			if (!res.ok) {
				setAuthFormBusy(form, false);
				if (res.errorCode === "user_already_exists" || res.errorCode === 422) {
					errBox.textContent = t("auth.emailAlreadyRegistered");
				} else if (res.errorCode === "over_email_send_rate_limit" || res.errorCode === 429) {
					// เจอเคสนี้ตอนสมัครซ้ำด้วยอีเมลที่เคยสมัครไว้แล้วแต่ยังไม่ยืนยัน — Supabase พยายามส่งอีเมลยืนยันซ้ำแล้วโดนลิมิต
					errBox.textContent = t("auth.emailRateLimited");
				} else {
					errBox.textContent = res.error || t("auth.genericError");
				}
				errBox.classList.add("show");
				return;
			}
			if (res.needsEmailConfirm) {
				errBox.classList.remove("show");
				setAuthFormBusy(form, false);
				form.reset();
				openVerifyStep(email, true);
				return;
			}
			setAuthFormBusy(form, false);
			closeAuthPop();
			refreshAuthUI();
			form.reset();
			// ทุกบัญชีเป็นแบบเดียวกันหมด -> พาไปทำแบบสอบถาม Food DNA ต่อเสมอ
			window.location.href = "profile-setup.html";
		}, function() {
			setAuthFormBusy(form, false);
			errBox.textContent = t("auth.genericError");
			errBox.classList.add("show");
		});
	});

	/* --- เข้าสู่ระบบ — ผ่าน Supabase Auth จริงเช่นกัน --- */
	document.getElementById("loginForm").addEventListener("submit", function(e) {
		e.preventDefault();
		var form = this;
		if (form.dataset.busy === "true") return;
		var errBox = document.getElementById("loginErr");
		errBox.classList.remove("show");

		var email = document.getElementById("loginEmail").value.trim().toLowerCase();
		var password = document.getElementById("loginPassword").value;

		setAuthFormBusy(form, true, "auth.loggingIn");
		Promise.resolve().then(function() {
			return sbSignIn(email, password);
		}).then(function(res) {
			if (!res.ok) {
				if (res.errorCode === "email_not_confirmed" && typeof sbResendSignupCode === "function") {
					return Promise.resolve().then(function() {
						return sbResendSignupCode(email);
					}).then(function(r) {
						setAuthFormBusy(form, false);
						openVerifyStep(email, !!(r && r.ok));
						if (r && !r.ok && (r.errorCode === "over_email_send_rate_limit" || r.errorCode === 429)) {
							var ve = document.getElementById("verifyErr");
							ve.textContent = t("auth.emailRateLimited");
							ve.classList.add("show");
						}
					}, function() {
						setAuthFormBusy(form, false);
						openVerifyStep(email, false);
						var ve = document.getElementById("verifyErr");
						ve.textContent = t("auth.genericError");
						ve.classList.add("show");
					});
				}
				if (res.errorCode === "email_not_confirmed") {
					setAuthFormBusy(form, false);
					errBox.textContent = t("auth.emailNotConfirmed");
					errBox.classList.add("show");
					return;
				}
				setAuthFormBusy(form, false);
				errBox.textContent = t("auth.invalidCredentials");
				errBox.classList.add("show");
				return;
			}
			var me = getMe();
			setAuthFormBusy(form, false);
			closeAuthPop();
			refreshAuthUI();
			form.reset();
			showToast(t("auth.welcomeBack").replace("{name}", me ? me.name : email));
			// รีเฟรชหน้าปัจจุบันเพื่อให้ Food DNA ส่วนตัว + สถานะล็อกอินอัปเดตทุกจุด
			setTimeout(function() {
				window.location.reload();
			}, 600);
		}, function() {
			setAuthFormBusy(form, false);
			errBox.textContent = t("auth.genericError");
			errBox.classList.add("show");
		});
	});

	var verifyFormEl = document.getElementById("verifyForm");
	if (verifyFormEl) {
		var codeInput = document.getElementById("verifyCode");
		// รับเฉพาะตัวเลข (วางรหัสที่มีช่องว่าง/ขีดมาก็ได้)
		codeInput.addEventListener("input", function() {
			var digits = this.value.replace(/\D/g, "").slice(0, 10);
			if (digits !== this.value) this.value = digits;
		});
		verifyFormEl.addEventListener("submit", function(e) {
			e.preventDefault();
			var form = this;
			var errBox = document.getElementById("verifyErr");
			var email = pendingVerifyEmail();
			var code = codeInput.value.replace(/\D/g, "");
			errBox.classList.remove("show");
			if (code.length < 6) {
				errBox.textContent = t("auth.codeTooShort");
				errBox.classList.add("show");
				codeInput.focus();
				return;
			}
			if (!email || form.dataset.busy === "true") return;
			setAuthFormBusy(form, true, "auth.verifying");
			Promise.resolve().then(function() {
				return sbVerifySignupCode(email, code);
			}).then(function(res) {
				if (!res.ok) {
					setAuthFormBusy(form, false);
					errBox.textContent = t(res.errorCode === "over_request_rate_limit" || res.errorCode === 429 ? "auth.codeRateLimited" : "auth.codeInvalid");
					errBox.classList.add("show");
					codeInput.select();
					return;
				}
				setAuthFormBusy(form, false);
				setPendingVerifyEmail("");
				clearInterval(verifyResendTimer);
				closeAuthPop();
				refreshAuthUI();
				// บัญชีเพิ่งยืนยันเสร็จ = บัญชีใหม่ → พาไปทำแบบสอบถาม Food DNA ต่อ (เหมือนสมัครแบบไม่ต้องยืนยัน)
				window.location.href = "profile-setup.html";
			}, function() {
				setAuthFormBusy(form, false);
				errBox.textContent = t("auth.genericError");
				errBox.classList.add("show");
			});
		});
		document.getElementById("verifyResend").addEventListener("click", function() {
			var email = pendingVerifyEmail();
			var errBox = document.getElementById("verifyErr");
			if (!email || this.disabled) return;
			this.disabled = true;
			sbResendSignupCode(email).then(function(res) {
				if (res.ok) {
					errBox.classList.remove("show");
					showToast(t("auth.codeResent").replace("{email}", email));
					startResendCooldown(60);
				} else {
					errBox.textContent = t(res.errorCode === "over_email_send_rate_limit" || res.errorCode === 429 ? "auth.emailRateLimited" : "auth.genericError");
					errBox.classList.add("show");
					startResendCooldown(res.errorCode === "over_email_send_rate_limit" || res.errorCode === 429 ? 60 : 0);
				}
			});
		});
		document.getElementById("verifyChangeEmail").addEventListener("click", function(e) {
			e.preventDefault();
			setPendingVerifyEmail("");
			clearInterval(verifyResendTimer);
			switchAuthTab("register");
			var em = document.getElementById("registerEmail");
			if (em) em.focus();
		});
	}
}

document.addEventListener("keydown", function(e) {
	if (e.key === "Escape") {
		closeAuthPop();
	}
});

/* =====================================================================
   Post Viewer Modal — กดดูโพสต์แบบเต็มจอเหมือนอินสตาแกรม
   ใช้ร่วมกันได้ทุกหน้า (โปรไฟล์ตัวเอง + โปรไฟล์คนอื่น) โดยสร้าง DOM ของโมดัลขึ้นเองที่นี่
   เรียกใช้ผ่าน window.openPostView({ img, caption, posterName, posterColor })
   ===================================================================== */
(function setupPostViewerModal() {
	var modal = document.createElement("div");
	modal.id = "postViewModal";
	modal.innerHTML =
		'<div class="pvbox">' +
			'<button class="pvclose" id="pvClose"><i class="fas fa-times"></i></button>' +
			'<div class="pvimgs">' +
				'<div class="pvimgstrip" id="pvImgStrip"></div>' +
				'<div class="pvdots" id="pvDots" hidden></div>' +
			"</div>" +
			'<div class="pvinfo">' +
				'<div class="pvhead">' +
					'<div class="pvavatar" id="pvAvatar"></div>' +
					'<div class="pvname" id="pvName"></div>' +
				"</div>" +
				'<div class="pvcap" id="pvCap"></div>' +
				'<div class="pvactions">' +
					'<button class="pvlikebtn" id="pvLikeBtn" type="button"><i class="far fa-heart"></i><span id="pvLikeCount"></span></button>' +
					'<button class="pvsavebtn" id="pvSaveBtn" type="button" aria-label="' + t("community.savePost") + '" title="' + t("community.savePost") + '"><i class="far fa-bookmark"></i></button>' +
					'<button class="pvreportbtn" id="pvReportBtn" type="button" hidden><i class="fas fa-flag"></i><span>' + t("report.button") + '</span></button>' +
				"</div>" +
				'<div class="pvcomments" id="pvComments"></div>' +
				'<form class="pvcommentform" id="pvCommentForm">' +
					'<input type="text" id="pvCommentInput" placeholder="' + t("community.commentPlaceholder") + '" autocomplete="off"/>' +
					'<button type="submit"><i class="fas fa-paper-plane"></i></button>' +
				"</form>" +
			"</div>" +
		"</div>";
	document.body.appendChild(modal);

	var currentPostId = null;

	function refreshPvLike() {
		if (!currentPostId) return;
		var liked = isPostLiked(currentPostId);
		var btn = document.getElementById("pvLikeBtn");
		var ico = btn.querySelector("i");
		ico.classList.toggle("far", !liked);
		ico.classList.toggle("fas", liked);
		btn.classList.toggle("liked", liked);
		document.getElementById("pvLikeCount").textContent = formatLikeCount(getPostLikeCount(currentPostId));
	}
	function queuePvCounts() {
		if (!currentPostId) return;
		if (typeof queuePostLikeCountFetch === "function") queuePostLikeCountFetch(currentPostId, document.getElementById("pvLikeCount"));
	}
	document.getElementById("pvLikeBtn").addEventListener("click", function() {
		if (!currentPostId) return;
		togglePostLike(currentPostId);
		refreshPvLike();
	});
	// บุ๊กมาร์ก — บันทึกโพสต์ไว้ดูทีหลังในแท็บ "บันทึกไว้" ของหน้าโปรไฟล์
	function refreshPvSave() {
		var btn = document.getElementById("pvSaveBtn");
		btn.hidden = !currentPostId;
		if (!currentPostId) return;
		var saved = isPostSaved(currentPostId);
		btn.querySelector("i").className = (saved ? "fas" : "far") + " fa-bookmark";
		btn.classList.toggle("saved", saved);
		btn.setAttribute("aria-pressed", saved ? "true" : "false");
		var lbl = t(saved ? "community.unsavePost" : "community.savePost");
		btn.setAttribute("aria-label", lbl);
		btn.title = lbl;
	}
	document.getElementById("pvSaveBtn").addEventListener("click", function() {
		if (!currentPostId) return;
		var now = toggleSavePost(currentPostId);
		if (now === null) return;
		refreshPvSave();
		if (typeof showToast === "function") showToast(t(now ? "community.postSavedToast" : "community.postUnsavedToast"));
		if (typeof renderProfileActivity === "function") renderProfileActivity();
	});

	// รายงานได้เฉพาะโพสต์จริงที่ผู้ใช้สร้างเอง (id ขึ้นต้นด้วย "post") ไม่ใช่โพสต์ตัวอย่างของร้าน BU/นักรีวิวเด่น
	document.getElementById("pvReportBtn").addEventListener("click", function() {
		if (!currentPostId) return;
		var postId = currentPostId;
		openReportPopup("post", postId, function() {
			if (postId === currentPostId) closePostView();
			if (typeof renderCommunityFeed === "function" && feedState.container) {
				renderCommunityFeed(feedState.container, typeof currentTrendCat !== "undefined" ? currentTrendCat : "all");
			}
		});
	});

	function renderPvComments() {
		var list = document.getElementById("pvComments");
		if (!currentPostId) {
			list.innerHTML = "";
			return;
		}
		var comments = getComments(currentPostId);
		if (comments.length === 0) {
			list.innerHTML = '<p class="pvcommentsempty">' + t("community.noCommentsYet") + '</p>';
			return;
		}
		var me = getSession();
		list.innerHTML = "";
		comments.forEach(function(c) {
			list.appendChild(buildCommentRow(c, !!(me && c.userId && c.userId === me.id)));
		});
		list.scrollTop = list.scrollHeight;
	}

	/* --- แถวคอมเมนต์ — ของตัวเองมีปุ่ม ⋯ (หรือกดค้างที่คอมเมนต์) เปิดเมนู แก้ไข / ลบ --- */
	function buildCommentRow(c, mine) {
		var row = document.createElement("div");
		row.className = "pvcommentrow" + (mine ? " mine" : "");
		row.innerHTML =
			'<div class="pvcommentmain">' +
				'<div class="pvcommenttxt"><b>' + escapeHtml(c.author) + "</b> " + escapeHtml(c.text) + "</div>" +
				'<button type="button" class="pvcommentmore" aria-label="' + t("community.commentOptions") + '"><i class="fas fa-ellipsis"></i></button>' +
			"</div>";
		if (!mine) {
			// ความคิดเห็นของคนอื่น: ⋯ มีแค่ "รายงานความคิดเห็น"
			row.querySelector(".pvcommentmore").addEventListener("click", function(e) {
				e.stopPropagation();
				var open = row.querySelector(".pvcommentmenu");
				document.querySelectorAll("#pvComments .pvcommentmenu").forEach(function(m) { m.remove(); });
				if (open) return;
				var menu = document.createElement("div");
				menu.className = "pvcommentmenu";
				menu.innerHTML =
					'<button type="button" data-act="report" class="danger"><i class="fas fa-flag"></i>' + t("report.reportComment") + "</button>" +
					'<button type="button" data-act="cancel">' + t("community.commentCancel") + "</button>";
				menu.addEventListener("click", function(ev) {
					var btn = ev.target.closest("button");
					if (!btn) return;
					menu.remove();
					if (btn.getAttribute("data-act") === "report") {
						var postIdAtReport = currentPostId;
						openReportPopup("comment", c.id, function(saved) {
							if (!c.remoteId) return; // คอมเมนต์ที่ยังไม่ขึ้นเซิร์ฟเวอร์ ตรวจด้วย AI ไม่ได้ เก็บรายงานไว้เฉย ๆ
							Promise.resolve(saved).then(function(ok) {
								if (!ok) return null;
								return sbRequestCommentModeration(c.remoteId);
							}).then(function(result) {
								if (!result || !result.checked) {
									showToast(t("report.thanks"));
									return;
								}
								if (result.hidden) {
									// AI ยืนยันว่าผิดจริง → เอาออกจากหน้าจอทันที (เซิร์ฟเวอร์ซ่อนให้ทุกเครื่องแล้ว)
									saveCommentsOfPost(postIdAtReport, getComments(postIdAtReport).filter(function(x) { return x.id !== c.id; }));
									if (postIdAtReport === currentPostId) renderPvComments();
									showToast(t("report.aiHidden"));
								} else {
									showToast(t("report.aiNotViolating"));
								}
							});
						}, { remoteId: c.remoteId });
					}
				});
				row.appendChild(menu);
			});
			return row;
		}

		function openMenu() {
			// ปิดเมนูของแถวอื่นที่เปิดค้างอยู่ก่อน ให้เปิดได้ทีละอัน
			document.querySelectorAll("#pvComments .pvcommentmenu").forEach(function(m) { m.remove(); });
			var menu = document.createElement("div");
			menu.className = "pvcommentmenu";
			// คอมเมนต์ที่เพิ่งส่งยังไม่ได้ id จริงจาก Supabase แก้ไม่ได้ (ไม่มีแถวให้อัปเดต) แต่ลบได้
			menu.innerHTML =
				(c.remoteId ? '<button type="button" data-act="edit"><i class="fas fa-pen"></i>' + t("community.commentEdit") + "</button>" : "") +
				'<button type="button" data-act="delete" class="danger"><i class="fas fa-trash-can"></i>' + t("community.commentDelete") + "</button>" +
				'<button type="button" data-act="cancel">' + t("community.commentCancel") + "</button>";
			menu.addEventListener("click", function(e) {
				var btn = e.target.closest("button");
				if (!btn) return;
				var act = btn.getAttribute("data-act");
				menu.remove();
				if (act === "edit") startEdit();
				if (act === "delete") doDelete();
			});
			row.appendChild(menu);
		}

		function doDelete() {
			showConfirmDialog({
				title: t("community.commentDeleteTitle"),
				message: t("community.commentConfirmDelete"),
				confirmText: t("community.commentDeleteBtn")
			}).then(function(yes) {
				if (yes) reallyDelete();
			});
		}
		function reallyDelete() {
			var postId = currentPostId;
			deleteComment(postId, c.id).then(function(ok) {
				if (ok) {
					showToast(t("community.commentDeleted"));
					return;
				}
				showToast(t("community.commentDeleteFailed"));
				// Supabase ไม่ยอมลบ — ดึงชุดจริงกลับมาแสดงใหม่ คอมเมนต์จะกลับมาให้เห็นตามความจริง
				if (typeof syncCommentsWithSupabase === "function") {
					syncCommentsWithSupabase(postId, function() { if (postId === currentPostId) renderPvComments(); });
				}
			});
			renderPvComments();
		}

		function startEdit() {
			var main = row.querySelector(".pvcommentmain");
			main.hidden = true;
			var form = document.createElement("form");
			form.className = "pvcommentedit";
			form.innerHTML =
				'<input type="text" maxlength="500" autocomplete="off"/>' +
				'<div class="pvcommenteditbtns">' +
					'<button type="button" data-act="cancel">' + t("community.commentCancel") + "</button>" +
					'<button type="submit" class="primary">' + t("community.commentSave") + "</button>" +
				"</div>";
			var input = form.querySelector("input");
			input.value = c.text;
			form.querySelector('[data-act="cancel"]').addEventListener("click", function() {
				form.remove();
				main.hidden = false;
			});
			input.addEventListener("keydown", function(e) {
				if (e.key === "Escape") { e.stopPropagation(); form.remove(); main.hidden = false; }
			});
			form.addEventListener("submit", function(e) {
				e.preventDefault();
				var text = input.value.trim();
				if (!text || text === c.text) { form.remove(); main.hidden = false; return; }
				var postId = currentPostId;
				form.querySelector('[type="submit"]').disabled = true;
				updateComment(postId, c.id, text).then(function(ok) {
					showToast(t(ok ? "community.commentUpdated" : "community.commentEditFailed"));
					if (postId === currentPostId) renderPvComments();
				});
				// แสดงข้อความใหม่ไปก่อนเลย ถ้าบันทึกไม่สำเร็จ updateComment จะคืนข้อความเดิมแล้ววาดใหม่ให้เอง
				renderPvComments();
			});
			row.appendChild(form);
			input.focus();
		}

		row.querySelector(".pvcommentmore").addEventListener("click", function(e) {
			e.stopPropagation();
			if (row.querySelector(".pvcommentmenu")) {
				row.querySelector(".pvcommentmenu").remove();
			} else {
				openMenu();
			}
		});
		// กดค้าง ~0.5 วิ บนมือถือ (หรือคลิกขวาบนคอม) ก็เปิดเมนูเดียวกัน
		var pressTimer = null;
		var mainEl = row.querySelector(".pvcommentmain");
		mainEl.addEventListener("touchstart", function() {
			pressTimer = setTimeout(function() {
				pressTimer = null;
				if (navigator.vibrate) navigator.vibrate(15);
				openMenu();
			}, 500);
		}, { passive: true });
		["touchend", "touchmove", "touchcancel"].forEach(function(ev) {
			mainEl.addEventListener(ev, function() {
				if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; }
			}, { passive: true });
		});
		mainEl.addEventListener("contextmenu", function(e) {
			e.preventDefault();
			openMenu();
		});
		return row;
	}

	function closePostView() {
		document.querySelectorAll(".feeditem").forEach(function(fi) {
			if (typeof fi.__refreshComments === "function") fi.__refreshComments();
		});
		modal.classList.remove("open");
		document.body.style.overflow = "";
	}
	modal.addEventListener("click", function(e) {
		if (e.target === modal) closePostView();
	});
	document.getElementById("pvClose").addEventListener("click", closePostView);
	document.addEventListener("keydown", function(e) {
		if (e.key === "Escape") closePostView();
	});
	document.getElementById("pvCommentForm").addEventListener("submit", function(e) {
		e.preventDefault();
		if (!currentPostId) return;
		// ต้องล็อกอินก่อนคอมเมนต์ (เดิมปล่อยคอมเมนต์แบบไม่ล็อกอินได้ แต่ sbAddComment ต้องมี user ถึงจะ sync ขึ้น Supabase
		// ได้จริง — คอมเมนต์ที่ยังไม่ sync เลยหายไปทันทีที่เปิดโพสต์นี้ใหม่แล้วดึงชุดจริงจาก Supabase มาทับของเดิม)
		if (typeof ต้องล็อกอินก่อนไหม === "function" && ต้องล็อกอินก่อนไหม()) return;
		var input = document.getElementById("pvCommentInput");
		var text = input.value.trim();
		if (!text) return;
		var me = getSession();
		var postId = currentPostId;
		addComment(postId, me.name, text).then(function() {
			// ได้ id จริงจาก Supabase แล้ว วาดใหม่ให้เมนู "แก้ไข" ของคอมเมนต์นี้โผล่ได้
			if (postId === currentPostId) renderPvComments();
		});
		input.value = "";
		renderPvComments();
	});

	window.openPostView = function(post) {
		var images = (post.images && post.images.length ? post.images : [post.img]).filter(Boolean);
		var strip = document.getElementById("pvImgStrip");
		var dots = document.getElementById("pvDots");
		strip.hidden = images.length === 0; // โพสต์ข้อความล้วน — ไม่มีแถบรูป
		strip.innerHTML = images.map(function(src) {
			return '<img loading="lazy" decoding="async" src="' + safeImgSrc(src) + '" alt=""/>';
		}).join("");
		if (images.length > 1) {
			dots.hidden = false;
			dots.innerHTML = images.map(function(_, i) {
				return '<span class="' + (i === 0 ? "active" : "") + '"></span>';
			}).join("");
			var dotEls = dots.querySelectorAll("span");
			strip.onscroll = function() {
				var idx = Math.round(strip.scrollLeft / strip.clientWidth);
				dotEls.forEach(function(d, i) { d.classList.toggle("active", i === idx); });
			};
		} else {
			dots.hidden = true;
			strip.onscroll = null;
		}
		strip.scrollLeft = 0;
		document.getElementById("pvCap").textContent = post.caption || "";
		var avatarEl = document.getElementById("pvAvatar");
		if (post.posterAvatarUrl) {
			avatarEl.style.background = "var(--cream2) center/cover no-repeat url('" + cssUrl(post.posterAvatarUrl) + "')";
			avatarEl.textContent = "";
		} else {
			avatarEl.style.background = post.posterColor || "var(--avatar-grad, linear-gradient(135deg, #4a4852, #1f1e24))";
			avatarEl.textContent = (post.posterName || "?").trim().charAt(0).toUpperCase();
		}
		document.getElementById("pvName").textContent = post.posterName || "";
		currentPostId = post.id || null;
		// รายงานได้เฉพาะโพสต์จริงของผู้ใช้ (id เป็น "post"+timestamp ก่อน sync หรือตัวเลขจริงหลัง sync แล้ว)
		// ไม่ใช่โพสต์ตัวอย่างของร้าน BU ตั้งต้นระบบ (id ขึ้นต้นด้วย "bu-")
		// และไม่ให้รายงานโพสต์ของตัวเอง (posterId = เจ้าของโพสต์ ส่งมาจากจุดที่เปิดโพสต์)
		var pvMe = getSession();
		var isOwnPost = !!(pvMe && post.posterId && post.posterId === pvMe.id);
		document.getElementById("pvReportBtn").hidden = !(currentPostId && !/^bu-/.test(currentPostId)) || isOwnPost;
		renderPvComments();
		refreshPvLike();
		refreshPvSave();
		queuePvCounts();
		if (typeof syncCommentsWithSupabase === "function") {
			syncCommentsWithSupabase(currentPostId, function() {
				if (currentPostId === post.id) renderPvComments();
			});
		}
		modal.classList.add("open");
		document.body.style.overflow = "hidden";
	};
})();

/* =====================================================================
   ฟีดชุมชนหน้าแรก (Instagram/Facebook/Lemon8 style) — ใช้ getFeedItems() จาก core.js
   โพสต์เดียวโชว์ได้หลายรูปแบบปัดซ้าย-ขวา กดรูปเปิดโมดัลดูเต็มจอ + คอมเมนต์ได้เหมือนอินสตาแกรม
   ===================================================================== */
function formatFeedTime(dateStr) {
	var diffMs = Date.now() - new Date(dateStr).getTime();
	var mins = Math.floor(diffMs / 60000);
	if (mins < 1) return t("feed.justNow");
	if (mins < 60) return mins + t("feed.minsAgo");
	var hrs = Math.floor(mins / 60);
	if (hrs < 24) return hrs + t("feed.hoursAgo");
	var days = Math.floor(hrs / 24);
	return days + t("feed.daysAgo");
}
// เวลาโพสต์เดิมคำนวณใหม่ตอน re-render เท่านั้น ถ้าเปิดหน้าค้างไว้เฉย ๆ (ไม่กดอะไรเลย) เวลาจะไม่ขยับเอง
// ไทม์เมอร์นี้อัปเดตแค่ข้อความเวลาทุก 30 วิ โดยไม่ต้องสร้างการ์ดใหม่ทั้งฟีด (เบากว่า re-render เต็ม ๆ)
setInterval(function() {
	document.querySelectorAll("[data-feed-time]").forEach(function(el) {
		el.textContent = formatFeedTime(el.getAttribute("data-feed-time"));
	});
}, 30000);

/* --- ฟีดชุมชน: โชว์ 6 โพสต์แรก พอเลื่อนถึงล่างสุดค่อยเพิ่มทีละ 5 (ต่อท้ายในหน้าเดิม ไม่รีเฟรชหน้า) --- */
var FEED_INITIAL_SIZE = 5;
var FEED_PAGE_STEP = 5;
var feedState = { items: [], shown: 0, container: null };

function renderCommunityFeed(container, catFilter) {
	if (window.__chimchimFeedSentinelObserver) {
		window.__chimchimFeedSentinelObserver.disconnect();
		window.__chimchimFeedSentinelObserver = null;
	}
	var emptyMsg = document.getElementById("communityFeedEmpty");
	var items = getFeedItems();
	// เลือกพื้นที่ไว้ → โพสต์ของร้านโชว์เฉพาะร้านแถวนั้น (โพสต์ของนักชิมทั่วไปไม่มีพื้นที่ โชว์ตามเดิม)
	var areaInfo = typeof กรองร้านตามพื้นที่ === "function" ? กรองร้านตามพื้นที่(typeof รายการร้าน !== "undefined" ? รายการร้าน : []) : null;
	if (areaInfo && areaInfo.area) {
		var okUnis = {};
		areaInfo.list.forEach(function(r) { okUnis[r.มหาลัย] = true; });
		items = items.filter(function(item) { return !item.uni || (!areaInfo.fallback && okUnis[item.uni]); });
	}
	if (catFilter && catFilter !== "all") {
		items = items.filter(function(item) { return typeof ร้านอยู่ในหมวดที่เลือก === "function" && ร้านอยู่ในหมวดที่เลือก(item.cat, catFilter); });
	}
	container.innerHTML = "";
	feedState.items = items;
	feedState.shown = 0;
	feedState.container = container;

	var loadingMore = document.getElementById("communityFeedLoadingMore");
	if (loadingMore) loadingMore.hidden = true;

	if (items.length === 0) {
		var seedNoteEmpty = document.getElementById("communityFeedNote");
		if (seedNoteEmpty) seedNoteEmpty.hidden = true;
		if (emptyMsg) {
			emptyMsg.textContent = (catFilter && catFilter !== "all") ? (t("home.feedEmptyCat") || "ยังไม่มีโพสต์ในหมวดนี้") : t("home.feedEmpty");
			emptyMsg.hidden = false;
		}
		return;
	}
	if (emptyMsg) emptyMsg.hidden = true;
	// มีโพสต์ตัวอย่างของทีมในฟีด → บอกครั้งเดียวเหนือฟีดว่าป้าย "ตัวอย่าง" หมายถึงอะไร
	var seedNote = document.getElementById("communityFeedNote");
	if (seedNote) seedNote.hidden = !items.some(function(item) { return item.kind === "bushop"; });

	appendNextFeedBatch(FEED_INITIAL_SIZE);
	wireFeedLoadMoreSentinel();
}

// รายงานได้เฉพาะโพสต์จริงของคนอื่น — ไม่ใช่โพสต์ตัวอย่างของร้าน BU และไม่ใช่โพสต์ของตัวเอง
function canReportFeedItem(item) {
	if (item.kind === "bushop" || /^bu-/.test(String(item.id))) return false;
	var me = getSession();
	return !(me && item.userId && item.userId === me.id);
}
// แตะที่อื่นแล้วปิดเมนู ⋯ ของโพสต์ในฟีด
document.addEventListener("click", function(e) {
	if (!e.target.closest || !e.target.closest(".feedmenu, .feedmore")) {
		document.querySelectorAll(".feedmenu").forEach(function(m) { m.remove(); });
	}
});

function buildFeedItemEl(item) {
		var el = document.createElement("div");
		el.className = "feeditem card-enter";

		var avatarHtml = item.posterAvatarUrl
			? '<div class="feedavatar" style="background:var(--cream2) center/cover no-repeat url(\'' + cssUrl(item.posterAvatarUrl) + '\')"></div>'
			: '<div class="feedavatar" style="background:' + item.posterColor + '">' + escapeHtml((item.posterName || "?").trim().charAt(0).toUpperCase()) + '</div>';

		var imgsHtml = item.images.map(function(src) {
			return '<img loading="lazy" decoding="async" src="' + safeImgSrc(src) + '" alt=""/>';
		}).join("");
		var dotsHtml = item.images.length > 1
			? '<div class="feeddots">' + item.images.map(function(_, i) { return '<span class="' + (i === 0 ? "active" : "") + '"></span>'; }).join("") + '</div>'
			: "";

		el.innerHTML =
			'<div class="feedhead">' +
				avatarHtml +
				'<div class="feednm">' +
					'<div class="feedname">' + escapeHtml(item.posterName) + ((item.kind === "mockup" || item.kind === "page") ? ' <i class="fas fa-store feedstoreico" title="' + t("common.restaurantIcon") + '"></i>' : "") + (item.kind === "bushop" ? ' <span class="feedseedtag">' + escapeHtml(t("home.feedSeedTag")) + "</span>" : "") + "</div>" +
					'<div class="feedtime" data-feed-time="' + escapeHtml(item.date) + '">' + formatFeedTime(item.date) + "</div>" +
				"</div>" +
				(canReportFeedItem(item) ? '<button type="button" class="feedmore" aria-label="' + t("report.postOptions") + '"><i class="fas fa-ellipsis"></i></button>' : "") +
			"</div>" +
			// โพสต์ข้อความล้วนไม่มีกล่องรูป — ข้อความอยู่ใน .feedcap ด้านล่างเหมือนโพสต์ปกติ
			(item.images.length ? '<div class="feedimgs"><div class="feedimgstrip">' + imgsHtml + "</div>" + dotsHtml + "</div>" : "") +
			'<div class="feedactions">' +
				'<button class="feedlikebtn" type="button"><i class="far fa-heart"></i><span></span></button>' +
				'<button class="feedcommentbtn" type="button"><i class="far fa-comment"></i><span></span></button>' +
			"</div>" +
			'<div class="feedlikesline" hidden></div>' +
			// โพสต์ตัวอย่างของทีม: ในฟีดไม่ซ้ำข้อความอธิบายยาวทุกโพสต์ (มีป้าย "ตัวอย่าง" ข้างชื่อ + หมายเหตุเหนือฟีดครั้งเดียว)
			(item.kind === "bushop" && typeof SEED_POST_NOTE !== "undefined" && item.caption === SEED_POST_NOTE ? "" : '<div class="feedcap"><b>' + escapeHtml(item.posterName) + "</b> " + escapeHtml(item.caption) + "</div>") +
			'<div class="feedcomments" hidden></div>';

		if (item.posterLink) {
			var headEl = el.querySelector(".feedhead");
			headEl.style.cursor = "pointer";
			headEl.addEventListener("click", function(e) {
				if (e.target.closest(".feedmore, .feedmenu")) return;
				window.location.href = item.posterLink;
			});
		}
		var moreBtn = el.querySelector(".feedmore");
		if (moreBtn) {
			moreBtn.addEventListener("click", function(e) {
				e.stopPropagation();
				var open = el.querySelector(".feedmenu");
				document.querySelectorAll(".feedmenu").forEach(function(m) { m.remove(); });
				if (open) return;
				var menu = document.createElement("div");
				menu.className = "feedmenu";
				menu.innerHTML = '<button type="button" class="danger"><i class="fas fa-flag"></i>' + t("report.reportPost") + "</button>";
				menu.querySelector("button").addEventListener("click", function(ev) {
					ev.stopPropagation();
					menu.remove();
					openReportPopup("post", item.id, function() {
						// ถ้ารายงานถึงเกณฑ์ซ่อนแล้ว เอาออกจากฟีดทันที (ซ่อนจริงทุกเครื่องเมื่อ Supabase นับครบ 3 รายงาน)
						if (isContentHidden("post", item.id)) el.remove();
					});
				});
				el.querySelector(".feedhead").appendChild(menu);
			});
		}

		var strip = el.querySelector(".feedimgstrip");
		var dotsBox = el.querySelector(".feeddots");
		if (dotsBox) {
			var dotEls = dotsBox.querySelectorAll("span");
			strip.addEventListener("scroll", function() {
				var idx = Math.round(strip.scrollLeft / strip.clientWidth);
				dotEls.forEach(function(d, i) { d.classList.toggle("active", i === idx); });
			});
		}
		if (strip) strip.addEventListener("click", function() {
			openPostView({ id: item.id, images: item.images, caption: item.caption, posterName: item.posterName, posterColor: item.posterColor, posterAvatarUrl: item.posterAvatarUrl, posterId: item.userId });
		});

		var likeBtn = el.querySelector(".feedlikebtn");
		var likesLine = el.querySelector(".feedlikesline");
		// "ถูกใจ N คน" — ยอดรวมของทุกคน (ดึงจริงจาก Supabase) ไม่ใช่แค่ของเครื่องนี้
		function showLikesLine(count) {
			likesLine.hidden = !count;
			likesLine.innerHTML = count ? '<i class="fas fa-heart"></i> ' + escapeHtml(t("community.likedByCount").replace("{n}", formatLikeCount(count))) : "";
			likeBtn.setAttribute("aria-label", t("community.likedByCount").replace("{n}", count));
		}
		function refreshFeedLike() {
			var liked = isPostLiked(item.id);
			var ico = likeBtn.querySelector("i");
			ico.classList.toggle("far", !liked);
			ico.classList.toggle("fas", liked);
			likeBtn.classList.toggle("liked", liked);
			setCountText(likeBtn.querySelector("span"), getPostLikeCount(item.id));
			showLikesLine(getPostLikeCount(item.id));
		}
		likeBtn.addEventListener("click", function() {
			togglePostLike(item.id);
			refreshFeedLike();
		});
		refreshFeedLike();
		if (typeof queuePostLikeCountFetch === "function") {
			queuePostLikeCountFetch(item.id, likeBtn.querySelector("span"));
			queuePostLikeCountFetch(item.id, showLikesLine);
		}

	var commentBtn = el.querySelector(".feedcommentbtn");
	var commentCountEl = commentBtn.querySelector("span");
	var commentsBox = el.querySelector(".feedcomments");
	function openThisPost() {
		openPostView({ id: item.id, images: item.images, caption: item.caption, posterName: item.posterName, posterColor: item.posterColor, posterAvatarUrl: item.posterAvatarUrl, posterId: item.userId });
	}
	// คอมเมนต์ล่าสุด 2 อันโชว์ใต้โพสต์เลย (ของทุกคน) + "ดูความคิดเห็นทั้งหมด N รายการ" กดแล้วเปิดโพสต์
	function showCommentPreview(summary) {
		var count = summary.count;
		setCountText(commentCountEl, count);
		commentsBox.hidden = !count;
		if (!count) {
			commentsBox.innerHTML = "";
			return;
		}
		var lines = summary.latest.slice(0, 2).reverse().map(function(c) {
			return '<div class="feedcommentline"><b>' + escapeHtml(c.author) + "</b> " + escapeHtml(c.text) + "</div>";
		}).join("");
		commentsBox.innerHTML =
			(count > 2 ? '<button type="button" class="feedcommentsall">' + escapeHtml(t("community.viewAllComments").replace("{n}", count)) + "</button>" : "") +
			lines;
	}
	// แสดงจากในเครื่องไปก่อน แล้วค่อยแทนด้วยของจริงจากเซิร์ฟเวอร์ (ใหม่สุดก่อน เหมือนที่เซิร์ฟเวอร์ส่งมา)
	var localComments = getComments(item.id);
	showCommentPreview({
		count: localComments.length,
		latest: localComments.slice(-2).reverse().map(function(c) { return { author: c.author, text: c.text }; })
	});
	if (typeof queueCommentCountFetch === "function") queueCommentCountFetch(item.id, showCommentPreview);
	commentBtn.addEventListener("click", openThisPost);
	commentsBox.addEventListener("click", openThisPost);
	// ปิดหน้าดูโพสต์แล้ว อัปเดตตัวอย่างคอมเมนต์ใต้โพสต์นี้ให้ตรงกับที่เพิ่งพิมพ์/ลบ
	el.__refreshComments = function() {
		var list = getComments(item.id);
		showCommentPreview({ count: list.length, latest: list.slice(-2).reverse().map(function(c) { return { author: c.author, text: c.text }; }) });
	};

	return el;
}

function appendNextFeedBatch(count) {
	var next = feedState.items.slice(feedState.shown, feedState.shown + count);
	next.forEach(function(item) {
		feedState.container.appendChild(buildFeedItemEl(item));
	});
	feedState.shown += next.length;
}

/* --- sentinel ท้ายฟีด: เลื่อนถึงแล้วโชว์ตัวหมุนโหลดก่อน (เนื้อหาเดิมยังอยู่ครบ ไม่หาย) จากนั้นค่อยเพิ่มโพสต์ชุดถัดไปต่อท้าย
   ทำซ้ำแบบนี้ไปเรื่อย ๆ ทุกครั้งที่เลื่อนถึงท้ายฟีด จนกว่าโพสต์จะหมด (ไม่รีเฟรชหน้าเลย)
   ข้าม callback แรกสุด (ที่ยิงทันทีตอน observe() เพื่อรายงานสถานะปัจจุบัน ไม่ใช่การเลื่อนจริงของผู้ใช้) --- */
function wireFeedLoadMoreSentinel() {
	var sentinel = document.getElementById("communityFeedSentinel");
	var loadingMore = document.getElementById("communityFeedLoadingMore");
	if (!sentinel || !("IntersectionObserver" in window)) return;
	if (feedState.shown >= feedState.items.length) return;

	var isFirstCallback = true;
	var isLoading = false;
	var observer = new IntersectionObserver(function(entries) {
		if (isFirstCallback) {
			isFirstCallback = false;
			return;
		}
		if (!entries[0].isIntersecting || isLoading) return;
		isLoading = true;
		if (loadingMore) loadingMore.hidden = false;
		setTimeout(function() {
			appendNextFeedBatch(FEED_PAGE_STEP);
			isLoading = false;
			if (loadingMore) loadingMore.hidden = true;
			if (feedState.shown >= feedState.items.length) {
				observer.disconnect();
				window.__chimchimFeedSentinelObserver = null;
			}
		}, 600);
	}, { threshold: 0.1 });
	observer.observe(sentinel);
	window.__chimchimFeedSentinelObserver = observer;
}

/* =====================================================================
   เริ่มต้น UI ตอนโหลดหน้า
   ===================================================================== */
refreshAuthUI();
(function initCommunityFeedIfPresent() {
	var feed = document.getElementById("communityFeed");
	if (feed) renderCommunityFeed(feed, typeof currentTrendCat !== "undefined" ? currentTrendCat : "all");
})();


/* =====================================================================
   ปุ่มเลือกพื้นที่ (มหาวิทยาลัย) บนแถบบน — ใส่ให้ทุกหน้าที่มีแถบบนอัตโนมัติ (ข้างปุ่มตั้งค่า)
   เลือกแล้วโหลดหน้าใหม่ ทุกส่วนที่โชว์ร้าน (แนะนำ/ฟีด/ติดตาม/ไข่/AI) จะใช้ร้านแถวนั้น
   ===================================================================== */
(function setupAreaPicker() {
	var actions = document.querySelector(".apptop-actions");
	if (!actions || typeof getSelectedArea !== "function" || typeof มหาวิทยาลัยทั้งหมด === "undefined") return;
	var wrap = document.createElement("div");
	wrap.className = "areawrap";
	wrap.innerHTML =
		'<button type="button" class="areabtn" id="areaBtn" aria-haspopup="listbox" aria-expanded="false">' +
			'<i class="fas fa-location-dot"></i><span class="areabtn-txt"></span><i class="fas fa-chevron-down areabtn-chev"></i>' +
		"</button>" +
		'<div class="areapanel" id="areaPanel" role="listbox" hidden></div>';
	actions.insertBefore(wrap, actions.firstChild);
	var btn = wrap.querySelector(".areabtn");
	var panel = wrap.querySelector(".areapanel");
	var current = getSelectedArea();
	wrap.querySelector(".areabtn-txt").textContent = areaShortName(current);
	btn.setAttribute("aria-label", t("area.pick") + ": " + areaShortName(current));

	function render() {
		var shops = typeof รายการร้าน !== "undefined" ? รายการร้าน : [];
		var options = [""].concat(มหาวิทยาลัยทั้งหมด);
		panel.innerHTML = '<div class="areapanel-tit"></div>';
		panel.querySelector(".areapanel-tit").textContent = t("area.pick");
		options.forEach(function(area) {
			var n = area ? shops.filter(function(r) { return r.มหาลัย === area; }).length : shops.length;
			var opt = document.createElement("button");
			opt.type = "button";
			opt.className = "areaopt" + (area === current ? " active" : "");
			opt.setAttribute("role", "option");
			opt.setAttribute("aria-selected", area === current ? "true" : "false");
			opt.innerHTML = '<i class="fas fa-' + (area ? "graduation-cap" : "earth-asia") + '"></i><span></span><small></small>' + (area === current ? '<i class="fas fa-check areaopt-check"></i>' : "");
			opt.querySelector("span").textContent = area ? areaShortName(area) : t("area.all");
			opt.querySelector("small").textContent = n ? t("area.shopCount").replace("{n}", n) : t("area.noShops");
			opt.addEventListener("click", function(e) {
				e.stopPropagation();
				if (area === current) { close(); return; }
				setSelectedArea(area);
				window.location.reload();
			});
			panel.appendChild(opt);
		});
	}
	function close() {
		panel.hidden = true;
		btn.setAttribute("aria-expanded", "false");
	}
	btn.addEventListener("click", function(e) {
		e.stopPropagation();
		if (!panel.hidden) { close(); return; }
		render();
		panel.hidden = false;
		btn.setAttribute("aria-expanded", "true");
	});
	document.addEventListener("click", function(e) { if (!wrap.contains(e.target)) close(); });
	document.addEventListener("keydown", function(e) { if (e.key === "Escape") close(); });
})();

/* =====================================================================
   ฟองข้อความชวนกดไข่ในแถบล่าง — สุ่มประโยคน่ารัก ๆ เด้งขึ้นเหนือไข่เป็นระยะ (เฉพาะหน้าที่ไม่ใช่หน้าสุ่มร้าน)
   ไม่รบกวนเกินไป: ครั้งแรกหลังเปิดหน้า ~5 วิ ค้างไว้ ~4 วิ แล้วเว้น 25–40 วิ ไม่เกิน 3 ครั้งต่อการเปิดหน้า
   หยุดเมื่อสลับแท็บ / ไม่ซ้ำประโยคเดิมติดกัน / แตะฟองก็ไปหน้าสุ่มเหมือนแตะไข่
   ===================================================================== */
var CHIMCHIM_EGG_TEASES = {
	th: [
		"มาสุ่มกานน~",
		"ร้านที่อยากกินรออยู่ในไข่นะ",
		"หิวยังง~ มาเขย่าไข่กัน",
		"ไม่รู้จะกินอะไร? ให้ไข่ช่วยเลือก!",
		"แตะไข่หน่อย มีร้านอร่อยซ่อนอยู่ข้างใน",
		"วันนี้ลองร้านใหม่กันมั้ย~",
		"ท้องร้องจ๊อก ๆ แล้วน้า",
		"สุ่มสักทีไหม ไข่อยากฟักแล้ว 🐣",
		"มื้อนี้ยกให้ดวงตัดสิน!",
		"คิดนานเดี๋ยวหิวกว่าเดิมนะ~",
		"ไข่ใบนี้รู้ใจคุณที่สุด",
		"ลองสุ่มดู เผื่อเจอร้านโปรดใหม่",
		"แตะ 3 ทีแล้วไข่จะฟักน้า",
		"กินอะไรดี~ ถามไข่สิ",
		"เบื่อร้านเดิม ๆ แล้วใช่มั้ยล่ะ",
		"ไข่สั่นดุ๊กดิ๊กแล้ว! มีอะไรอยากบอก",
		"มาเลย มาสุ่มด้วยกัน~",
		"เมนูเด็ดรออยู่ในไข่นะ",
		"หิวตอนนี้ สุ่มตอนนี้เลย!",
		"ไม่ต้องคิดเยอะ ให้ไข่คิดแทน",
		"วันนี้ดวงดี น่าจะได้ร้านอร่อย ✨",
		"ไข่แอบกระซิบว่า... หิวแล้วว",
		"ลองกินตามดวงสักมื้อสิ",
		"สุ่มฟรีนะ แตะเลย~",
		"ร้านใกล้ ๆ รอให้ไปค้นพบอยู่",
		"งบน้อยก็สุ่มได้ เลือกงบเองเลย",
		"เพื่อนไม่ยอมเลือก งั้นไข่เลือกให้!"
	],
	en: [
		"Let's roll for food~",
		"The place you're craving is waiting in the egg",
		"Hungry yet? Give the egg a shake",
		"Can't decide? Let the egg pick!",
		"Tap me — there's a tasty spot inside",
		"Try somewhere new today?",
		"Is that your tummy rumbling?",
		"Roll once? I'm ready to hatch 🐣",
		"Let luck choose this meal!",
		"Thinking too long makes you hungrier~",
		"This egg knows you best",
		"Roll and maybe find a new favorite",
		"Tap 3 times and I'll hatch",
		"What to eat~? Ask the egg",
		"Bored of the usual spots?",
		"I'm wiggling! I have something for you",
		"Come on, let's roll together~",
		"A great dish is waiting inside",
		"Hungry now? Roll now!",
		"Don't overthink it — I'll think for you",
		"Lucky day! A tasty spot awaits ✨",
		"Psst... the egg says it's hungry",
		"Eat by luck for one meal?",
		"Rolling is free — tap me~",
		"Nearby spots are waiting to be found",
		"Small budget? You can set it before rolling",
		"Friends won't choose? The egg will!"
	]
};
(function setupEggTease() {
	var egg = document.querySelector(".appnav .ancenter");
	if (!egg || egg.getAttribute("aria-current") === "page") return;
	var bubble = document.createElement("a");
	bubble.className = "eggtease";
	bubble.href = egg.getAttribute("href");
	bubble.tabIndex = -1; // ปุ่มไข่มีชื่อ "สุ่มร้าน" ให้ screen reader อยู่แล้ว ฟองนี้เป็นของตกแต่ง
	bubble.setAttribute("aria-hidden", "true");
	document.body.appendChild(bubble);

	var MAX_SHOWS = 3, shows = 0, last = -1, timer = null;
	function lines() { return CHIMCHIM_EGG_TEASES[getLang() === "en" ? "en" : "th"]; }
	// วางฟองเหนือไข่ แต่ไม่ให้ล้นขอบจอ (เว้น 12px) — หางชี้ยังตรงกลางไข่เสมอ
	function place() {
		var r = egg.getBoundingClientRect();
		var center = r.left + r.width / 2;
		var w = bubble.offsetWidth;
		var left = Math.max(12, Math.min(window.innerWidth - w - 12, center - w / 2));
		bubble.style.left = Math.round(left) + "px";
		bubble.style.bottom = Math.round(window.innerHeight - r.top + 8) + "px";
		bubble.style.setProperty("--tail", Math.round(center - left) + "px");
	}
	function show() {
		var toast = document.getElementById("appToast");
		if (document.hidden || (toast && toast.classList.contains("show"))) { schedule(8000); return; }
		var list = lines(), i;
		do { i = Math.floor(Math.random() * list.length); } while (list.length > 1 && i === last);
		last = i;
		bubble.textContent = list[i];
		place();
		bubble.classList.add("show");
		// ไข่โยกพร้อมฟองเด้ง (CSS .is-teasing) — ถอดคลาสหลังเล่นจบ ครั้งหน้าจะได้เล่นใหม่
		egg.classList.add("is-teasing");
		setTimeout(function() { egg.classList.remove("is-teasing"); }, 1000);
		shows++;
		timer = setTimeout(function() {
			bubble.classList.remove("show");
			if (shows < MAX_SHOWS) schedule(25000 + Math.random() * 15000);
		}, 4200);
	}
	function schedule(ms) { clearTimeout(timer); timer = setTimeout(show, ms); }
	window.addEventListener("resize", function() { if (bubble.classList.contains("show")) place(); });
	document.addEventListener("visibilitychange", function() {
		if (document.hidden) { clearTimeout(timer); bubble.classList.remove("show"); if (shows < MAX_SHOWS) schedule(8000); }
	});
	schedule(5000);
})();

/* =====================================================================
   กระเป๋า Token (SQL Phase 26) — เช็กอินรายวันแบบกิจกรรมล็อกอินในเกม + โบนัสอัปรูปไดอารี่
   - กดรับของวันนี้ (เวลาไทย) → เช็กอิน แล้วเด้งปฏิทิน 7 วัน: ได้ของทุกวัน (1–3 Token หรือหีบสมบัติ)
   - ยอด/รางวัลทั้งหมดคำนวณที่ฐานข้อมูล หน้าเว็บแค่แสดงผล (ผู้ใช้เพิ่ม Token เองไม่ได้)
   - เฉพาะบัญชีจริง (บัญชีทดลองในเครื่องใช้ Prompt ไม่ได้อยู่แล้ว) / ไม่ทำในโปรไฟล์ที่ถูกฝังในหน้าอื่น
   ===================================================================== */
var chimchimTokenStatus = null;
function chimchimBkkToday() {
	try { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date()); }
	catch (e) { return new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10); }
}
function chimchimTokenReady() {
	return typeof ต้องบันทึกขึ้นเซิร์ฟเวอร์ === "function" && ต้องบันทึกขึ้นเซิร์ฟเวอร์() && typeof sbDailyCheckin === "function"
		&& !document.documentElement.classList.contains("ppembed");
}
// ทุกที่ที่แสดงยอด Token ใช้ [data-token-balance] — อัปเดตพร้อมกันหมด
function chimchimPaintTokenBalance(balance) {
	document.querySelectorAll("[data-token-balance]").forEach(function(el) { el.textContent = balance; });
	document.querySelectorAll("[data-token-chip]").forEach(function(el) { el.hidden = false; });
}
// จำนวนเหรียญ/หีบที่ได้แล้วแต่ยังไม่เปิด — ป้ายตัวเลขบนช่องเก็บเหรียญ
function chimchimPaintWaiting(st) {
	var n = st && Array.isArray(st.waiting) ? st.waiting.length : 0;
	document.querySelectorAll("[data-token-waiting]").forEach(function(el) {
		el.textContent = n > 9 ? "9+" : n;
		el.hidden = !n;
		var chip = el.closest("[data-token-chip]");
		if (chip) chip.setAttribute("aria-label", t(n ? "token.walletLabelWaiting" : "token.walletLabel")
			.replace("{b}", st && typeof st.balance === "number" ? st.balance : "–").replace("{n}", n));
	});
}
function chimchimRefreshTokens(afterStatus) {
	if (!chimchimTokenReady()) return Promise.resolve(null);
	return sbTokenStatus().then(function(st) {
		if (!st) return null;
		chimchimTokenStatus = st;
		chimchimPaintTokenBalance(st.balance);
		chimchimPaintFire(st);
		chimchimPaintWaiting(st);
		// ได้เหรียญไดอารี่วันนี้แต่ยังไม่เปิด — บอกครั้งเดียวต่อวัน (หน้าไดอารี่เปิดหน้าต่างลุ้นให้เองอยู่แล้ว ไม่ต้องบอกซ้ำ)
		var key = "chimchim_photo_bonus_" + getSession().id;
		var today = chimchimBkkToday();
		var told = null;
		try { told = localStorage.getItem(key); } catch (e) {}
		if (st.diaryToday && !st.diaryToday.opened && told !== today && !document.body.classList.contains("diarypage")) {
			try { localStorage.setItem(key, today); } catch (e) {}
			showToast(t("token.photoBonus"));
		}
		if (typeof afterStatus === "function") afterStatus(st);
		return st;
	});
}
// ปฏิทินเช็กอิน 7 วัน — info = ผลเช็กอินที่เพิ่งได้ (ถ้ามี) / ไม่มี = เปิดดูเอง (ใช้สถานะล่าสุดจากฐานข้อมูล)
function openTokenDialog(info) {
	if (!chimchimTokenReady()) return;
	function render(st) {
		// รางวัล 7 วันของรอบนี้ สุ่มเฉพาะผู้ใช้คนนี้ที่ฐานข้อมูล (Phase 27) — ยังไม่เริ่มรอบ = ยังไม่รู้ ขึ้นเป็น "?"
		var cycle = Array.isArray(st.cycle) && st.cycle.length === 7 ? st.cycle : [null, null, null, null, null, null, null];
		var streak = info ? info.streak : st.streak;
		var checked = info ? true : st.checkedInToday;
		// ตำแหน่งวันนี้ในรอบ 7 วัน: เช็กอินแล้ว = วันที่ของไฟ / ยังไม่เช็กอิน = วันถัดจากไฟที่ยังไม่ดับ
		var pos = checked ? ((streak - 1) % 7) + 1 : (streak % 7) + 1;
		var dlg = document.getElementById("tokenDialog");
		if (!dlg) {
			dlg = document.createElement("dialog");
			dlg.id = "tokenDialog";
			dlg.className = "tkdlg";
			dlg.setAttribute("aria-labelledby", "tkTitle");
			document.body.appendChild(dlg);
			dlg.addEventListener("click", function(e) { if (e.target === dlg) dlg.close(); });
		}
		var days = cycle.map(function(reward, i) {
			var n = i + 1;
			var state = n < pos || (n === pos && checked) ? "is-done" : n === pos ? "is-today" : "";
			if (n === pos) state += " is-now";
			if (reward === -1) state += " is-chest";
			return '<li class="tk-day ' + state + '"><span class="tk-day-n"></span><span class="tk-day-r">' +
				(reward === null ? '<i class="fas fa-question" aria-hidden="true"></i>'
					: reward === -1 ? '<img src="img/prize/chest.svg" alt=""/><b>3★</b>'
					: reward > 0 ? '<i class="fas fa-coins" aria-hidden="true"></i><b>+' + reward + "</b>" : '<i class="fas fa-fire" aria-hidden="true"></i>') +
				"</span>" + (state.indexOf("is-done") !== -1 ? '<i class="fas fa-check tk-day-ok" aria-hidden="true"></i>' : "") + "</li>";
		}).join("");
		var reward = info ? info.reward : null;
		var coin = st.diaryToday || null;
		var coinSealed = !!(coin && !coin.opened);
		var coinDone = !!(coin && coin.opened);
		// หีบสมบัติที่ยังไม่เปิด (หีบเช็กอินวันนี้ หรือที่ปิดหน้าต่างไปก่อน) — ปุ่มเปิดในหน้าต่างนี้เลย
		var waitingChest = (st.waiting || []).filter(function(b) { return b.source === "login"; })[0] || null;
		var gotChest = !!(info && info.chest && !info.chest.opened);
		var msg = info
			? (gotChest ? t("token.gotChest") : reward > 0 ? t("token.gotReward").replace("{n}", reward) : t("token.fireOnly"))
			: (checked ? t("token.checkedAlready") : t("token.notYet"));
		dlg.innerHTML =
			'<div class="tk-head">' +
				'<span class="tk-fire"><i class="fas fa-fire" aria-hidden="true"></i><b></b></span>' +
				'<h2 id="tkTitle"></h2>' +
				'<button type="button" class="tk-close" data-close><i class="fas fa-xmark" aria-hidden="true"></i></button>' +
			"</div>" +
			'<p class="tk-msg"></p>' +
			(info && info.starter ? '<p class="tk-starter"><i class="fas fa-gift" aria-hidden="true"></i><span></span></p>' : "") +
			(waitingChest && typeof openPrizeBox === "function" ? '<button type="button" class="tk-chest"><img src="img/prize/chest.svg" alt=""/><span></span></button>' : "") +
			'<ol class="tk-week">' + days + "</ol>" +
			'<ul class="tk-ways">' +
				'<li class="' + (checked ? "is-done" : "") + '"><i class="fas fa-calendar-check" aria-hidden="true"></i><span></span></li>' +
				'<li class="' + (coinDone ? "is-done" : "") + '"><i class="fas fa-camera" aria-hidden="true"></i><span></span>' + (coinDone ? "" : '<a href="' + (coinSealed ? "diary.html" : "diary.html?new=1") + '"></a>') + "</li>" +
				'<li><i class="fas fa-egg" aria-hidden="true"></i><span></span></li>' +
			"</ul>" +
			'<div class="tk-foot"><span class="tk-balance"><i class="fas fa-coins" aria-hidden="true"></i><span></span></span>' +
				(checked ? '<button type="button" class="btn-red tk-ok" data-close></button>' : '<button type="button" class="btn-red tk-ok tk-claim"><i class="fas fa-fire" aria-hidden="true"></i><span></span></button>') + "</div>";
		dlg.querySelector(".tk-fire b").textContent = streak || 0;
		dlg.querySelector(".tk-fire").setAttribute("title", t("token.streak").replace("{n}", streak || 0));
		dlg.querySelector("#tkTitle").textContent = t("token.title");
		dlg.querySelector(".tk-close").setAttribute("aria-label", t("common.close"));
		dlg.querySelector(".tk-msg").textContent = msg;
		if (info && info.starter) dlg.querySelector(".tk-starter span").textContent = t("token.starter").replace("{n}", info.starter);
		var chestBtn = dlg.querySelector(".tk-chest");
		if (chestBtn) {
			chestBtn.querySelector("span").textContent = t("token.openChest");
			chestBtn.addEventListener("click", function() {
				dlg.close();
				openPrizeBox(Object.assign({ opened: false }, waitingChest), function(b) { if (b.opened) chimchimRefreshTokens(); });
			});
		}
		dlg.querySelectorAll(".tk-day").forEach(function(li, i) {
			li.querySelector(".tk-day-n").textContent = t("token.dayShort").replace("{n}", i + 1);
			li.setAttribute("aria-label", t("token.day").replace("{n}", i + 1) + " — " + (cycle[i] === null ? t("token.dayUnknown") : cycle[i] === -1 ? t("token.chestDay") : cycle[i] > 0 ? "+" + cycle[i] + " Token" : t("token.fireDay")) + (li.classList.contains("is-done") ? " ✓" : ""));
		});
		var ways = dlg.querySelectorAll(".tk-ways li");
		ways[0].querySelector("span").textContent = t("token.wayCheckin");
		ways[1].querySelector("span").textContent = coinDone ? t("token.wayPhotoDone").replace("{n}", coin.reward)
			: coinSealed ? t("token.wayPhotoSealed") : t("token.wayPhoto");
		if (!coinDone) ways[1].querySelector("a").textContent = t(coinSealed ? "token.wayPhotoOpen" : "token.wayPhotoGo");
		ways[2].querySelector("span").textContent = t("token.waySpend");
		dlg.querySelector(".tk-balance span").textContent = t("token.balance").replace("{n}", st.balance);
		var okBtn = dlg.querySelector(".tk-ok");
		if (checked) okBtn.textContent = t("token.ok");
		else {
			// รับของวันนี้ = เช็กอิน (ไฟติด) — ฐานข้อมูลให้รางวัลตามรอบที่สุ่มไว้ กดซ้ำ/หลายแท็บก็ได้ครั้งเดียว
			okBtn.querySelector("span").textContent = t("token.claim");
			okBtn.addEventListener("click", function() {
				okBtn.disabled = true;
				sbDailyCheckin().then(function(res) {
					okBtn.disabled = false;
					if (!res || !res.status || res.status === "auth") { showToast(t("token.claimFailed")); return; }
					openTokenDialog(res);
				});
			});
		}
		dlg.querySelectorAll("[data-close]").forEach(function(b) { b.addEventListener("click", function() { dlg.close(); }); });
		if (!dlg.open) dlg.showModal();
		(dlg.querySelector(".tk-chest") || dlg.querySelector(".tk-ok")).focus();
	}
	if (info) chimchimRefreshTokens(function(st) {
		// เพิ่งรับของ: ไฟติดทันทีตามผลเช็กอิน (ไม่ต้องรอสถานะรอบถัดไป)
		st = Object.assign({}, st, { checkedInToday: true, streak: info.streak || st.streak });
		chimchimTokenStatus = st;
		chimchimPaintFire(st);
		render(st);
		// เพิ่งกดรับของ (ไฟเพิ่งติด ไม่ใช่เปิดดูซ้ำ): ไฟในหน้าต่างพลุ่งทันที · ไฟบนหน้าแรกพลุ่งตอนปิดหน้าต่าง (ตอนนั้นถึงมองเห็น)
		if (info.status === "checked_in") {
			var hot = (st.streak || 0) >= CHIMCHIM_FIRE_HOT;
			var dlg = document.getElementById("tokenDialog");
			chimchimFireBurst(dlg && dlg.querySelector(".tk-fire"), hot);
			if (dlg) dlg.addEventListener("close", function() {
				document.querySelectorAll("[data-fire] .homefire-ico").forEach(function(el) { chimchimFireBurst(el, hot); });
			}, { once: true });
		}
	});
	else if (chimchimTokenStatus) { render(chimchimTokenStatus); chimchimRefreshTokens(); }
	else chimchimRefreshTokens(render).then(function(st) { if (!st) chimchimTokenLoadFailed(); });
}
window.openTokenDialog = openTokenDialog;
// ปุ่ม/ลิงก์ใดก็ตามที่มี data-open-tokens → เปิดปฏิทินเช็กอิน
document.addEventListener("click", function(e) {
	var el = e.target.closest && e.target.closest("[data-open-tokens]");
	if (!el) return;
	e.preventDefault();
	openTokenDialog();
});
// ไฟของแอป: เข้าแอปแล้วกด "รับของวันนี้" เอง ไฟถึงจะติด (ไม่เช็กอินให้อัตโนมัติ)
// ยังไม่รับของวันนี้ = ไฟเทา · รับแล้ว = ไฟแดง · ต่อเนื่อง 20 วันขึ้นไป = ไฟม่วง · ขาดวัน = ไฟดับ กลับมารับของก็ติดใหม่
var CHIMCHIM_FIRE_HOT = 20;
// ไฟติด: ไอคอนเด้ง + ประกายไฟลอยขึ้น (CSS .fireburst) · hot = ครบ 20 วัน ไฟม่วง → ประกายม่วง + วงแหวนฉลอง
function chimchimFireBurst(el, hot) {
	if (!el || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
	var box = document.createElement("span");
	box.className = "fireburst";
	box.setAttribute("aria-hidden", "true");
	var colors = hot ? ["#b48cff", "#d9c6ff", "#ffffff", "#8a4fe8"] : ["#ff8a3d", "#ffb03a", "#f0441f", "#ffd36b"];
	var n = hot ? 16 : 11;
	for (var i = 0; i < n; i++) {
		var a = -Math.PI / 2 + (Math.random() - 0.5) * (hot ? Math.PI * 2 : 2.2);
		var d = 26 + Math.random() * (hot ? 34 : 24);
		var s = document.createElement("i");
		s.style.setProperty("--dx", Math.round(Math.cos(a) * d) + "px");
		s.style.setProperty("--dy", Math.round(Math.sin(a) * d - 8) + "px");
		s.style.setProperty("--spark", colors[i % colors.length]);
		s.style.setProperty("--d", (Math.random() * 0.15).toFixed(2) + "s");
		box.appendChild(s);
	}
	if (hot) box.appendChild(document.createElement("b"));
	el.appendChild(box);
	el.classList.remove("is-ignite");
	void el.offsetWidth;
	el.classList.add("is-ignite");
	setTimeout(function() { box.remove(); el.classList.remove("is-ignite"); }, 1300);
}
function chimchimPaintFire(st) {
	var streak = st ? st.streak || 0 : 0;
	var lit = !!(st && st.checkedInToday);
	var state = !lit ? "off" : streak >= CHIMCHIM_FIRE_HOT ? "hot" : "on";
	document.querySelectorAll("[data-fire]").forEach(function(el) {
		el.hidden = false;
		el.setAttribute("data-state", state);
		var n = el.querySelector("[data-fire-n]");
		if (n) n.textContent = st ? streak : "–";
		el.setAttribute("aria-label", t(lit ? "token.fireLabelLit" : "token.fireLabelOff").replace("{n}", streak));
	});
}
// ถามสถานะไม่ได้ — บอกเหตุผลจริงแทนการเงียบ (เซสชันหมด → ให้เข้าสู่ระบบใหม่)
function chimchimTokenLoadFailed() {
	if (sbTokenStatusError === "auth") {
		showToast(t("token.loadAuth"));
		if (typeof openAuthPop === "function") openAuthPop("login");
	} else {
		showToast(t("token.loadFailed"));
	}
}
(function loadFire() {
	if (!chimchimTokenReady()) return;
	chimchimPaintFire(null); // บัญชีจริงเห็นไฟทันที (เทา) ระหว่างรอสถานะจากฐานข้อมูล
	chimchimRefreshTokens();
})();

/* =====================================================================
   รหัสผ่านตอนสมัคร — ให้กำลังใจทันที เตือนทีหลัง
   - รายการเงื่อนไขใต้ช่อง: ข้อที่ผ่านติ๊กเขียวทันทีที่พิมพ์ · ข้อที่ยังไม่ผ่านไม่แดงจนกว่าจะออกจากช่อง/กดสมัคร
   - ขอบรอบช่องค่อย ๆ วิ่งรอบตามความแข็งแรง ปิดเป็นวงเต็มเมื่อรหัสแข็งแรง (ไม่ต้องมีป้าย อ่อน/แข็งแรง)
   - ปุ่มโชว์/ซ่อนรหัส (ช่องสมัคร + ช่องเข้าสู่ระบบ) · โชว์รหัสอยู่ = น้องไดโนในหน้าต่างหันหน้าหนี ไม่แอบดู
   ขั้นต่ำ 6 ตัว = ค่าเริ่มต้นของ Supabase Auth (Authentication → Providers → Email → Minimum password length)
   ===================================================================== */
var CHIMCHIM_PW_MIN = 6;
// รหัสยอดฮิต/เดาง่าย (ตัวพิมพ์เล็ก) — ไม่ครบทุกตัวในโลก แต่กันตัวที่คนใช้บ่อยที่สุดได้
var CHIMCHIM_PW_COMMON = ["123456", "1234567", "12345678", "123456789", "1234567890", "654321", "111111", "000000", "123123", "112233", "121212", "147258", "159753", "123321", "666666", "888888", "999999", "555555", "777777", "123654", "987654", "password", "password1", "password123", "passw0rd", "qwerty", "qwerty123", "qwertyuiop", "asdfgh", "zxcvbn", "1q2w3e", "1q2w3e4r", "q1w2e3", "abc123", "abcdef", "abcd1234", "iloveyou", "iloveyou1", "admin", "admin123", "welcome", "letmein", "monkey", "dragon", "sunshine", "princess", "football", "baseball", "superman", "batman", "chimchim", "chimchim1", "chimchim123", "aaaaaa", "secret", "secret123", "thailand", "bangkok", "123qwe", "qwe123", "1qaz2wsx", "zaq12wsx"];
function chimchimPwChecks(pw, name, email) {
	var low = String(pw || "").toLowerCase();
	var local = String(email || "").toLowerCase().split("@")[0];
	var nm = String(name || "").toLowerCase().replace(/\s+/g, "");
	var seq = "01234567890123456789abcdefghijklmnopqrstuvwxyzqwertyuiopasdfghjklzxcvbnm";
	var guessable = CHIMCHIM_PW_COMMON.indexOf(low) !== -1 ||
		/^(.)\1+$/.test(low) ||                                   // ตัวเดียวซ้ำ เช่น aaaaaa
		(low.length >= 4 && seq.indexOf(low) !== -1) ||           // เรียงต่อกัน เช่น 345678 / abcdef / asdfgh
		(local.length >= 3 && low.indexOf(local) !== -1) ||       // มีชื่ออีเมลอยู่ในรหัส
		(nm.length >= 3 && low.indexOf(nm) !== -1);               // มีชื่อตัวเองอยู่ในรหัส
	return {
		length: low.length >= CHIMCHIM_PW_MIN,
		notCommon: low.length > 0 && !guessable,
		mix: /[a-zA-Zก-๙]/.test(pw) && /\d/.test(pw),
		long: low.length >= 10
	};
}
// ปัญหาแรกของรหัส (คีย์ข้อความ) หรือ "" = ใช้ได้ — เงื่อนไขที่บังคับ: ยาวพอ + เดาไม่ง่าย
function chimchimPasswordProblem(pw, name, email) {
	var c = chimchimPwChecks(pw, name, email);
	if (!c.length) return "auth.pwTooShort";
	if (!c.notCommon) return "auth.pwTooCommon";
	return "";
}
(function() {
	function addToggle(input, withChecklist) {
		if (!input || input.dataset.pwReady) return;
		input.dataset.pwReady = "1";
		var wrap = document.createElement("div");
		wrap.className = "pwwrap";
		input.parentNode.insertBefore(wrap, input);
		wrap.appendChild(input);
		var btn = document.createElement("button");
		btn.type = "button";
		btn.className = "pweye";
		btn.setAttribute("aria-pressed", "false");
		btn.innerHTML = '<i class="fas fa-eye" aria-hidden="true"></i>';
		function paintBtn() {
			var shown = input.type === "text";
			btn.setAttribute("aria-pressed", shown ? "true" : "false");
			btn.setAttribute("aria-label", t(shown ? "auth.pwHide" : "auth.pwShow"));
			btn.firstChild.className = "fas " + (shown ? "fa-eye-slash" : "fa-eye");
			// น้องไดโนไม่แอบดู: โชว์รหัสอยู่ = มุดกลับเข้าไข่ (ไข่ปิด img/Dino/3.png) · ซ่อนรหัส = โผล่หัวออกมาเหมือนเดิม
			var box = input.closest(".apbox");
			var dino = box && box.querySelector(".apdino");
			if (dino) {
				if (!dino.dataset.openSrc) dino.dataset.openSrc = dino.getAttribute("src");
				var hide = !!box.querySelector(".pwwrap input[type=text]");
				var want = hide ? "img/Dino/3.png" : dino.dataset.openSrc;
				if (dino.getAttribute("src") !== want) {
					dino.setAttribute("src", want);
					dino.classList.remove("is-hop");
					void dino.offsetWidth;
					dino.classList.add("is-hop");
				}
				dino.classList.toggle("is-hiding", hide);
			}
		}
		btn.addEventListener("click", function() {
			var pos = input.selectionStart;
			input.type = input.type === "password" ? "text" : "password";
			paintBtn();
			input.focus({ preventScroll: true });
			try { if (pos !== null) input.setSelectionRange(pos, pos); } catch (e) {}
		});
		wrap.appendChild(btn);
		paintBtn();
		// ปิดหน้าต่าง/สลับแท็บ = ซ่อนรหัสกลับ
		input.addEventListener("pwreset", function() { input.type = "password"; paintBtn(); });
		if (withChecklist) addChecklist(input, wrap);
	}
	function addChecklist(input, wrap) {
		wrap.classList.add("pwring");
		var list = document.createElement("ul");
		list.className = "pwrules";
		list.id = "pwRules";
		list.setAttribute("aria-live", "polite");
		[["length", "auth.pwRuleLength"], ["notCommon", "auth.pwRuleCommon"], ["mix", "auth.pwRuleMix"]].forEach(function(r) {
			var li = document.createElement("li");
			li.setAttribute("data-rule", r[0]);
			li.innerHTML = '<i class="fas fa-circle" aria-hidden="true"></i><span></span>';
			li.lastChild.textContent = t(r[1]).replace("{n}", CHIMCHIM_PW_MIN);
			list.appendChild(li);
		});
		wrap.insertAdjacentElement("afterend", list);
		input.setAttribute("aria-describedby", "pwRules");
		var touched = false;
		function paint() {
			var form = input.form;
			var name = form && form.querySelector("#registerName") ? form.querySelector("#registerName").value : "";
			var email = form && form.querySelector("#registerEmail") ? form.querySelector("#registerEmail").value : "";
			var c = chimchimPwChecks(input.value, name, email);
			list.querySelectorAll("li").forEach(function(li) {
				var ok = c[li.getAttribute("data-rule")];
				li.classList.toggle("is-ok", ok);
				// ยังไม่ผ่าน: แดงเฉพาะข้อบังคับ และหลังจากออกจากช่อง/กดสมัครแล้วเท่านั้น
				li.classList.toggle("is-bad", !ok && touched && li.getAttribute("data-rule") !== "mix" && input.value.length > 0);
				li.querySelector("i").className = "fas " + (ok ? "fa-circle-check" : li.classList.contains("is-bad") ? "fa-circle-xmark" : "fa-circle");
			});
			// ขอบรอบช่อง: ผ่านข้อบังคับ = 70% · + ผสมตัวอักษรกับตัวเลข = 85% · + ยาว 10 ตัวขึ้นไป = ปิดวงเต็ม
			var p = 0;
			if (input.value) p = Math.min(60, input.value.length / CHIMCHIM_PW_MIN * 60);
			if (c.length && c.notCommon) p = 70 + (c.mix ? 15 : 0) + (c.long ? 15 : 0);
			if (c.length && c.notCommon && c.mix && c.long) p = 100;
			wrap.style.setProperty("--pw", p);
			// รหัสผ่านเงื่อนไขแล้ว → เอาข้อความเตือนเรื่องรหัสที่ค้างจากตอนกดสมัครออก (ไม่ดุค้างไว้)
			var errBox = document.getElementById("registerErr");
			if (errBox && c.length && c.notCommon && (errBox.textContent === t("auth.pwTooShort") || errBox.textContent === t("auth.pwTooCommon"))) errBox.classList.remove("show");
			wrap.classList.toggle("is-strong", p >= 100);
			wrap.classList.toggle("is-ok", p >= 70 && p < 100);
		}
		input.addEventListener("input", paint);
		input.addEventListener("blur", function() { if (input.value) { touched = true; paint(); } });
		var form = input.form;
		if (form) {
			form.addEventListener("input", function(e) { if (e.target !== input) paint(); });
			form.addEventListener("reset", function() { touched = false; setTimeout(paint, 0); });
		}
		window.chimchimPwRevealErrors = function() { touched = true; paint(); };
		paint();
	}
	var reg = document.getElementById("registerPassword");
	if (reg) reg.placeholder = t("auth.pwPlaceholder").replace("{n}", CHIMCHIM_PW_MIN);
	addToggle(reg, true);
	addToggle(document.getElementById("loginPassword"), false);
	// ปิดหน้าต่างเข้าสู่ระบบ = ซ่อนรหัสกลับทุกช่อง (น้องหันกลับมา)
	var pop = document.getElementById("authPop");
	if (pop && window.MutationObserver) {
		new MutationObserver(function() {
			if (!pop.classList.contains("open")) pop.querySelectorAll(".pwwrap input").forEach(function(i) { if (i.type === "text") i.dispatchEvent(new Event("pwreset")); });
		}).observe(pop, { attributes: true, attributeFilter: ["class"] });
	}
})();
