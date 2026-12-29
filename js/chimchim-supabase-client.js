// chimchim-supabase-client.js
// เชื่อมต่อ Supabase Auth จริงสำหรับสมัคร/เข้าสู่ระบบ แทนการเก็บรหัสผ่านแฮชไว้ใน localStorage เอง
// ต้องโหลดหลัง: supabase-js SDK (CDN) + chimchim-supabase-config.js + chimchim-core.js เสมอ
//
// สถาปัตยกรรมช่วงเปลี่ยนผ่าน (Bridge): Supabase Auth เป็นเจ้าของรหัสผ่าน/การยืนยันตัวตนจริงแล้ว
// ส่วนข้อมูลอื่น ๆ ของแอป (ร้าน/โพสต์/รีวิว/Food DNA) ยังอยู่ใน localStorage เหมือนเดิมไปก่อน
// (ย้ายเป็นเฟสถัดไป) เพื่อไม่ต้องแก้ทุกจุดที่เรียก getSession()/getMe() ทั่วแอปพร้อมกันในรอบเดียว
// พอ signIn/signUp สำเร็จ จะสร้าง/อัปเดต mirror ผู้ใช้ใน localStorage (getUsers()) ให้ id ตรงกับ
// Supabase user (uuid) เป๊ะ แล้ว setSession() ให้เลย เพื่อให้ getMe()/getSession() เดิมยังใช้งานได้ทุกหน้า

var sbClient = (typeof supabase !== "undefined" && typeof CHIMCHIM_SUPABASE_URL !== "undefined" && CHIMCHIM_SUPABASE_URL)
	? supabase.createClient(CHIMCHIM_SUPABASE_URL, CHIMCHIM_SUPABASE_ANON_KEY)
	: null;

// สร้าง/อัปเดต mirror ผู้ใช้ใน localStorage ให้ id ตรงกับ Supabase user แล้วตั้ง session ให้เลย
function sbSyncLocalSession(sbUser) {
	var users = getUsers();
	var existing = users.filter(function(u) { return u.id === sbUser.id; })[0];
	// ถ้ายังไม่เคยเจอ id ใหม่นี้มาก่อน เช็คว่ามีบัญชีเก่า (สมัยก่อนมี Supabase Auth, id แบบ "u"+timestamp)
	// ที่ใช้อีเมลเดียวกันไหม เอาชื่อจากบัญชีเก่ามาใช้ต่อ กันต้องขึ้นเป็นอีเมลดิบ ๆ แทนชื่อจริง
	var oldMatch = !existing ? users.filter(function(u) { return u.email === sbUser.email && u.id !== sbUser.id; })[0] : null;
	var name = (sbUser.user_metadata && sbUser.user_metadata.name) || (existing && existing.name) || (oldMatch && oldMatch.name) || sbUser.email;
	if (existing) {
		existing.name = name;
		existing.email = sbUser.email;
	} else {
		existing = { id: sbUser.id, name: name, email: sbUser.email };
		users.push(existing);
	}
	saveUsers(users);
	// ย้ายโพสต์/รีวิว/เพจ/ร้านที่เคยสร้างไว้ด้วยบัญชีเก่า (อีเมลเดียวกัน) มาอยู่ใต้ id ใหม่นี้ให้อัตโนมัติ
	if (typeof migrateOrphanedLocalData === "function") migrateOrphanedLocalData(sbUser.id, sbUser.email);
	setSession(existing);
	return existing;
}

// สมัครสมาชิกผ่าน Supabase Auth จริง — คืน Promise<{ ok, needsEmailConfirm, errorCode, error }>
function sbSignUp(name, email, password) {
	if (!sbClient) return Promise.resolve({ ok: false, error: "Supabase client not configured" });
	return sbClient.auth.signUp({
		email: email,
		password: password,
		options: { data: { name: name } }
	}).then(function(res) {
		if (res.error) return { ok: false, errorCode: res.error.code || res.error.status, error: res.error.message };
		// ไม่มี session กลับมา = ต้องกดยืนยันในอีเมลก่อนถึงจะล็อกอินได้ (ขึ้นกับตั้งค่า "Confirm email" ใน Supabase Dashboard)
		if (!res.data.session) {
			return { ok: true, needsEmailConfirm: true };
		}
		sbSyncLocalSession(res.data.user);
		return { ok: true, needsEmailConfirm: false };
	});
}

// ยืนยันอีเมลด้วย "รหัส" จากอีเมล (กรอกในแอป ไม่ต้องออกไปกดลิงก์) — คืน Promise<{ ok, errorCode, error }>
// ต้องตั้งเทมเพลตอีเมล "Confirm signup" ใน Supabase Dashboard ให้แสดง {{ .Token }} (ดู README หัวข้อยืนยันอีเมลด้วยรหัส)
// ลองแบบ "signup" ก่อน (รหัสยืนยันการสมัคร) ไม่ผ่านค่อยลอง "email" (รหัสอีเมลทั่วไปของ Supabase เวอร์ชันใหม่)
function sbVerifySignupCode(email, code) {
	if (!sbClient) return Promise.resolve({ ok: false, error: "Supabase client not configured" });
	function attempt(type) {
		return sbClient.auth.verifyOtp({ email: email, token: code, type: type });
	}
	return attempt("signup").then(function(res) {
		return res.error ? attempt("email") : res;
	}).then(function(res) {
		if (res.error) return { ok: false, errorCode: res.error.code || res.error.status, error: res.error.message };
		if (res.data && res.data.user) sbSyncLocalSession(res.data.user);
		return { ok: !!(res.data && res.data.session) };
	});
}
// ส่งรหัสยืนยันการสมัครใหม่อีกครั้ง — คืน Promise<{ ok, errorCode, error }>
function sbResendSignupCode(email) {
	if (!sbClient) return Promise.resolve({ ok: false, error: "Supabase client not configured" });
	return sbClient.auth.resend({ type: "signup", email: email }).then(function(res) {
		if (res.error) return { ok: false, errorCode: res.error.code || res.error.status, error: res.error.message };
		return { ok: true };
	});
}

// เข้าสู่ระบบผ่าน Supabase Auth จริง — คืน Promise<{ ok, errorCode, error }>
function sbSignIn(email, password) {
	if (!sbClient) return Promise.resolve({ ok: false, error: "Supabase client not configured" });
	return sbClient.auth.signInWithPassword({ email: email, password: password }).then(function(res) {
		if (res.error) return { ok: false, errorCode: res.error.code || res.error.status, error: res.error.message };
		sbSyncLocalSession(res.data.user);
		return { ok: true };
	});
}

function sbSignOut() {
	if (!sbClient) return Promise.resolve();
	return sbClient.auth.signOut();
}

/* =====================================================================
   ร้านของฉัน (shops) — เฟส 2: sync จริงกับ Supabase ไม่ใช่แค่ localStorage แล้ว
   แนวทาง "progressive enhancement": โหลดหน้าแรกยังอ่านจาก localStorage เหมือนเดิมทันที (ไม่ค้างรอเน็ต)
   แล้วค่อยดึงร้านจริงจาก Supabase มาผสาน/อัปเดตทับเงียบ ๆ อีกที ผ่าน mergeRemoteShopsIntoรายการร้าน()
   เขียน (สร้าง/แก้ไขร้าน) จะเซฟ localStorage เหมือนเดิมก่อน (ใช้งานต่อได้ทันทีแม้เน็ตช้า/หลุด)
   แล้วค่อยส่งขึ้น Supabase จริงตามหลัง — ถ้า Supabase ให้ id ใหม่มา (สร้างครั้งแรก) จะย้าย
   id เดิมทุกจุด (รีวิว/ไลก์/follow/โพสต์) ให้ตรงกับ id ใหม่อัตโนมัติ เหมือนกับตอน merge auth
   ===================================================================== */
function sbShopRowToLocal(row) {
	return {
		numId: row.id,
		vendorId: row.vendor_id,
		vendorName: (row.profiles && row.profiles.name) || "",
		name: row.shop_name,
		dish: row.menu_name,
		cat: row.category,
		img: row.image_url,
		priceLow: row.price_low,
		priceHigh: row.price_high,
		distance: row.distance_m,
		uni: row.university,
		desc: row.description,
		hours: row.hours,
		promo: row.promo,
		lat: typeof row.lat === "number" ? row.lat : null,
		lng: typeof row.lng === "number" ? row.lng : null,
		// สถานะตรวจสอบร้าน (SQL Phase 19) — ยังไม่ได้รัน SQL = ไม่มีคอลัมน์ → ถือว่ายังไม่ผ่านการตรวจ
		reviewStatus: row.review_status || "pending",
		reviewNote: row.review_note || null
	};
}
// พิกัดจริงของร้าน — แยก query ต่างหากจาก sbSaveMyShop (เหตุผลเดียวกับ sbSaveMyUniversity/sbSetShopSave
// เพราะคอลัมน์ shops.lat/lng เป็นของใหม่ SQL Phase 6 กันไม่ให้การบันทึกร้านหลักพังถ้ายังไม่ได้รัน SQL)
function sbSaveMyShopLocation(shopNumId, lat, lng) {
	if (!sbClient || typeof lat !== "number" || typeof lng !== "number") return Promise.resolve(null);
	return Promise.resolve(sbClient.from("shops").update({ lat: lat, lng: lng }).eq("id", shopNumId)).catch(function() {});
}
function sbShopToRow(shop, vendorId) {
	return {
		vendor_id: vendorId,
		shop_name: shop.name,
		menu_name: shop.dish,
		category: shop.cat,
		image_url: shop.img,
		price_low: shop.priceLow,
		price_high: shop.priceHigh,
		distance_m: shop.distance,
		university: shop.uni,
		description: shop.desc || "",
		hours: shop.hours || "",
		promo: shop.promo || "",
		// พิกัดจริงบนแผนที่ส่งไปพร้อมข้อมูลร้านเลย — ร้านของผู้ใช้ต้องมีพิกัดตั้งแต่ตอนสร้าง (SQL Phase 25)
		lat: typeof shop.lat === "number" ? shop.lat : null,
		lng: typeof shop.lng === "number" ? shop.lng : null
	};
}
// ร้านทั้งหมดที่ "ผู้ใช้ที่ล็อกอินอยู่จริง" เป็นเจ้าของ — ใช้ตรวจสิทธิ์ตอนสลับโปรไฟล์ (ไม่เชื่อรายการในเครื่อง)
// ใช้ uid จากเซสชัน Supabase ไม่ใช่ id ใน localStorage / ร้านที่ถูกซ่อน (โดนรายงาน/ปิดใช้งาน) ไม่นับว่าใช้งานได้
// คืน Promise<{ shops } | { error: "auth" | "network" | "offline" | "server" }>
function sbFetchMyShops() {
	if (!sbClient) return Promise.resolve({ error: "server" });
	return sbCurrentUserId().then(function(uid) {
		var me = getSession();
		if (!uid || !me || me.id !== uid) return { error: "auth" };
		return Promise.resolve(sbClient.from("shops").select("*").eq("vendor_id", uid).order("id")).then(function(res) {
			if (res.error) return { error: sbErrorReason(res.error) };
			return { shops: (res.data || []).filter(function(r) { return !r.is_hidden && r.vendor_id === uid; }).map(sbShopRowToLocal) };
		}, function(e) {
			return { error: sbErrorReason(e) };
		});
	});
}
// ตรวจกับเซิร์ฟเวอร์อีกครั้งก่อนโพสต์ในนามร้าน (ก่อนอัปรูป — ไม่ต้องอัปทั้งที่จะโดนปฏิเสธ)
// ฐานข้อมูลบังคับซ้ำด้วย RLS (SQL Phase 17) อยู่แล้ว ตรงนี้เพื่อแจ้งผู้ใช้ได้เร็วและชัด
function sbCheckCanPostAsShop(shopNumId) {
	return sbFetchMyShops().then(function(res) {
		if (res.error) return res;
		var ok = res.shops.some(function(s) { return String(s.numId) === String(shopNumId); });
		return ok ? { ok: true } : { error: "shop_forbidden" };
	});
}

// ดึงร้านที่ผู้ใช้ทุกคนโพสต์เข้าชุมชนจาก Supabase จริง (ไม่ใช่แค่ในเบราว์เซอร์นี้) — คืน Promise<Array>
// ล้มเหลว/ยังไม่ได้เชื่อมต่อ ก็แค่คืน [] เงียบ ๆ ไม่ทำให้หน้าเว็บพังเพราะจุดนี้เป็นแค่ส่วนเสริม
function sbFetchCommunityShops() {
	if (!sbClient) return Promise.resolve([]);
	return sbClient.from("shops").select("*, profiles!vendor_id(name)").eq("is_hidden", false).not("vendor_id", "is", null)
		.then(function(res) {
			if (res.error) {
				console.error("[chimchim] sbFetchCommunityShops error:", res.error.message);
				return [];
			}
			return res.data.map(sbShopRowToLocal);
		}).catch(function() { return []; });
}
// จุดเรียกหลัก — เรียกจากแต่ละหน้าที่โชว์รายชื่อร้าน (home.html, roulette.html, restaurant.html)
// หลัง initial render เดิมเสร็จแล้ว: (1) sync ร้านของฉันขึ้น Supabase ถ้ายังไม่เคย sync มาก่อน
// (2) ดึงร้านของทุกคนจาก Supabase มาผสานกับ รายการร้าน แล้วเรียก onUpdated() ให้หน้านั้น re-render
// ทำแบบ "เสริมเงียบ ๆ" ไม่บล็อกการโหลดหน้าแรก และล้มเหลวได้โดยไม่ทำหน้าเว็บพัง (แค่ไม่มีข้อมูลข้ามเครื่อง)
function syncShopsWithSupabase(onUpdated) {
	if (!sbClient) return;
	var me = getMe();
	var pushMyShop = Promise.resolve();

	if (me) {
		var myShop = getMyShop();
		if (myShop) {
			pushMyShop = sbSaveMyShop(myShop).then(function(saved) {
				if (saved && saved.numId !== myShop.numId) {
					reconcileShopNumId(myShop.numId, saved.numId);
				}
			});
		}
	}

	pushMyShop.then(function() {
		return sbFetchCommunityShops();
	}).then(function(remoteShops) {
		if (!remoteShops.length) return;
		mergeRemoteShopsIntoรายการร้าน(remoteShops);
		if (typeof onUpdated === "function") onUpdated();
	});
}

// แปลง error ตอนบันทึกร้าน → เหตุผลที่บอกผู้ใช้ได้ตรง ๆ + ช่องที่ต้องแก้ (ถ้ารู้)
// เดิม sbSaveMyShop กลืน error ทุกชนิดเป็น null แล้วหน้าเว็บบอกว่า "ตรวจอินเทอร์เน็ต" ทั้งที่อาจไม่ใช่เน็ตเลย
function sbShopError(err, status) {
	var msg = String((err && (err.message || err.details || err.hint)) || err || "");
	var code = String((err && err.code) || "");
	var out = { error: "server", detail: (code ? code + " " : "") + msg + (status ? " (HTTP " + status + ")" : "") };
	if (typeof navigator !== "undefined" && navigator.onLine === false) out.error = "offline";
	else if (/failed to fetch|networkerror|load failed|network request failed|timeout|aborted/i.test(msg)) out.error = "network";
	else if (/jwt|token|not authenticated/i.test(msg) || code === "PGRST301" || status === 401 && code !== "42501") out.error = "auth";
	else if (code === "42501" || /row-level security|permission denied/i.test(msg) || code === "PGRST116") out.error = "permission";
	else if (code === "23503" && /vendor|profiles/i.test(msg)) out.error = "profile_missing";
	else if (status === 413 || /payload too large|request entity too large/i.test(msg)) { out.error = "too_large"; out.field = "img"; }
	else if (code === "23514" || code === "23502" || code === "22P02" || code === "22001") {
		out.error = "validation";
		if (/price/i.test(msg)) out.field = "priceLow";
		else if (/distance/i.test(msg)) out.field = "distance";
		else if (/image_url/i.test(msg)) out.field = "img";
		else if (/shop_name/i.test(msg)) out.field = "name";
		else if (/menu_name/i.test(msg)) out.field = "dish";
		else if (/category/i.test(msg)) out.field = "cat";
	}
	return out;
}
// สร้าง/แก้ร้านบน Supabase จริง — คืน Promise<{ shop } | { error, detail, field? }>
// - เจ้าของร้าน = uid จากเซสชัน Supabase จริง (ไม่ใช้ id ใน localStorage) และต้องตรงกับบัญชีที่ล็อกอินในหน้าเว็บ
//   RLS shops_insert_own / shops_update_own ตรวจซ้ำฝั่งฐานข้อมูลอยู่แล้ว
// - shop.pendingInsert = ร้านใหม่ → insert เสมอ แต่ก่อน insert เช็คว่าเพิ่งบันทึกร้านเดียวกันสำเร็จไปแล้วหรือยัง
//   (กดสร้างแล้วเน็ตหลุดตอนรอคำตอบ/เปลี่ยนหน้าไม่ทัน แล้วกดใหม่) → ใช้แถวเดิม ไม่สร้างร้านซ้ำ
// - ไม่มีแถว profiles ของผู้ใช้ (บัญชีที่สมัครก่อนมี trigger สร้างโปรไฟล์) → FK vendor_id ไม่ผ่าน
//   → สร้างแถวโปรไฟล์ของตัวเอง (policy profiles_insert_own) แล้วลองใหม่ครั้งเดียว
function sbSaveShop(shop) {
	if (!sbClient) return Promise.resolve({ error: "server", detail: "no Supabase client" });
	var me = getSession();
	return sbCurrentUserId().then(function(uid) {
		if (!uid || !me || me.id !== uid) return { error: "auth", detail: "no Supabase session for " + (me && me.id) };
		var row = sbShopToRow(shop, uid);
		function write(existingId) {
			var query = existingId
				? sbClient.from("shops").update(row).eq("id", existingId).eq("vendor_id", uid)
				: sbClient.from("shops").insert(row);
			return Promise.resolve(query.select("*").single()).then(function(res) {
				if (res.error) return sbShopError(res.error, res.status);
				return { shop: sbShopRowToLocal(res.data) };
			}, function(e) { return sbShopError(e); });
		}
		return Promise.resolve(sbClient.from("shops").select("id, shop_name, menu_name, created_at").eq("vendor_id", uid).order("id")).then(function(existingRes) {
			if (existingRes.error) return sbShopError(existingRes.error, existingRes.status);
			var rows = existingRes.data || [];
			var ids = rows.map(function(r) { return r.id; });
			if (shop.pendingInsert) {
				var dup = rows.filter(function(r) {
					return r.shop_name === row.shop_name && r.menu_name === row.menu_name && Date.now() - new Date(r.created_at).getTime() < 15 * 60 * 1000;
				}).pop();
				if (dup) return write(dup.id); // บันทึกไปแล้วรอบก่อน → อัปเดตแถวนั้นแทนสร้างใหม่
				return write(null);
			}
			return write(ids.indexOf(shop.numId) !== -1 ? shop.numId : ids[0]);
		}, function(e) { return sbShopError(e); }).then(function(result) {
			if (result.error !== "profile_missing") return result;
			return Promise.resolve(sbClient.from("profiles").insert({ id: uid, name: me.name || "นักชิม ChimChim", avatar_text: (me.name || "C").charAt(0).toUpperCase() })).then(function(pr) {
				if (pr.error && pr.error.code !== "23505") return sbShopError(pr.error, pr.status);
				return write(null);
			}, function(e) { return sbShopError(e); });
		});
	}).then(function(result) {
		if (result.error) console.error("[chimchim] save shop failed:", result.error, "—", result.detail);
		return result;
	});
}
// แบบเดิมสำหรับจุดที่ซิงก์เงียบ ๆ (syncShopsWithSupabase) — คืนร้าน หรือ null (เหตุผลถูก log ไว้ใน Console แล้ว)
function sbSaveMyShop(shop) {
	return sbSaveShop(shop).then(function(r) { return r.shop || null; });
}

/* =====================================================================
   โปรไฟล์ (ชื่อ/bio/รูปโปรไฟล์/Food DNA) — sync จริงกับ Supabase ข้ามอุปกรณ์
   ต้องรัน migration "Phase 3" ท้าย supabase/schema.sql ก่อน (เพิ่มคอลัมน์ bio/avatar_url ที่ profiles)
   ไม่งั้น update จะ error เงียบ ๆ (ไม่ทำหน้าเว็บพัง แค่ bio/รูปยังไม่ข้ามเครื่อง จนกว่าจะรัน migration)
   ===================================================================== */
function sbSaveMyProfile(patch) {
	var me = getMe();
	if (!me || !sbClient) return Promise.resolve(null);
	var row = {};
	if (typeof patch.name === "string") row.name = patch.name;
	if (typeof patch.bio === "string") row.bio = patch.bio;
	if (typeof patch.avatar === "string") row.avatar_url = patch.avatar;
	if (patch.foodDNA) row.food_dna = patch.foodDNA;
	if (!Object.keys(row).length) return Promise.resolve(null);
	// เปลี่ยนชื่อ ต้องอัปเดตทั้ง auth user_metadata (ใช้ตอน signup/สร้าง profile ใหม่) และตาราง profiles จริง
	var authUpdate = row.name ? sbClient.auth.updateUser({ data: { name: row.name } }) : Promise.resolve();
	return authUpdate.then(function() {
		return sbClient.from("profiles").update(row).eq("id", me.id);
	}).then(function(res) {
		if (res.error) {
			console.error("[chimchim] sbSaveMyProfile error:", res.error.message);
			return null;
		}
		return true;
	}).catch(function() { return null; });
}
// ดึงโปรไฟล์ (bio/รูป/Food DNA) จาก Supabase มาผสานกับเครื่องนี้ตอนล็อกอิน/เข้าแอป แล้ว re-render ผ่าน onUpdated
function syncMyProfileWithSupabase(onUpdated) {
	var me = getMe();
	if (!me || !sbClient) return;
	sbClient.from("profiles").select("name, bio, avatar_url, food_dna").eq("id", me.id).single().then(function(res) {
		if (res.error || !res.data) return;
		var patch = {};
		if (res.data.name) patch.name = res.data.name;
		if (res.data.bio) patch.bio = res.data.bio;
		if (res.data.avatar_url) patch.avatar = res.data.avatar_url;
		if (res.data.food_dna) patch.foodDNA = res.data.food_dna;
		if (!Object.keys(patch).length) return;
		updateMe(patch);
		if (patch.name) setSession(getMe());
		if (typeof onUpdated === "function") onUpdated();
	}).catch(function() {});
}

/* --- มหาวิทยาลัยของผู้ใช้ทั่วไป — แยก query ต่างหากจาก sbSaveMyProfile/syncMyProfileWithSupabase โดยตั้งใจ
   เพราะคอลัมน์ profiles.university เป็นของใหม่ (SQL Phase 6) ถ้าใครยังไม่ได้รัน SQL อันนั้น query นี้จะ
   error เฉย ๆ (จับด้วย catch) โดยไม่ทำให้การ sync ชื่อ/bio/avatar/food_dna ที่ทำงานอยู่แล้วพังไปด้วย --- */
function sbSaveMyUniversity(university) {
	var me = getMe();
	if (!me || !sbClient || typeof university !== "string") return Promise.resolve(null);
	return sbClient.from("profiles").update({ university: university || null }).eq("id", me.id).then(function(res) {
		return res.error ? null : true;
	}).catch(function() { return null; });
}
function syncMyUniversityWithSupabase(onUpdated) {
	var me = getMe();
	if (!me || !sbClient) return;
	sbClient.from("profiles").select("university").eq("id", me.id).single().then(function(res) {
		if (res.error || !res.data || !res.data.university) return;
		updateMe({ university: res.data.university });
		if (typeof onUpdated === "function") onUpdated();
	}).catch(function() {});
}

/* --- ชื่อผู้ใช้ (@username) — SQL Phase 24 แยก query ต่างหากเหมือนมหาวิทยาลัย ยังไม่รัน SQL ก็ไม่ทำให้ sync อื่นพัง
   บันทึกแบบรอผลจากเซิร์ฟเวอร์ก่อน (ชื่อซ้ำต้องบอกผู้ใช้ทันที ไม่ใช่เก็บในเครื่องแล้วค่อยล้มทีหลัง)
   คืน Promise<{ ok: true } | { error: "taken" | "format" | "unavailable" | "auth" | "network" | "offline" | "server" }> --- */
function sbSaveMyUsername(username) {
	var me = getMe();
	if (!me || !sbClient) return Promise.resolve({ error: "server" });
	return Promise.resolve(sbClient.from("profiles").update({ username: username || null }).eq("id", me.id).select("username").single()).then(function(res) {
		if (!res.error) return { ok: true };
		var code = String(res.error.code || "");
		if (code === "23505") return { error: "taken" };
		if (code === "23514") return { error: "format" };
		if (code === "42703" || code === "PGRST204" || /username/.test(res.error.message || "")) return { error: "unavailable" };
		return { error: sbErrorReason(res.error) };
	}, function(e) { return { error: sbErrorReason(e) }; });
}
function syncMyUsernameWithSupabase(onUpdated) {
	var me = getMe();
	if (!me || !sbClient) return;
	sbClient.from("profiles").select("username").eq("id", me.id).single().then(function(res) {
		if (res.error || !res.data) return;
		if ((res.data.username || "") === (getMe().username || "")) return;
		updateMe({ username: res.data.username || "" });
		if (typeof onUpdated === "function") onUpdated();
	}).catch(function() {});
}
// ชื่อผู้ใช้ของคนอื่น (อ่านได้ทุกคน) — คืน "" ถ้ายังไม่ตั้ง / null ถ้าถามไม่ได้
function sbFetchUsername(userId) {
	if (!sbClient || !/^[0-9a-f-]{36}$/i.test(userId)) return Promise.resolve(null);
	return Promise.resolve(sbClient.from("profiles").select("username").eq("id", userId).single()).then(function(res) {
		return res.error || !res.data ? null : (res.data.username || "");
	}, function() { return null; });
}
// เลเวลสาธารณะ: นับกิจกรรมจริงบนเซิร์ฟเวอร์ (ฟังก์ชัน chimchim_public_xp) — คืน counts หรือ null ถ้ายังไม่รัน SQL / ถามไม่ได้
function sbFetchPublicXp(userId) {
	if (!sbClient || !/^[0-9a-f-]{36}$/i.test(userId)) return Promise.resolve(null);
	return Promise.resolve(sbClient.rpc("chimchim_public_xp", { uid: userId })).then(function(res) {
		return res.error || !res.data ? null : res.data;
	}, function() { return null; });
}

// XP ของฉันแบบแยกหมวด + เลเวล + ฉายาที่เลือก (SQL Phase 29) — null ถ้าถามไม่ได้
function sbMyXp() {
	if (!sbClient || !getSession()) return Promise.resolve(null);
	return Promise.resolve(sbClient.rpc("chimchim_my_xp")).then(function(res) {
		return res.error || !res.data || typeof res.data.xp !== "number" ? null : res.data;
	}, function() { return null; });
}
// เลือกฉายา (level = null → อัตโนมัติตามเลเวล) — { status: ok | locked | auth, titleLevel }
function sbSetTitle(level) {
	if (!sbClient || !getSession()) return Promise.resolve(null);
	return Promise.resolve(sbClient.rpc("chimchim_set_title", { p_level: level })).then(function(res) {
		return res.error || !res.data ? null : res.data;
	}, function() { return null; });
}
// ไข่สุ่มร้านบางทีออกสกิน (SQL Phase 29) — { status: skin | none | limit | auth, skin }
function sbEggSkinRoll() {
	if (!sbClient || !getSession()) return Promise.resolve(null);
	return Promise.resolve(sbClient.rpc("chimchim_egg_skin_roll")).then(function(res) {
		return res.error || !res.data ? null : res.data;
	}, function() { return null; });
}

/* =====================================================================
   รีวิวร้าน — ผลักขึ้นทันทีตอนส่ง + ดึงของคนอื่นมาผสานตอนเปิดดูร้าน (ดู mergeRemoteReviewsIntoLocal ใน core.js)
   ===================================================================== */
function sbReviewRowToLocal(row) {
	return { remoteId: row.id, taste: row.taste, atmosphere: row.atmosphere, service: row.service, text: row.text || "", author: row.author_name, userId: row.user_id, date: row.created_at, images: row.images || [] };
}
// คืน { saved } เมื่อสำเร็จ หรือ { error } — "images_column" = ยังไม่ได้รัน SQL Phase 6 (คอลัมน์ reviews.images)
// "images_limit" = เกิน CHECK ฝั่งฐานข้อมูล (Phase 11: ไม่เกิน 10 รูป) / "server" = อื่น ๆ (เน็ต, RLS ฯลฯ)
function sbReviewError(err) {
	var msg = (err && (err.message || err.details)) || "";
	console.error("[chimchim] review save error:", msg);
	if (/reviews_images_(limit|size)|check constraint/i.test(msg)) return "images_limit";
	if (/images/i.test(msg) && /column|schema cache/i.test(msg)) return "images_column";
	return sbErrorReason(err);
}
function sbSubmitReview(shopId, review) {
	if (!sbClient) return Promise.resolve(null);
	var row = {
		shop_id: shopId,
		user_id: review.userId || null,
		author_name: review.author,
		taste: review.taste,
		atmosphere: review.atmosphere,
		service: review.service,
		text: review.text || ""
	};
	// ใส่รูปไปในแถวเดียวกับรีวิวเลย (insert ครั้งเดียว ได้ทั้งหมดหรือไม่ได้เลย) — เดิมแยก update ทีหลัง
	// ซึ่งพังเงียบ ๆ ได้ (เช่น รีวิวแบบไม่ล็อกอินไม่มีสิทธิ์ update) ทำให้รีวิวขึ้นแต่รูปหาย
	// รีวิวไม่มีรูปไม่ส่งช่อง images เลย จึงยังใช้ได้แม้ยังไม่ได้รัน SQL Phase 6
	if (review.images && review.images.length) row.images = review.images.slice(0, CHIMCHIM_MAX_IMAGES);
	return Promise.resolve(sbClient.from("reviews").insert(row).select().single()).then(function(res) {
		if (res.error) return { error: sbReviewError(res.error) };
		var saved = sbReviewRowToLocal(res.data);
		// ตรวจซ้ำว่าเซิร์ฟเวอร์เก็บรูปครบทุกรูปจริง
		if (row.images && (saved.images || []).length !== row.images.length) return { error: "server" };
		return { saved: saved };
	}).catch(function(e) { return { error: sbReviewError(e) }; });
}
// แก้ไขรีวิวที่เคย sync ขึ้น Supabase แล้วเท่านั้น (ต้องมี remoteId จริง) ต้องรัน migration "Phase 4"
// (reviews_update_own policy) ก่อน — คืน { ok } หรือ { error }
// RLS ที่ไม่ให้แก้จะไม่ error แต่แก้ได้ 0 แถว → เช็คจากแถวที่ได้กลับมาด้วย
function sbUpdateReview(remoteId, patch) {
	if (!sbClient) return Promise.resolve(null);
	var row = {};
	if (typeof patch.taste === "number") row.taste = patch.taste;
	if (typeof patch.atmosphere === "number") row.atmosphere = patch.atmosphere;
	if (typeof patch.service === "number") row.service = patch.service;
	if (typeof patch.text === "string") row.text = patch.text;
	if (Array.isArray(patch.images)) row.images = patch.images.slice(0, CHIMCHIM_MAX_IMAGES);
	if (!Object.keys(row).length) return Promise.resolve({ ok: true });
	return Promise.resolve(sbClient.from("reviews").update(row).eq("id", remoteId).select()).then(function(res) {
		if (res.error) return { error: sbReviewError(res.error) };
		if (!res.data || !res.data.length) return { error: "server" };
		return { ok: true };
	}).catch(function(e) { return { error: sbReviewError(e) }; });
}
function sbDeleteReview(remoteId) {
	if (!sbClient) return Promise.resolve(null);
	return Promise.resolve(sbClient.from("reviews").delete().eq("id", remoteId)).catch(function() {});
}
function sbDeleteMyShop(numId) {
	if (!sbClient) return Promise.resolve(null);
	return Promise.resolve(sbClient.from("shops").delete().eq("id", numId)).catch(function() {});
}
// จุดเรียกหลัก — เรียกตอนเปิดหน้าร้าน (restaurant.html) เพื่อดึงรีวิวจริงของทุกคนมาผสานกับในเครื่องนี้
function syncReviewsWithSupabase(shopId, onUpdated) {
	if (!sbClient) return;
	sbClient.from("reviews").select("*").eq("shop_id", shopId).order("created_at", { ascending: false }).then(function(res) {
		if (res.error || !res.data || !res.data.length) return;
		mergeRemoteReviewsIntoLocal(shopId, res.data.map(sbReviewRowToLocal));
		if (typeof onUpdated === "function") onUpdated();
	}).catch(function() {});
}

/* =====================================================================
   ไลก์ร้าน/โพสต์ + ติดตามร้าน/คน — ผลักทันทีตอนกด (insert/delete จริง ไม่ใช่ mockup)
   แล้วดึงของตัวเองจาก Supabase มา union กับเครื่องนี้ตอนล็อกอิน/เข้าแอป กันหายตอนเปลี่ยนเครื่อง
   พร้อม "ย้อนผลัก" ของที่มีอยู่แล้วแค่ในเครื่องนี้ (ทำไว้ก่อนมี sync/ทำตอนออฟไลน์) ขึ้น Supabase ให้ครบ
   ===================================================================== */
/* =====================================================================
   คิวรอส่ง (ไลก์/ติดตาม) — กดแล้ว "ติดจริง" เสมอ
   เดิม: กดแล้วส่งขึ้น Supabase แบบไม่สนผล ถ้าส่งไม่ผ่าน (ร้านยังไม่มีในตาราง shops / ไม่ได้ล็อกอิน Supabase / เน็ตหลุด)
   พอเปิดหน้าใหม่ sync จะเอาของจากเซิร์ฟเวอร์ (ที่ไม่มีรายการนั้น) มาเขียนทับในเครื่อง → ที่เพิ่งกดหายไปเฉย ๆ
   ตอนนี้: ทุกการกดจดลงคิวก่อน ส่งสำเร็จค่อยลบออก ไม่สำเร็จเก็บไว้ส่งซ้ำตอน sync รอบถัดไป
   และตอนรวมกับของจากเซิร์ฟเวอร์ "สิ่งที่ค้างในคิวชนะเสมอ" — ผู้ใช้ไม่มีทางเห็นสิ่งที่ตัวเองกดหายไป
   kind: "likeShop" | "likePost" | "follow:shop" | "follow:profile"
   ===================================================================== */
var CHIMCHIM_PENDING_SOCIAL_KEY = "chimchim_pending_social_v1";
function sbPendingList() {
	try {
		return JSON.parse(localStorage.getItem(CHIMCHIM_PENDING_SOCIAL_KEY)) || [];
	} catch (e) {
		return [];
	}
}
function sbPendingSave(list) {
	localStorage.setItem(CHIMCHIM_PENDING_SOCIAL_KEY, JSON.stringify(list));
}
function sbSameItem(x, kind, id) {
	return x.kind === kind && String(x.id) === String(id);
}
function sbMarkPending(kind, id, on) {
	var list = sbPendingList().filter(function(x) { return !sbSameItem(x, kind, id); });
	list.push({ kind: kind, id: id, on: !!on });
	sbPendingSave(list);
}
function sbClearPending(kind, id, on) {
	sbPendingSave(sbPendingList().filter(function(x) { return !(sbSameItem(x, kind, id) && x.on === !!on); }));
}
// true = กดไว้แต่ยังส่งไม่ขึ้น / false = เลิกกดไว้แต่ยังส่งไม่ขึ้น / undefined = ไม่มีค้าง
function sbPendingState(kind, id) {
	var hit = sbPendingList().filter(function(x) { return sbSameItem(x, kind, id); })[0];
	return hit ? hit.on : undefined;
}
// ส่งจริง + จัดการคิว: สำเร็จ (หรือมีอยู่แล้ว 23505) → ลบออกจากคิว / ไม่สำเร็จ → ค้างไว้ส่งซ้ำ คืน Promise<boolean>
function sbRunSocialWrite(kind, id, on, makeQuery) {
	sbMarkPending(kind, id, on);
	var me = getMe();
	if (!me || !sbClient) return Promise.resolve(false);
	return Promise.resolve(makeQuery(me)).then(function(res) {
		var ok = !res.error || res.error.code === "23505";
		if (ok) sbClearPending(kind, id, on);
		else console.warn("[chimchim] ส่ง " + kind + " ไม่สำเร็จ จะลองใหม่ภายหลัง:", res.error.message);
		return ok;
	}).catch(function() { return false; });
}
function sbSetShopLike(shopId, liked) {
	return sbRunSocialWrite("likeShop", shopId, liked, function(me) {
		return liked
			? sbClient.from("likes_shops").insert({ user_id: me.id, shop_id: shopId })
			: sbClient.from("likes_shops").delete().eq("user_id", me.id).eq("shop_id", shopId);
	});
}
// บันทึกร้านไว้ดูทีหลัง — ตาราง saved_shops เป็นของใหม่ (SQL Phase 6) .catch() กันพังถ้ายังไม่ได้รัน SQL
function sbSetShopSave(shopId, saved) {
	var me = getMe();
	if (!me || !sbClient) return Promise.resolve();
	var query = saved
		? sbClient.from("saved_shops").insert({ user_id: me.id, shop_id: shopId })
		: sbClient.from("saved_shops").delete().eq("user_id", me.id).eq("shop_id", shopId);
	return Promise.resolve(query).catch(function() {});
}
// ดึงร้านที่บันทึกไว้จาก Supabase มาผสานกับของเครื่องนี้ (รวมกัน ไม่ใช่แทนที่ กันของที่เพิ่งกดไว้ offline หาย)
function syncSavedShopsWithSupabase(onUpdated) {
	var me = getMe();
	if (!me || !sbClient) return;
	sbClient.from("saved_shops").select("shop_id").eq("user_id", me.id).then(function(res) {
		if (res.error || !res.data) return;
		var remote = res.data.map(function(r) { return r.shop_id; });
		var local = getSavedShops();
		var merged = local.slice();
		remote.forEach(function(id) { if (merged.indexOf(id) === -1) merged.push(id); });
		localStorage.setItem(CHIMCHIM_SAVES_KEY, JSON.stringify(merged));
		if (typeof onUpdated === "function") onUpdated();
	}).catch(function() {});
}
// บันทึกโพสต์ — ตาราง saved_posts เก็บด้วย post_key (id โพสต์จริงเป็นข้อความ หรือ "bu-…-postN") ต้องรัน SQL Phase 12
function sbSetPostSave(postId, saved) {
	var me = getMe();
	var key = String(postId);
	if (!me || !sbClient || !(/^\d+$/.test(key) || sbIsSeedPostId(key))) return Promise.resolve();
	var query = saved
		? sbClient.from("saved_posts").insert({ user_id: me.id, post_key: key })
		: sbClient.from("saved_posts").delete().eq("user_id", me.id).eq("post_key", key);
	return Promise.resolve(query).catch(function() {});
}
// ผสานโพสต์ที่บันทึกไว้จาก Supabase (บันทึกจากเครื่องอื่น) แบบรวมกัน ไม่แทนที่ — เหมือน syncSavedShopsWithSupabase
function syncSavedPostsWithSupabase(onUpdated) {
	var me = getMe();
	if (!me || !sbClient) return;
	Promise.resolve(sbClient.from("saved_posts").select("post_key").eq("user_id", me.id)).then(function(res) {
		if (res.error || !res.data) return;
		var merged = getSavedPosts();
		res.data.forEach(function(r) { if (merged.indexOf(String(r.post_key)) === -1) merged.push(String(r.post_key)); });
		localStorage.setItem(CHIMCHIM_SAVED_POSTS_KEY, JSON.stringify(merged));
		if (typeof onUpdated === "function") onUpdated();
	}).catch(function() {});
}
/* --- โพสต์มี 2 แบบ: โพสต์จริงในตาราง posts (id ตัวเลข) กับโพสต์ตัวอย่างของร้านตั้งต้นในระบบ ที่ฝังอยู่ในโค้ด
   (id แบบ "bu-yammamuang-post0" ไม่มีแถวในตาราง posts) — เดิมไลก์/คอมเมนต์ของโพสต์แบบหลังไม่เคยขึ้น Supabase เลย
   คนอื่นเลยไม่เห็น ตอนนี้แบบหลังเก็บด้วย post_key (ต้องรัน SQL Phase 9 ใน schema.sql ก่อน) --- */
function sbIsSeedPostId(id) {
	// id ร้านตั้งต้นเป็นตัวอักษร เช่น "bu-yammamuang-post0" / "bu-kinteaw-banmae-post1"
	return /^bu-[a-z0-9-]+-post\d+$/.test(String(id));
}
function sbSplitPostIds(ids) {
	var numeric = [];
	var keys = [];
	ids.forEach(function(id) {
		var s = String(id);
		if (/^\d+$/.test(s)) numeric.push(parseInt(s, 10));
		else if (sbIsSeedPostId(s)) keys.push(s);
	});
	return { numeric: numeric, keys: keys };
}
function sbSetPostLike(postId, liked) {
	// โพสต์ใหม่ที่ยังไม่ได้ id จริง ("post123…") ยังไม่มีแถวให้ผูก — เก็บไว้ในเครื่องก่อน
	if (!sbIsSeedPostId(postId) && !/^\d+$/.test(String(postId))) return Promise.resolve(false);
	return sbRunSocialWrite("likePost", String(postId), liked, function(me) {
		if (sbIsSeedPostId(postId)) {
			return liked
				? sbClient.from("likes_seed_posts").insert({ user_id: me.id, post_key: String(postId) })
				: sbClient.from("likes_seed_posts").delete().eq("user_id", me.id).eq("post_key", String(postId));
		}
		var numericId = parseInt(postId, 10);
		return liked
			? sbClient.from("likes_posts").insert({ user_id: me.id, post_id: numericId })
			: sbClient.from("likes_posts").delete().eq("user_id", me.id).eq("post_id", numericId);
	});
}
function sbSetFollow(targetType, targetId, following) {
	return sbRunSocialWrite("follow:" + targetType, targetId, following, function(me) {
		return following
			? sbClient.from("follows").insert({ follower_id: me.id, target_type: targetType, target_id: String(targetId) })
			: sbClient.from("follows").delete().eq("follower_id", me.id).eq("target_type", targetType).eq("target_id", String(targetId));
	});
}
// นับแถวแบบไม่ดึงข้อมูลจริง (head + count exact) — ใช้นับผู้ติดตาม/กำลังติดตาม/รีวิว คืน Promise<number|null>
function sbCountRows(table, eqs) {
	if (!sbClient) return Promise.resolve(null);
	var q = sbClient.from(table).select("*", { count: "exact", head: true });
	Object.keys(eqs).forEach(function(k) { q = q.eq(k, eqs[k]); });
	return Promise.resolve(q).then(function(res) {
		return res.error ? null : (res.count || 0);
	}).catch(function() { return null; });
}
// ส่งของที่ค้างในคิวซ้ำทั้งหมด (เรียกก่อนดึงของจริงจากเซิร์ฟเวอร์ทุกครั้ง)
function sbFlushPendingSocial() {
	return Promise.all(sbPendingList().map(function(x) {
		if (x.kind === "likeShop") return sbSetShopLike(x.id, x.on);
		if (x.kind === "likePost") return sbSetPostLike(x.id, x.on);
		if (x.kind.indexOf("follow:") === 0) return sbSetFollow(x.kind.slice(7), x.id, x.on);
		return null;
	}));
}
// รวมของจากเซิร์ฟเวอร์กับคิวที่ยังค้าง: ค้างว่า "กด" → ต้องมี / ค้างว่า "เลิกกด" → ต้องไม่มี (คิวชนะเสมอ)
function sbApplyPending(kind, remoteIds, normalize) {
	var set = [];
	remoteIds.forEach(function(id) {
		var v = normalize(id);
		if (set.indexOf(v) === -1) set.push(v);
	});
	sbPendingList().forEach(function(x) {
		if (x.kind !== kind) return;
		var v = normalize(x.id);
		var i = set.indexOf(v);
		if (x.on && i === -1) set.push(v);
		if (!x.on && i !== -1) set.splice(i, 1);
	});
	return set;
}
// ครั้งแรกที่เคย sync ในเครื่องนี้เท่านั้น (ยังไม่เคย backfill): เอาไลก์/ติดตามเดิมที่ทำไว้ก่อนมีระบบ sync
// (ยุค localStorage ล้วน ๆ) ผลักขึ้น Supabase ให้ครบก่อน แล้ว union เข้ากับของจริง — ครั้งต่อ ๆ ไปหลังจากนั้น
// ให้ "แทนที่ทั้งชุด" ด้วยของจริงจาก Supabase ตรง ๆ เลย เพราะทุกครั้งที่กด/เลิกกดหลังจากนี้ push ขึ้นจริงทันทีอยู่แล้ว
// (ถ้ายัง union ตลอดไป การเลิกไลก์/เลิกติดตามจากเครื่องอื่นจะไม่มีวันหายไปจากเครื่องนี้ แถมจะถูกผลักกลับขึ้นไปซ้ำอีกด้วย)
var CHIMCHIM_LIKES_FOLLOWS_BACKFILLED_KEY = "chimchim_likes_follows_backfilled_v1";
var CHIMCHIM_SEED_LIKES_BACKFILLED_KEY = "chimchim_seed_post_likes_backfilled_v1";
function syncLikesAndFollowsWithSupabase(onUpdated) {
	var me = getMe();
	if (!me || !sbClient) return;
	var isFirstBackfill = !localStorage.getItem(CHIMCHIM_LIKES_FOLLOWS_BACKFILLED_KEY);
	var asInt = function(v) { return parseInt(v, 10); };
	var asStr = function(v) { return String(v); };

	// ครั้งแรกของเครื่องนี้: ของที่เคยกดไว้ก่อนมีระบบ sync ใส่คิวให้หมด (ซ้ำกับที่มีอยู่แล้วไม่เป็นไร นับว่าสำเร็จ)
	if (isFirstBackfill) {
		getLikedShops().forEach(function(id) { if (sbPendingState("likeShop", id) === undefined) sbMarkPending("likeShop", id, true); });
		getLikedPosts().forEach(function(id) { if (sbPendingState("likePost", id) === undefined) sbMarkPending("likePost", id, true); });
		getFollowedShops().forEach(function(id) { if (sbPendingState("follow:shop", id) === undefined) sbMarkPending("follow:shop", id, true); });
		getFollowedUsers().forEach(function(id) { if (sbPendingState("follow:profile", id) === undefined) sbMarkPending("follow:profile", id, true); });
	}
	// ไลก์โพสต์ตัวอย่างของร้านที่กดไว้ตอนตาราง likes_seed_posts ยังไม่มี (ก่อนรัน SQL Phase 9) → ใส่คิวครั้งเดียว
	if (!localStorage.getItem(CHIMCHIM_SEED_LIKES_BACKFILLED_KEY)) {
		getLikedPosts().filter(sbIsSeedPostId).forEach(function(id) {
			if (sbPendingState("likePost", id) === undefined) sbMarkPending("likePost", id, true);
		});
		localStorage.setItem(CHIMCHIM_SEED_LIKES_BACKFILLED_KEY, "1");
	}

	sbFlushPendingSocial().then(function() {
		return Promise.all([
			Promise.resolve(sbClient.from("likes_shops").select("shop_id").eq("user_id", me.id)).catch(function(e) { return { error: e }; }),
			Promise.resolve(sbClient.from("likes_posts").select("post_id").eq("user_id", me.id)).catch(function(e) { return { error: e }; }),
			Promise.resolve(sbClient.from("likes_seed_posts").select("post_key").eq("user_id", me.id)).catch(function(e) { return { error: e }; }),
			Promise.resolve(sbClient.from("follows").select("target_type, target_id").eq("follower_id", me.id)).catch(function(e) { return { error: e }; })
		]);
	}).then(function(r) {
		var shopRes = r[0], postRes = r[1], seedRes = r[2], followRes = r[3];
		// อ่านจากเซิร์ฟเวอร์ไม่ได้ → ไม่แตะของในเครื่องเลย (เดิมเขียนทับด้วยค่าว่าง = ล้างทุกอย่างที่เคยกด)
		if (!shopRes.error) {
			localStorage.setItem(CHIMCHIM_LIKES_KEY, JSON.stringify(
				sbApplyPending("likeShop", (shopRes.data || []).map(function(x) { return x.shop_id; }), asInt)));
		}
		var local = getLikedPosts().map(asStr);
		var numericPart = !postRes.error
			? sbApplyPending("likePost", (postRes.data || []).map(function(x) { return x.post_id; }), asStr).filter(function(id) { return !sbIsSeedPostId(id); })
			: local.filter(function(id) { return !sbIsSeedPostId(id); });
		var seedPart = !seedRes.error
			? sbApplyPending("likePost", (seedRes.data || []).map(function(x) { return x.post_key; }), asStr).filter(sbIsSeedPostId)
			: local.filter(sbIsSeedPostId);
		// ไลก์โพสต์ใหม่ที่ยังไม่ได้ id จริง ("post123…") ไม่อยู่บนเซิร์ฟเวอร์แน่ ๆ — เก็บไว้ตามเดิม
		var tempPart = local.filter(function(id) { return !sbIsSeedPostId(id) && !/^\d+$/.test(id); });
		localStorage.setItem(CHIMCHIM_POST_LIKES_KEY, JSON.stringify(numericPart.concat(seedPart).concat(tempPart)));
		if (!followRes.error) {
			var rows = followRes.data || [];
			localStorage.setItem(CHIMCHIM_FOLLOWS_KEY, JSON.stringify(sbApplyPending("follow:shop",
				rows.filter(function(x) { return x.target_type === "shop"; }).map(function(x) { return x.target_id; }), asInt)));
			localStorage.setItem(CHIMCHIM_FOLLOWED_USERS_KEY, JSON.stringify(sbApplyPending("follow:profile",
				rows.filter(function(x) { return x.target_type === "profile"; }).map(function(x) { return x.target_id; }), asStr)));
		}
		if (isFirstBackfill) localStorage.setItem(CHIMCHIM_LIKES_FOLLOWS_BACKFILLED_KEY, "1");
		if (typeof onUpdated === "function") onUpdated();
	}).catch(function() {});
}
// นับไลก์จริงของร้าน/โพสต์หลายรายการพร้อมกันในคำขอเดียว (ใช้ตอน render การ์ดหลายใบพร้อมกัน) คืน Promise<{id: count}>
function sbFetchShopLikeCounts(shopIds) {
	if (!sbClient || !shopIds.length) return Promise.resolve({});
	return sbClient.from("likes_shops").select("shop_id").in("shop_id", shopIds).then(function(res) {
		var counts = {};
		(res.data || []).forEach(function(r) { counts[r.shop_id] = (counts[r.shop_id] || 0) + 1; });
		return counts;
	}).catch(function() { return {}; });
}
function sbFetchPostLikeCounts(postIds) {
	var split = sbSplitPostIds(postIds);
	if (!sbClient || (!split.numeric.length && !split.keys.length)) return Promise.resolve({});
	var counts = {};
	var jobs = [];
	if (split.numeric.length) {
		jobs.push(Promise.resolve(sbClient.from("likes_posts").select("post_id").in("post_id", split.numeric)).then(function(res) {
			(res.data || []).forEach(function(r) { counts[r.post_id] = (counts[r.post_id] || 0) + 1; });
		}).catch(function() {}));
	}
	if (split.keys.length) {
		jobs.push(Promise.resolve(sbClient.from("likes_seed_posts").select("post_key").in("post_key", split.keys)).then(function(res) {
			if (res.error) return;
			// ดึงสำเร็จ → โพสต์ที่ไม่มีแถวเลย = 0 ไลก์จริง (ถ้าตารางยังไม่มี จะไม่ใส่ค่า ใช้ยอดในเครื่องต่อ)
			split.keys.forEach(function(k) { counts[k] = 0; });
			(res.data || []).forEach(function(r) { counts[r.post_key] = (counts[r.post_key] || 0) + 1; });
		}).catch(function() {}));
	}
	return Promise.all(jobs).then(function() { return counts; });
}
// สรุปคอมเมนต์หลายโพสต์พร้อมกัน: จำนวน + 2 คอมเมนต์ล่าสุด (โชว์ใต้โพสต์ในฟีดให้เห็นเลยโดยไม่ต้องกดเปิด)
// คืน Promise<{ postId: { count, latest: [{ author, text }] } }> — โพสต์ที่ดึงไม่ได้จะไม่มีใน object
function sbFetchCommentSummaries(postIds) {
	var split = sbSplitPostIds(postIds);
	if (!sbClient || (!split.numeric.length && !split.keys.length)) return Promise.resolve({});
	var out = {};
	function collect(rows, keyOf, ids) {
		ids.forEach(function(id) { out[String(id)] = { count: 0, latest: [] }; });
		rows.forEach(function(r) {
			var k = String(keyOf(r));
			if (!out[k]) out[k] = { count: 0, latest: [] };
			out[k].count++;
			if (out[k].latest.length < 2) {
				out[k].latest.push({ author: (r.profiles && r.profiles.name) || t("common.chimchimFoodie"), text: r.text });
			}
		});
	}
	// "*" = ได้ is_hidden มาด้วยถ้ามีคอลัมน์ (SQL Phase 10) — ถ้ายังไม่มีก็ไม่ error แค่ไม่มีฟิลด์นั้น
	var cols = "*, profiles!author_id(name)";
	var jobs = [];
	if (split.numeric.length) {
		jobs.push(Promise.resolve(sbClient.from("comments").select(cols).in("post_id", split.numeric).order("created_at", { ascending: false }).limit(500)).then(function(res) {
			if (!res.error) collect((res.data || []).filter(function(r) { return r.is_hidden !== true; }), function(r) { return r.post_id; }, split.numeric);
		}).catch(function() {}));
	}
	if (split.keys.length) {
		jobs.push(Promise.resolve(sbClient.from("comments").select(cols).in("post_key", split.keys).order("created_at", { ascending: false }).limit(500)).then(function(res) {
			if (!res.error) collect((res.data || []).filter(function(r) { return r.is_hidden !== true; }), function(r) { return r.post_key; }, split.keys);
		}).catch(function() {}));
	}
	return Promise.all(jobs).then(function() { return out; });
}
/* --- ส่งคอมเมนต์ที่เพิ่งรายงานให้ AI ตรวจ (server.js /api/moderate-comment) ผิดจริง → เซิร์ฟเวอร์ซ่อนให้ทุกเครื่อง
   คืน Promise<{ checked, hidden, explanation } | null> (null = เรียกไม่ได้ / เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า) --- */
// เซิร์ฟเวอร์ AI (server.js) — deploy แยกจากตัวเว็บ ถ้า URL บน Render ไม่ใช่ตัวนี้ให้แก้ตรงนี้ที่เดียว
var CHIMCHIM_AI_SERVER = (location.hostname === "localhost" || location.hostname === "127.0.0.1")
	? "http://localhost:8787"
	: "https://chimchim.onrender.com";
var CHIMCHIM_AI_MODERATE_URL = CHIMCHIM_AI_SERVER + "/api/moderate-comment";
function sbRequestCommentModeration(remoteCommentId) {
	if (!remoteCommentId) return Promise.resolve(null);
	return fetch(CHIMCHIM_AI_MODERATE_URL, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ commentId: remoteCommentId })
	}).then(function(res) {
		return res.json().catch(function() { return null; });
	}).catch(function() { return null; });
}
/* --- Token สำหรับช่อง Prompt บนหน้าสุ่มร้าน (SQL Phase 20) — หักที่เซิร์ฟเวอร์เท่านั้น หน้าเว็บแค่อ่านยอด --- */
// คืน Promise<{ left, daily } | null> (null = ยังไม่ล็อกอิน / ยังไม่ได้รัน SQL / เน็ตหลุด)
function sbPromptTokensLeft() {
	if (!sbClient || !getSession()) return Promise.resolve(null);
	return Promise.resolve(sbClient.rpc("chimchim_prompt_tokens_left")).then(function(res) {
		if (res.error || !res.data || typeof res.data.left !== "number") return null;
		return res.data;
	}).catch(function() { return null; });
}
// กระเป๋า Token (SQL Phase 26) — เช็กอินวันนี้ / สถานะกระเป๋า คืน Promise<object | null> ไม่ throw
function sbDailyCheckin() {
	if (!sbClient || !getSession()) return Promise.resolve(null);
	return Promise.resolve(sbClient.rpc("chimchim_daily_checkin")).then(function(res) {
		return res.error || !res.data ? null : res.data;
	}).catch(function() { return null; });
}
// สาเหตุที่ถามสถานะไม่สำเร็จครั้งล่าสุด: "auth" = เซสชัน Supabase หมด/ไม่ได้ล็อกอินจริง · "server" = เน็ต/เซิร์ฟเวอร์
var sbTokenStatusError = null;
function sbTokenStatus() {
	if (!sbClient || !getSession()) { sbTokenStatusError = "auth"; return Promise.resolve(null); }
	return Promise.resolve(sbClient.rpc("chimchim_token_status")).then(function(res) {
		if (res.error || !res.data || typeof res.data.balance !== "number") {
			var e = res.error || {};
			sbTokenStatusError = e.code === "42501" || res.status === 401 || res.status === 403 ? "auth" : "server";
			return null;
		}
		sbTokenStatusError = null;
		return res.data;
	}).catch(function() { sbTokenStatusError = "server"; return null; });
}
// ร้านสกินไข่ (SQL Phase 28) — ทุกอย่างผ่านฟังก์ชันในฐานข้อมูล คืน null ถ้าถามไม่ได้ (ยังไม่ล็อกอิน/ยังไม่รัน SQL/เน็ตหลุด)
function sbSkinRpc(name, args) {
	if (!sbClient || !getSession()) return Promise.resolve(null);
	return Promise.resolve(sbClient.rpc(name, args || {})).then(function(res) {
		return res.error || !res.data ? null : res.data;
	}).catch(function() { return null; });
}
// { skins: [{ id, nameTh, nameEn, rarity, price, image, fx, owned, source }], equipped, balance }
function sbSkinState() { return sbSkinRpc("chimchim_skin_state"); }
// { status: bought | owned | poor | none | auth, skin, price, balance }
function sbBuySkin(id) { return sbSkinRpc("chimchim_buy_skin", { p_skin: id }); }
// id = null → ถอดสกิน · { status: ok | notOwned | auth, equipped }
function sbEquipSkin(id) { return sbSkinRpc("chimchim_equip_skin", { p_skin: id }); }
// รางวัลลุ้นดาว (SQL Phase 27) — รางวัลไดอารี่ช่วงวันที่ from–to (YYYY-MM-DD)
// คืน { "YYYY-MM-DD": { id, kind: coin|chest, source, day, stars, tapsLeft, opened, reward } } หรือ null ถ้าถามไม่ได้
function sbBoxRow(r) {
	return { id: r.id, kind: r.kind, source: r.source, day: r.day, stars: r.stars, tapsLeft: r.taps_left, opened: !!r.opened, reward: r.reward };
}
function sbDiaryBoxes(from, to) {
	if (!sbClient || !getSession()) return Promise.resolve(null);
	return Promise.resolve(sbClient.from("prize_boxes").select("id, kind, source, day, stars, taps_left, opened, reward")
		.eq("source", "diary").gte("day", from).lte("day", to)).then(function(res) {
		if (res.error || !Array.isArray(res.data)) return null;
		var map = {};
		res.data.forEach(function(r) { map[r.day] = sbBoxRow(r); });
		return map;
	}).catch(function() { return null; });
}
// สแกนคิวอาร์ร้าน → รางวัลไดอารี่ของวันนี้ (SQL Phase 30) — คืน { status, day, granted } หรือ null (ยังไม่รัน SQL/ออฟไลน์)
function sbQrCheckin(shopId) {
	if (!sbClient || !getSession()) return Promise.resolve(null);
	return Promise.resolve(sbClient.rpc("chimchim_qr_checkin", { p_shop_id: Number(shopId) })).then(function(res) {
		return res.error || !res.data ? null : res.data;
	}).catch(function() { return null; });
}
// วันหีบของไดอารี่ในช่วง from–to (ฐานข้อมูลสุ่มสัปดาห์ละ 2 วัน) — คืน ["YYYY-MM-DD", ...] หรือ null
function sbDiaryChestDays(from, to) {
	if (!sbClient || !getSession()) return Promise.resolve(null);
	return Promise.resolve(sbClient.rpc("chimchim_diary_chest_days", { p_from: from, p_to: to })).then(function(res) {
		return res.error || !Array.isArray(res.data) ? null : res.data;
	}).catch(function() { return null; });
}
// แตะรางวัล 1 ครั้ง — ฐานข้อมูลสุ่มอัปดาวเอง คืน { status, id, kind, source, day, stars, tapsLeft, upgraded, reward, balance } หรือ null
function sbBoxTap(id) {
	if (!sbClient || !getSession()) return Promise.resolve(null);
	return Promise.resolve(sbClient.rpc("chimchim_box_tap", { p_id: id })).then(function(res) {
		return res.error || !res.data || !res.data.status ? null : res.data;
	}).catch(function() { return null; });
}
// ส่ง Prompt ให้เซิร์ฟเวอร์แปลงเป็นเงื่อนไข — requestId เดิม = ไม่หักซ้ำ (เซิร์ฟเวอร์ตอบผลเดิม)
// คืน Promise<{ filters, left, empty?, refunded? } | { error, left?, refunded? }> ไม่ throw
function sbPromptFilters(prompt, requestId, vocab) {
	if (!sbClient) return Promise.resolve({ error: "auth" });
	return Promise.resolve(sbClient.auth.getSession()).then(function(res) {
		var token = res && res.data && res.data.session ? res.data.session.access_token : null;
		if (!token) return { error: "auth" };
		return fetch(CHIMCHIM_AI_SERVER + "/api/prompt-filters", {
			method: "POST",
			headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
			body: JSON.stringify({ prompt: prompt, requestId: requestId, vocab: vocab })
		}).then(function(r) {
			return r.json().catch(function() { return {}; }).then(function(data) {
				if (r.ok && data && data.filters) return data;
				if (r.status === 429) return { error: "too_many_requests" };
				return { error: (data && data.error) || "server", left: data && data.left, refunded: data && data.refunded };
			});
		}, function() {
			return { error: "network" };
		});
	}).catch(function() { return { error: "network" }; });
}
function sbFetchCommentCounts(postIds) {
	return sbFetchCommentSummaries(postIds).then(function(sum) {
		var counts = {};
		Object.keys(sum).forEach(function(k) { counts[k] = sum[k].count; });
		return counts;
	});
}

/* =====================================================================
   รูปโพสต์/รีวิว → Supabase Storage (bucket "chimchim-images" สร้างด้วย SQL Phase 16)
   เดิมรูปทุกรูปเป็น base64 ยัดในแถว posts/reviews แล้วถูกดึงมาเก็บใน localStorage ของทุกเครื่องที่เปิดฟีด
   จนเครื่องเต็ม (ดู savePostsLocal ใน core.js) — ตอนนี้อัปไฟล์จริงขึ้น Storage แล้วเก็บแค่ URL ในแถว
   ไฟล์อยู่ในโฟลเดอร์ของเจ้าของเท่านั้น: <user id>/posts/... หรือ <user id>/reviews/... (Storage RLS บังคับซ้ำ)
   ===================================================================== */
var CHIMCHIM_IMAGE_BUCKET = "chimchim-images";
var CHIMCHIM_UPLOAD_TIMEOUT_MS = 60000;
var CHIMCHIM_UPLOAD_PARALLEL = 3;
// ยังไม่ได้รัน SQL Phase 16 (ไม่มี bucket) → ส่งรูปแบบ data URL ในแถวเหมือนระบบเดิมไปก่อน โพสต์ยังใช้งานได้
var sbImageBucketMissing = false;

// แปลง error จาก Supabase/เครือข่าย เป็นเหตุผลที่บอกผู้ใช้ได้ตรง ๆ
// "offline" / "network" / "auth" (เซสชันหมด/ไม่มีสิทธิ์) / "images_limit" / "server"
function sbErrorReason(err) {
	var msg = String((err && (err.message || err.error_description || err.details || err.error)) || err || "");
	var code = String((err && (err.code || err.statusCode || err.status)) || "");
	if (typeof navigator !== "undefined" && navigator.onLine === false) return "offline";
	if (/failed to fetch|networkerror|load failed|network request failed|timeout|aborted/i.test(msg)) return "network";
	if (/jwt|token|not authenticated|unauthorized|row-level security|permission denied/i.test(msg) || /^(401|403|42501|PGRST301)$/.test(code)) return "auth";
	if (/images_limit|images_size|check constraint/i.test(msg)) return "images_limit";
	return "server";
}
function sbWithTimeout(promise, ms) {
	return Promise.race([
		Promise.resolve(promise),
		new Promise(function(_, reject) { setTimeout(function() { reject(new Error("timeout")); }, ms); })
	]);
}
// id ผู้ใช้จากเซสชัน Supabase จริง (ไม่ใช่แค่ใน localStorage) — null = ไม่ได้ล็อกอิน/เซสชันหมดอายุ
function sbCurrentUserId() {
	if (!sbClient) return Promise.resolve(null);
	return Promise.resolve(sbClient.auth.getSession()).then(function(res) {
		var s = res && res.data && res.data.session;
		return s && s.user ? s.user.id : null;
	}).catch(function() { return null; });
}
function sbDataUrlToBlob(dataUrl) {
	var m = /^data:([^;,]+)(;base64)?,(.*)$/.exec(dataUrl || "");
	if (!m) return null;
	try {
		var bin = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
		var bytes = new Uint8Array(bin.length);
		for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
		return new Blob([bytes], { type: m[1] });
	} catch (e) {
		return null;
	}
}
// อัปรูปที่ยังเป็น data URL ขึ้น Storage (รูปที่เป็น URL อยู่แล้ว เช่นตอนแก้ไขโพสต์ ใช้ของเดิม ไม่อัปซ้ำ)
// คืน Promise<{ urls, paths }> เรียงตามลำดับเดิม หรือ { error } — ถ้าล้มกลางทาง ลบรูปที่อัปไปแล้วรอบนี้ทิ้งให้หมด
// onProgress({ stage: "uploading", done, total })
function sbUploadImages(images, kind, onProgress) {
	var progress = typeof onProgress === "function" ? onProgress : function() {};
	var list = (images || []).slice();
	var queue = [];
	list.forEach(function(src, i) { if (/^data:/.test(src)) queue.push(i); });
	if (!sbClient) return Promise.resolve({ error: "server" });
	return sbCurrentUserId().then(function(uid) {
		var me = getSession();
		if (!uid || !me || me.id !== uid) return { error: "auth" };
		if (!queue.length || sbImageBucketMissing) return { urls: list, paths: [] };
		if (typeof navigator !== "undefined" && navigator.onLine === false) return { error: "offline" };
		var urls = list.slice(), paths = [], failed = null, done = 0, total = queue.length;
		var bucket = sbClient.storage.from(CHIMCHIM_IMAGE_BUCKET);
		progress({ stage: "uploading", done: 0, total: total });
		function worker() {
			if (failed || !queue.length) return Promise.resolve();
			var idx = queue.shift();
			var blob = sbDataUrlToBlob(list[idx]);
			if (!blob) { failed = "upload"; return Promise.resolve(); }
			var ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
			var path = uid + "/" + kind + "/" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10) + "-" + idx + "." + ext;
			return sbWithTimeout(bucket.upload(path, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false }), CHIMCHIM_UPLOAD_TIMEOUT_MS).then(function(res) {
				if (res && res.error) {
					console.error("[chimchim] image upload error:", res.error.message || res.error);
					var r = /bucket not found/i.test(res.error.message || "") ? "bucket" : sbErrorReason(res.error);
					failed = failed || (r === "server" ? "upload" : r);
					return;
				}
				paths.push(path);
				urls[idx] = bucket.getPublicUrl(path).data.publicUrl;
				done++;
				progress({ stage: "uploading", done: done, total: total });
			}, function(e) {
				failed = failed || sbErrorReason(e);
			}).then(worker);
		}
		var workers = [];
		for (var w = 0; w < CHIMCHIM_UPLOAD_PARALLEL; w++) workers.push(worker());
		return Promise.all(workers).then(function() {
			if (failed === "bucket") {
				console.warn("[chimchim] ยังไม่มี Storage bucket \"" + CHIMCHIM_IMAGE_BUCKET + "\" — รัน supabase/schema.sql Phase 16 ก่อน ระหว่างนี้ส่งรูปแบบเดิม (data URL)");
				sbImageBucketMissing = true;
				sbRemoveImages(paths);
				return { urls: list, paths: [] };
			}
			if (failed) {
				sbRemoveImages(paths);
				return { error: failed };
			}
			return { urls: urls, paths: paths };
		});
	});
}
function sbRemoveImages(paths) {
	if (!sbClient || !paths || !paths.length) return Promise.resolve();
	return Promise.resolve(sbClient.storage.from(CHIMCHIM_IMAGE_BUCKET).remove(paths)).catch(function() {});
}
// URL สาธารณะของไฟล์ใน bucket เรา → path ในbucket (URL จากที่อื่น/data URL → null ไม่แตะ)
function sbStoragePathFromUrl(url) {
	var u = String(url || "");
	var marker = "/storage/v1/object/public/" + CHIMCHIM_IMAGE_BUCKET + "/";
	var i = u.indexOf(marker);
	if (i === -1 || u.indexOf(CHIMCHIM_SUPABASE_URL) !== 0) return null;
	return decodeURIComponent(u.slice(i + marker.length).split("?")[0]);
}
// ลบไฟล์รูปที่ไม่มีโพสต์/รีวิวไหนใช้แล้ว (หลังลบโพสต์ หรือเอารูปออกตอนแก้ไข) — เรียกหลังอัปเดตแคชในเครื่องแล้วเท่านั้น
// ลบเฉพาะไฟล์ในโฟลเดอร์ของตัวเอง และข้ามรูปที่ยังมีโพสต์/รีวิวอื่นอ้างถึงอยู่
function sbDeleteImagesIfUnused(urls) {
	var me = getSession();
	if (!sbClient || !me || !urls || !urls.length) return Promise.resolve();
	var inUse = {};
	getAllPosts().forEach(function(p) { getPostImages(p).forEach(function(u) { inUse[u] = true; }); });
	try {
		var allReviews = JSON.parse(localStorage.getItem(CHIMCHIM_REVIEWS_KEY)) || {};
		Object.keys(allReviews).forEach(function(k) {
			(allReviews[k] || []).forEach(function(r) { (r.images || []).forEach(function(u) { inUse[u] = true; }); });
		});
	} catch (e) {
		return Promise.resolve(); // อ่านรีวิวไม่ได้ ไม่รู้ว่ารูปไหนยังใช้อยู่ — ไม่ลบอะไรเลยปลอดภัยกว่า
	}
	var paths = urls.filter(function(u) { return !inUse[u]; }).map(sbStoragePathFromUrl).filter(function(p) {
		return p && p.indexOf(me.id + "/") === 0;
	});
	return sbRemoveImages(paths);
}

/* =====================================================================
   โพสต์ — sync จริงกับ Supabase (เหมือนร้าน: local-first แล้วผลักขึ้น + reconcile id ถ้าเป็นโพสต์ใหม่)
   ===================================================================== */
function sbPostRowToLocal(row) {
	return {
		id: String(row.id),
		userId: row.user_id,
		userName: row.profiles ? row.profiles.name : null,
		userAvatar: row.profiles ? row.profiles.avatar_url : null,
		pageId: row.page_id,
		images: row.images || [],
		caption: row.caption || "",
		date: row.created_at
	};
}
function sbPostToRow(post) {
	return { user_id: post.userId, page_id: post.pageId || null, images: post.images, caption: post.caption || "" };
}
// ผลักโพสต์ขึ้น Supabase จริง (insert ถ้ายังไม่เคย sync — เช็คจาก remoteId ที่แปะไว้ตอน sync ครั้งก่อน, update ถ้าเคยแล้ว)
function sbSavePost(post) {
	if (!sbClient) return Promise.resolve(null);
	var row = sbPostToRow(post);
	var query = post.remoteId
		? sbClient.from("posts").update(row).eq("id", post.remoteId)
		: sbClient.from("posts").insert(row);
	return query.select().single().then(function(res) {
		if (res.error) {
			console.error("[chimchim] sbSavePost error:", res.error.message);
			return null;
		}
		return res.data;
	}).catch(function() { return null; });
}
function sbPostError(err, row) {
	var msg = String((err && (err.message || err.details)) || "");
	console.error("[chimchim] post save error:", msg);
	var reason = sbErrorReason(err);
	// RLS ปฏิเสธโพสต์ในนามร้าน (ไม่ใช่เจ้าของร้าน/ร้านถูกซ่อน — SQL Phase 17) ไม่ใช่เซสชันหมดอายุ
	if (row.page_id && reason === "auth" && /row-level security/i.test(msg)) return "shop_forbidden";
	// โพสต์ข้อความล้วน แต่ฐานข้อมูลยังบังคับ 1-10 รูป (ยังไม่รัน SQL Phase 16)
	if (!(row.images || []).length && (reason === "images_limit" || /null value in column "images"/i.test(msg))) return "text_only";
	return reason;
}
// โพสต์ใหม่ — คืน { saved: แถวจริง } หรือ { error, sent } (sent=true: เซิร์ฟเวอร์ตอบปฏิเสธแน่ ๆ / false: ไม่รู้ผล เช่นเน็ตหลุดกลางทาง)
// ไม่ตั้ง timeout ตรงนี้ — ถ้าตัดเองแล้วแถวขึ้นไปจริง เราจะลบรูปทิ้งทั้งที่โพสต์ใช้อยู่
function sbInsertPost(post) {
	if (!sbClient) return Promise.resolve({ error: "server", sent: false });
	var row = sbPostToRow(post);
	return Promise.resolve(sbClient.from("posts").insert(row).select().single()).then(function(res) {
		if (res.error) return { error: sbPostError(res.error, row), sent: true };
		var saved = res.data;
		if (!saved || (saved.images || []).length !== row.images.length) {
			if (saved && saved.id) sbDeletePost(saved.id);
			return { error: "server", sent: true };
		}
		return { saved: saved };
	}, function(e) {
		return { error: sbErrorReason(e), sent: false };
	});
}
// แก้ไขโพสต์ที่ sync แล้ว — RLS ที่ไม่ให้แก้จะไม่ error แต่แก้ได้ 0 แถว → นับเป็น "auth"
function sbUpdatePost(remoteId, patch) {
	if (!sbClient) return Promise.resolve({ error: "server", sent: false });
	var row = { images: patch.images, caption: patch.caption || "" };
	return Promise.resolve(sbClient.from("posts").update(row).eq("id", remoteId).select()).then(function(res) {
		if (res.error) return { error: sbPostError(res.error, row), sent: true };
		if (!res.data || !res.data.length) return { error: "auth", sent: true };
		return { saved: res.data[0] };
	}, function(e) {
		return { error: sbErrorReason(e), sent: false };
	});
}
// คืน Promise<boolean> — true เมื่อลบแถวได้จริง
function sbDeletePost(remoteId) {
	if (!sbClient || !remoteId) return Promise.resolve(false);
	return Promise.resolve(sbClient.from("posts").delete().eq("id", remoteId)).then(function(res) {
		return !(res && res.error);
	}).catch(function() { return false; });
}
// ดึงโพสต์ของทุกคนจาก Supabase จริง (ไม่ใช่แค่ที่เคยเห็นในเครื่องนี้) — ซ่อนอันที่โดนรายงานถึงเกณฑ์ไปแล้วออกเลย
function sbFetchAllPosts() {
	if (!sbClient) return Promise.resolve([]);
	return sbClient.from("posts").select("*, profiles!user_id(name, avatar_url)").eq("is_hidden", false).order("created_at", { ascending: false }).then(function(res) {
		if (res.error) {
			console.error("[chimchim] sbFetchAllPosts error:", res.error.message);
			return [];
		}
		return res.data.map(sbPostRowToLocal);
	}).catch(function() { return []; });
}
// จุดเรียกหลัก — เรียกตอนเปิดหน้าแรก/โปรไฟล์: push โพสต์ของฉันที่ยังไม่เคย sync ขึ้นก่อน แล้วดึงโพสต์ทุกคนมาผสาน
function syncPostsWithSupabase(onUpdated) {
	if (!sbClient) return;
	var me = getMe();
	var myUnsyncedPosts = me ? getAllPosts().filter(function(p) { return p.userId === me.id && !p.remoteId; }) : [];

	var pushAll = myUnsyncedPosts.reduce(function(chain, post) {
		return chain.then(function() {
			return sbSavePost(post).then(function(saved) {
				if (saved) reconcilePostId(post.id, String(saved.id));
			});
		});
	}, Promise.resolve());

	pushAll.then(function() {
		return sbFetchAllPosts();
	}).then(function(remotePosts) {
		// เรียก merge เสมอแม้ remote จะว่าง (ต้องเช็ค "โพสต์ที่เคย sync แต่หายไปแล้วจริง ๆ" ด้วย ไม่ใช่แค่เพิ่มของใหม่)
		mergeRemotePostsIntoLocal(remotePosts);
		if (typeof onUpdated === "function") onUpdated();
	});
}

/* =====================================================================
   Analytics — ผลัก event ขึ้น Supabase จริงด้วย (insert-only ตาม RLS เหมือนรายงาน)
   ===================================================================== */
function sbLogEvent(eventType, userId, metadata) {
	if (!sbClient) return Promise.resolve(null);
	return sbClient.from("analytics_events").insert({
		user_id: userId || null,
		event_type: eventType,
		metadata: metadata || {}
	}).then(function(res) {
		if (res.error) console.error("[chimchim] sbLogEvent error:", res.error.message);
	}).catch(function() {});
}

/* =====================================================================
   รายงานเนื้อหา — ผลักขึ้น Supabase จริง (moderation_reports เป็น insert-only อ่านกลับไม่ได้ตาม RLS
   ผลลัพธ์ที่เห็นได้คือ is_hidden ที่ trigger ฝั่ง Supabase เซ็ตให้เองเมื่อถึงเกณฑ์ 3 รายงาน)
   ใช้ได้เฉพาะร้าน/โพสต์ที่ sync ขึ้น Supabase แล้วเท่านั้น (id เป็นตัวเลขจริง ไม่ใช่ "post"+timestamp ชั่วคราว)
   ===================================================================== */
// เหตุผลเดิมที่ตาราง moderation_reports รองรับตั้งแต่แรก (check constraint) — เหตุผลใหม่/รายงานคอมเมนต์
// ต้องรัน SQL Phase 8 ก่อน ถ้ายังไม่รัน insert จะโดน constraint ปัด (code 23514) เลยส่งซ้ำเป็น "other"
// แล้วแปะเหตุผลจริงไว้หน้ารายละเอียด รายงานจะได้ไม่หายไปเฉย ๆ
var SB_LEGACY_REPORT_REASONS = ["spam", "inappropriate", "fake", "other"];
function sbReportContent(targetType, targetId, reason, note) {
	var me = getMe();
	var numericId = parseInt(String(targetId).replace(/^cmt/, ""), 10);
	if (!sbClient || !me || isNaN(numericId)) return Promise.resolve(null);
	function insert(row) {
		return sbClient.from("moderation_reports").insert(row);
	}
	var row = { target_type: targetType, target_id: numericId, reporter_id: me.id, reason: reason, note: note || "" };
	return insert(row).then(function(res) {
		if (!res.error) return true;
		var legacyOk = SB_LEGACY_REPORT_REASONS.indexOf(reason) !== -1;
		if (res.error.code === "23514" && !legacyOk && targetType !== "comment") {
			return insert({ target_type: targetType, target_id: numericId, reporter_id: me.id, reason: "other", note: "[" + reason + "] " + (note || "") }).then(function(res2) {
				if (res2.error) console.error("[chimchim] sbReportContent error:", res2.error.message);
				return !res2.error;
			});
		}
		console.error("[chimchim] sbReportContent error:", res.error.message);
		return false;
	}).catch(function() { return false; });
}

/* =====================================================================
   คอมเมนต์ — ใช้ได้จริงข้ามเครื่องเฉพาะโพสต์ที่ sync ขึ้น Supabase แล้ว (postId เป็นตัวเลขจริง)
   ===================================================================== */
function sbAddComment(postId, authorName, text) {
	var me = getMe();
	if (!sbClient || !me) return Promise.resolve(null);
	var row = { author_id: me.id, text: text };
	if (sbIsSeedPostId(postId)) row.post_key = String(postId);
	else if (/^\d+$/.test(String(postId))) row.post_id = parseInt(postId, 10);
	else return Promise.resolve(null); // โพสต์ใหม่ที่ยังไม่ได้ id จริง — sync ทีหลัง
	return sbClient.from("comments").insert(row).select().single().then(function(res) {
		if (res.error) {
			console.error("[chimchim] sbAddComment error:", res.error.message);
			return null;
		}
		return res.data;
	}).catch(function() { return null; });
}
// แก้/ลบคอมเมนต์ของตัวเอง — ขอแถวที่โดนแก้/ลบกลับมาด้วย (.select()) เพราะถ้าโดน RLS บล็อก Supabase จะไม่ error
// แต่คืน 0 แถวเฉย ๆ ต้องเช็คจำนวนแถวถึงจะรู้ว่าสำเร็จจริง — คืน Promise<boolean>
// (แก้ไขต้องรัน policy "comments_update_own" ใน schema.sql Phase 7 ก่อน ส่วนลบมี comments_delete_own อยู่แล้ว)
function sbUpdateComment(remoteId, text) {
	if (!sbClient) return Promise.resolve(false);
	return Promise.resolve(sbClient.from("comments").update({ text: text }).eq("id", remoteId).select()).then(function(res) {
		if (res.error) console.error("[chimchim] sbUpdateComment error:", res.error.message);
		return !res.error && !!res.data && res.data.length > 0;
	}).catch(function() { return false; });
}
function sbDeleteComment(remoteId) {
	if (!sbClient) return Promise.resolve(false);
	return Promise.resolve(sbClient.from("comments").delete().eq("id", remoteId).select()).then(function(res) {
		if (res.error) console.error("[chimchim] sbDeleteComment error:", res.error.message);
		return !res.error && !!res.data && res.data.length > 0;
	}).catch(function() { return false; });
}
// จุดเรียกหลัก — เรียกตอนเปิดโพสต์ดูคอมเมนต์ ดึงคอมเมนต์จริงของทุกคนมาแทนที่ของในเครื่องนี้ทั้งชุด
function syncCommentsWithSupabase(postId, onUpdated, _alreadyPushed) {
	if (!sbClient) return;
	// คอมเมนต์ของเราที่ยังอยู่แค่ในเครื่อง (เช่น เคยคอมเมนต์โพสต์ตัวอย่างตอนยังส่งขึ้นไม่ได้) → ผลักขึ้นก่อน 1 รอบ
	// ไม่งั้นพอดึงชุดจริงมาแทนที่ คอมเมนต์เก่าพวกนี้จะหายไปเฉย ๆ — ถ้าผลักไม่สำเร็จ เก็บของในเครื่องไว้ ไม่แทนที่
	var me = getMe();
	if (!_alreadyPushed && me) {
		var orphans = getComments(postId).filter(function(c) {
			// pending ที่ค้างเกิน 1 นาที = เคยส่งไม่ขึ้น (ไม่ใช่กำลังส่งอยู่) ส่งซ้ำได้
			var stuck = !c.pending || Date.now() - new Date(c.date).getTime() > 60 * 1000;
			return !c.remoteId && stuck && (c.userId === me.id || (!c.userId && c.author === me.name));
		});
		if (orphans.length) {
			Promise.all(orphans.map(function(c) { return sbAddComment(postId, c.author, c.text); })).then(function(rows) {
				if (rows.some(function(r) { return !r; })) return; // ส่งไม่ขึ้น (เช่น ยังไม่รัน SQL) — ไม่แตะของในเครื่อง
				syncCommentsWithSupabase(postId, onUpdated, true);
			});
			return;
		}
	}
	var q = sbClient.from("comments").select("*, profiles!author_id(name)");
	if (sbIsSeedPostId(postId)) q = q.eq("post_key", String(postId));
	else if (/^\d+$/.test(String(postId))) q = q.eq("post_id", parseInt(postId, 10));
	else return;
	q.order("created_at", { ascending: true }).then(function(res) {
		if (res.error || !res.data) return;
		// คอมเมนต์ที่ AI ตรวจแล้วว่าผิดจริง (is_hidden) ไม่แสดงให้ใครเห็นอีก
		var comments = res.data.filter(function(row) { return row.is_hidden !== true; }).map(function(row) {
			return { id: "cmt" + row.id, remoteId: row.id, author: (row.profiles && row.profiles.name) || t("common.chimchimFoodie"), text: row.text, date: row.created_at, userId: row.author_id };
		});
		replaceLocalComments(postId, comments);
		if (typeof onUpdated === "function") onUpdated();
	}).catch(function() {});
}
