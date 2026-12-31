class_name HudUI
extends CanvasLayer

## Complete Diesel-Dune Tactical HUD & Modal UI for CRAWL v2.0.0 (Godot 4.8 Forward+).
## - v2.0.0 Colossal 4-Acre Crawler telemetry (Yellow Bow Helm Upper/Underbelly View, Belly Engine Room Alerts)
## - Ballistic 90-Degree Blue Siege Cannon Sector & Elevation Scale Overlay
## - Physical Corpse / Wreck Tarkov Loot Grid with instant "LOOT ALL" button
## - Deck Architect [B], Tarkov Grid Inventory [I]/[G]/[E], Basin Radar/Engine Room/Chassis/Contracts [TAB],
##   Trade, Armory, Smithy, Pause (with Save), and Game Over screens.

signal request_start_game(load_save: bool)
signal request_resume()
signal request_new_expedition()
signal request_close_modal()
signal request_toggle_mute()
signal request_save_game()
signal request_quit_game()

var sim: GameSim
var player_fps: PlayerFPS

# Root Layers
var _vignette: ColorRect
var _title_panel: Control
var _live_hud: Control
var _modal_backdrop: PanelContainer
var _modal_scroll: ScrollContainer
var _modal_body: VBoxContainer
var _modal_title_lbl: Label
var _radar_canvas: RadarCanvas

# Live HUD dynamic labels/bars
var _compass_lbl: Label
var _meta_lbl: Label
var _engine_alert_box: PanelContainer
var _engine_alert_lbl: Label
var _banner_box: PanelContainer
var _banner_title: Label
var _banner_sub: Label
var _poi_box: PanelContainer
var _poi_lbl: Label
var _boss_box: PanelContainer
var _boss_lbl: Label
var _boss_bar: ProgressBar
var _notif_lbl: Label
var _weather_lbl: Label
var _backpack_lbl: Label
var _quest_lbl: Label
var _resources_lbl: Label
var _reticle_lbl: Label
var _cannon_hud_box: PanelContainer
var _cannon_arc_lbl: Label
var _cannon_yaw_bar: ProgressBar
var _cannon_elev_bar: ProgressBar
var _interact_box: PanelContainer
var _interact_lbl: Label
var _build_bar_box: PanelContainer
var _build_bar_lbl: Label
var _build_bar: ProgressBar
var _station_lbl: Label
var _vitals_bars: Dictionary = {}
var _vitals_footer: Label
var _weapon_lbl: Label
var _hotkey_lbl: Label

# Tarkov Grid held-item selection
var held_src_id: String = "" # "pockets", "cache", "corpse", "ground", "second"
var held_item_id: String = ""
var held_rotated: bool = false

var _hud_accum: float = 0.0
var _last_modal_sig: String = ""
var _hud_plate_tex: Texture2D = null
var _item_icons: Dictionary = {} # kind -> Texture2D

func setup(p_sim: GameSim, p_player: PlayerFPS) -> void:
	sim = p_sim
	player_fps = p_player
	layer = 10
	_load_2d_ui_art()
	_build_ui_tree()

func _load_2d_ui_art() -> void:
	if ResourceLoader.exists("res://assets/ui/hud_plate_bg.png"):
		_hud_plate_tex = load("res://assets/ui/hud_plate_bg.png") as Texture2D
	for k in ["scrap", "timber", "alloy", "cloth", "fuel", "biofuel", "water", "food", "medkit", "ammo", "relic", "canteen", "backpack", "credits"]:
		var ipath := "res://assets/ui/icons/item_%s.png" % k
		if ResourceLoader.exists(ipath):
			var tex := load(ipath) as Texture2D
			if tex != null:
				_item_icons[k] = tex

func _style_box(bg: Color, border: Color = Color(0.68, 0.48, 0.22, 0.62), bw: int = 1, rad: int = 4, pad: int = 10) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(bw)
	sb.set_corner_radius_all(rad)
	sb.content_margin_left = pad
	sb.content_margin_right = pad
	sb.content_margin_top = pad
	sb.content_margin_bottom = pad
	return sb

func _steel_panel_box(pad: int = 12, mod_col: Color = Color(1.0, 0.98, 0.95, 0.95)) -> StyleBox:
	if _hud_plate_tex != null:
		var st := StyleBoxTexture.new()
		st.texture = _hud_plate_tex
		st.texture_margin_left = 26
		st.texture_margin_right = 26
		st.texture_margin_top = 26
		st.texture_margin_bottom = 26
		st.content_margin_left = pad
		st.content_margin_right = pad
		st.content_margin_top = pad
		st.content_margin_bottom = pad
		st.modulate_color = mod_col
		return st
	return _style_box(Color(0.04, 0.042, 0.036, 0.88), Color(0.74, 0.50, 0.22, 0.72), 2, 4, pad)

func _make_btn(text: String, accent: Color = Color(0.76, 0.52, 0.20)) -> Button:
	var b := Button.new()
	b.text = text
	b.add_theme_color_override("font_color", Color(0.92, 0.88, 0.79))
	b.add_theme_font_size_override("font_size", 14)
	b.add_theme_stylebox_override("normal", _style_box(Color(0.07, 0.072, 0.062, 0.94), accent, 1, 3, 7))
	b.add_theme_stylebox_override("hover", _style_box(Color(0.16, 0.13, 0.08, 0.98), Color(0.96, 0.70, 0.26), 2, 3, 7))
	b.add_theme_stylebox_override("pressed", _style_box(Color(0.24, 0.17, 0.09, 1.0), Color(1.0, 0.78, 0.34), 2, 3, 7))
	return b

func _make_lbl(text: String = "", sz: int = 14, col: Color = Color(0.88, 0.84, 0.75)) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", sz)
	l.add_theme_color_override("font_color", col)
	return l

func _build_ui_tree() -> void:
	# 0. Screen Vignette (Damage / Storm)
	_vignette = ColorRect.new()
	_vignette.set_anchors_preset(Control.PRESET_FULL_RECT)
	_vignette.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_vignette.color = Color(0, 0, 0, 0)
	add_child(_vignette)

	# 1. Title Screen Overlay — Full-Bleed Road Warrior x Waterworld QHD Key Art
	_title_panel = Control.new()
	_title_panel.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(_title_panel)

	if ResourceLoader.exists("res://assets/ui/title_keyart.jpg"):
		var keyart_tex := load("res://assets/ui/title_keyart.jpg") as Texture2D
		if keyart_tex != null:
			var art_rect := TextureRect.new()
			art_rect.name = "TitleKeyArt"
			art_rect.texture = keyart_tex
			art_rect.set_anchors_preset(Control.PRESET_FULL_RECT)
			art_rect.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
			art_rect.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
			_title_panel.add_child(art_rect)

	var t_bg := ColorRect.new()
	t_bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	t_bg.color = Color(0.02, 0.02, 0.018, 0.44)
	_title_panel.add_child(t_bg)

	var t_center := CenterContainer.new()
	t_center.set_anchors_preset(Control.PRESET_FULL_RECT)
	_title_panel.add_child(t_center)

	var t_card := PanelContainer.new()
	t_card.custom_minimum_size = Vector2(740, 0)
	t_card.add_theme_stylebox_override("panel", _steel_panel_box(28, Color(0.95, 0.92, 0.88, 0.92)))
	t_center.add_child(t_card)

	var tv := VBoxContainer.new()
	tv.add_theme_constant_override("separation", 12)
	t_card.add_child(tv)

	var badge := _make_lbl("COLOSSAL 4-ACRE CRAWLER OVERHAUL · v2.0.0 · BLENDER 4 + GODOT 4 FORWARD+", 12, Color(0.96, 0.74, 0.28))
	badge.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	tv.add_child(badge)

	var logo := _make_lbl("C R A W L", 60, Color(0.96, 0.86, 0.64))
	logo.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	tv.add_child(logo)

	var sub := _make_lbl("Command a colossal 4-acre articulated tracked War-Rig from its panoramic Yellow Bow Helm (above & underbelly glass).\nMaintain your Belly Engine Room during combat & boulder impacts, man 90° Blue Siege Cannons, climb retractable boarding ladders, and physically loot every fallen foe.", 14, Color(0.84, 0.80, 0.70))
	sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	sub.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	tv.add_child(sub)

	var btn_row := HBoxContainer.new()
	btn_row.alignment = BoxContainer.ALIGNMENT_CENTER
	btn_row.add_theme_constant_override("separation", 16)
	tv.add_child(btn_row)

	var start_btn := _make_btn("  BOARD THE CRAWLER  ", Color(0.90, 0.62, 0.22))
	start_btn.custom_minimum_size = Vector2(240, 48)
	start_btn.pressed.connect(func(): request_start_game.emit(false))
	btn_row.add_child(start_btn)

	if FileAccess.file_exists(GameSim.SAVE_PATH):
		var cont_btn := _make_btn("  CONTINUE SAVED EXPEDITION  ", Color(0.42, 0.74, 0.46))
		cont_btn.custom_minimum_size = Vector2(260, 48)
		cont_btn.pressed.connect(func(): request_start_game.emit(true))
		btn_row.add_child(cont_btn)

	var hints := _make_lbl("[WASD] Move/Climb · [E] Interact/Loot/Helm/Ladders · [C in Helm] Underbelly Glass View · [F] Repair/Weld · [B] Deck Architect · [G] Drop Pack · [I] Grid · [TAB] Radar", 12, Color(0.68, 0.64, 0.54))
	hints.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hints.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	tv.add_child(hints)

	# 2. Live Gameplay HUD
	_live_hud = Control.new()
	_live_hud.set_anchors_preset(Control.PRESET_FULL_RECT)
	_live_hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_live_hud)

	# Top-center Compass + Meta + Belly Engine Room Warning Pill
	var top_c := VBoxContainer.new()
	top_c.anchor_left = 0.24; top_c.anchor_right = 0.76; top_c.offset_top = 12
	top_c.add_theme_constant_override("separation", 6)
	top_c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_live_hud.add_child(top_c)

	var comp_panel := PanelContainer.new()
	comp_panel.add_theme_stylebox_override("panel", _steel_panel_box(8, Color(0.95, 0.92, 0.86, 0.90)))
	top_c.add_child(comp_panel)
	var comp_v := VBoxContainer.new()
	comp_panel.add_child(comp_v)
	_compass_lbl = _make_lbl("N  ·  E  ·  S  ·  W", 14, Color(0.90, 0.76, 0.46))
	_compass_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	comp_v.add_child(_compass_lbl)
	_meta_lbl = _make_lbl("ABOARD 4-ACRE CRAWLER · DAY 1", 12, Color(0.72, 0.68, 0.58))
	_meta_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	comp_v.add_child(_meta_lbl)

	# Belly Engine Room Fault Alarm Pill
	_engine_alert_box = PanelContainer.new()
	_engine_alert_box.visible = false
	_engine_alert_box.add_theme_stylebox_override("panel", _style_box(Color(0.24, 0.04, 0.02, 0.92), Color(1.0, 0.34, 0.16), 2, 4, 7))
	top_c.add_child(_engine_alert_box)
	_engine_alert_lbl = _make_lbl("", 13, Color(1.0, 0.76, 0.34))
	_engine_alert_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_engine_alert_box.add_child(_engine_alert_lbl)

	# Discovery / Conquest Banner
	_banner_box = PanelContainer.new()
	_banner_box.visible = false
	_banner_box.add_theme_stylebox_override("panel", _steel_panel_box(12, Color(1.0, 0.92, 0.76, 0.95)))
	top_c.add_child(_banner_box)
	var bv := VBoxContainer.new()
	_banner_box.add_child(bv)
	_banner_title = _make_lbl("", 22, Color(0.94, 0.74, 0.28))
	_banner_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	bv.add_child(_banner_title)
	_banner_sub = _make_lbl("", 13, Color(0.86, 0.82, 0.72))
	_banner_sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	bv.add_child(_banner_sub)

	# POI Zone Card
	_poi_box = PanelContainer.new()
	_poi_box.visible = false
	_poi_box.add_theme_stylebox_override("panel", _style_box(Color(0.04, 0.042, 0.036, 0.86), Color(0.76, 0.46, 0.20, 0.72), 1, 4, 8))
	top_c.add_child(_poi_box)
	_poi_lbl = _make_lbl("", 13, Color(0.88, 0.82, 0.68))
	_poi_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_poi_box.add_child(_poi_lbl)

	# Boss Health Bar
	_boss_box = PanelContainer.new()
	_boss_box.visible = false
	_boss_box.add_theme_stylebox_override("panel", _style_box(Color(0.09, 0.025, 0.02, 0.90), Color(0.86, 0.24, 0.16), 2, 4, 8))
	top_c.add_child(_boss_box)
	var boss_v := VBoxContainer.new()
	_boss_box.add_child(boss_v)
	_boss_lbl = _make_lbl("BOSS", 15, Color(0.94, 0.68, 0.26))
	_boss_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	boss_v.add_child(_boss_lbl)
	_boss_bar = ProgressBar.new()
	_boss_bar.custom_minimum_size = Vector2(360, 16)
	_boss_bar.show_percentage = false
	boss_v.add_child(_boss_bar)

	# Top-Left Stack (Weather, Wind, Backpack, Quest, Notifications)
	var top_l := VBoxContainer.new()
	top_l.offset_left = 16; top_l.offset_top = 16; top_l.custom_minimum_size = Vector2(310, 0)
	top_l.add_theme_constant_override("separation", 6)
	top_l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_live_hud.add_child(top_l)

	var w_card := PanelContainer.new()
	w_card.add_theme_stylebox_override("panel", _steel_panel_box(9, Color(0.94, 0.92, 0.88, 0.88)))
	top_l.add_child(w_card)
	_weather_lbl = _make_lbl("OVERCAST HAZE", 13)
	_weather_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	w_card.add_child(_weather_lbl)

	var bp_card := PanelContainer.new()
	bp_card.add_theme_stylebox_override("panel", _steel_panel_box(9, Color(0.86, 0.94, 0.88, 0.88)))
	top_l.add_child(bp_card)
	_backpack_lbl = _make_lbl("PACK", 12, Color(0.76, 0.84, 0.74))
	bp_card.add_child(_backpack_lbl)

	var q_card := PanelContainer.new()
	q_card.add_theme_stylebox_override("panel", _steel_panel_box(9, Color(0.96, 0.92, 0.84, 0.88)))
	top_l.add_child(q_card)
	_quest_lbl = _make_lbl("CONTRACT", 12, Color(0.88, 0.78, 0.54))
	_quest_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	q_card.add_child(_quest_lbl)

	_notif_lbl = _make_lbl("", 13, Color(0.90, 0.78, 0.52))
	_notif_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	top_l.add_child(_notif_lbl)

	# Top-Right Resource & Drive Panel
	var top_r := PanelContainer.new()
	top_r.anchor_left = 1.0; top_r.anchor_right = 1.0
	top_r.offset_left = -352; top_r.offset_right = -16; top_r.offset_top = 16
	top_r.add_theme_stylebox_override("panel", _steel_panel_box(12, Color(0.95, 0.92, 0.86, 0.90)))
	top_r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_live_hud.add_child(top_r)
	_resources_lbl = _make_lbl("", 13, Color(0.88, 0.84, 0.74))
	top_r.add_child(_resources_lbl)

	# Center Reticle
	var ret_c := CenterContainer.new()
	ret_c.set_anchors_preset(Control.PRESET_FULL_RECT)
	ret_c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_live_hud.add_child(ret_c)
	_reticle_lbl = _make_lbl("+", 24, Color(1.0, 0.96, 0.85, 0.85))
	ret_c.add_child(_reticle_lbl)

	# Ballistic 90-Degree Siege Cannon Traverse & Elevation Scale HUD (visible only when manning Cannon!)
	_cannon_hud_box = PanelContainer.new()
	_cannon_hud_box.visible = false
	_cannon_hud_box.anchor_left = 0.36; _cannon_hud_box.anchor_right = 0.64
	_cannon_hud_box.anchor_top = 0.68; _cannon_hud_box.anchor_bottom = 0.68
	_cannon_hud_box.offset_top = -12; _cannon_hud_box.offset_bottom = 76
	_cannon_hud_box.add_theme_stylebox_override("panel", _style_box(Color(0.05, 0.06, 0.09, 0.86), Color(0.66, 0.32, 0.88, 0.90), 2, 4, 8))
	_cannon_hud_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_live_hud.add_child(_cannon_hud_box)
	var chv := VBoxContainer.new()
	chv.add_theme_constant_override("separation", 4)
	_cannon_hud_box.add_child(chv)
	_cannon_arc_lbl = _make_lbl("90° SECTOR TRAVERSE: 0°  |  ELEVATION: +3°", 12, Color(0.86, 0.68, 1.0))
	_cannon_arc_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	chv.add_child(_cannon_arc_lbl)
	_cannon_yaw_bar = ProgressBar.new()
	_cannon_yaw_bar.custom_minimum_size = Vector2(280, 10)
	_cannon_yaw_bar.show_percentage = false
	var y_fill := StyleBoxFlat.new()
	y_fill.bg_color = Color(0.62, 0.28, 0.88)
	_cannon_yaw_bar.add_theme_stylebox_override("fill", y_fill)
	chv.add_child(_cannon_yaw_bar)
	_cannon_elev_bar = ProgressBar.new()
	_cannon_elev_bar.custom_minimum_size = Vector2(280, 10)
	_cannon_elev_bar.show_percentage = false
	var e_fill := StyleBoxFlat.new()
	e_fill.bg_color = Color(0.28, 0.64, 0.96)
	_cannon_elev_bar.add_theme_stylebox_override("fill", e_fill)
	chv.add_child(_cannon_elev_bar)

	# Center-Bottom Interact Prompt, Build/Repair Progress Bar & Station Banner
	var cb := VBoxContainer.new()
	cb.anchor_left = 0.24; cb.anchor_right = 0.76
	cb.anchor_top = 1.0; cb.anchor_bottom = 1.0
	cb.offset_top = -175; cb.offset_bottom = -18
	cb.alignment = BoxContainer.ALIGNMENT_END
	cb.add_theme_constant_override("separation", 8)
	cb.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_live_hud.add_child(cb)

	_interact_box = PanelContainer.new()
	_interact_box.visible = false
	_interact_box.add_theme_stylebox_override("panel", _style_box(Color(0.04, 0.044, 0.036, 0.90), Color(0.84, 0.60, 0.22), 2, 4, 8))
	cb.add_child(_interact_box)
	_interact_lbl = _make_lbl("", 15, Color(0.92, 0.80, 0.48))
	_interact_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_interact_box.add_child(_interact_lbl)

	_build_bar_box = PanelContainer.new()
	_build_bar_box.visible = false
	_build_bar_box.add_theme_stylebox_override("panel", _style_box(Color(0.045, 0.042, 0.032, 0.92), Color(0.86, 0.56, 0.18), 2, 4, 8))
	cb.add_child(_build_bar_box)
	var bsv := VBoxContainer.new()
	_build_bar_box.add_child(bsv)
	_build_bar_lbl = _make_lbl("WELDING", 14, Color(0.94, 0.74, 0.30))
	_build_bar_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	bsv.add_child(_build_bar_lbl)
	_build_bar = ProgressBar.new()
	_build_bar.custom_minimum_size = Vector2(360, 14)
	bsv.add_child(_build_bar)

	_station_lbl = _make_lbl("", 14, Color(0.90, 0.74, 0.36))
	_station_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	cb.add_child(_station_lbl)

	# Bottom-Left Vitals Card (6 Bars)
	var bot_l := PanelContainer.new()
	bot_l.anchor_top = 1.0; bot_l.anchor_bottom = 1.0
	bot_l.offset_left = 16; bot_l.offset_right = 326; bot_l.offset_top = -230; bot_l.offset_bottom = -16
	bot_l.add_theme_stylebox_override("panel", _steel_panel_box(12, Color(0.95, 0.92, 0.86, 0.90)))
	bot_l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_live_hud.add_child(bot_l)

	var v_box := VBoxContainer.new()
	v_box.add_theme_constant_override("separation", 4)
	bot_l.add_child(v_box)
	for entry in [
		["health", "HEALTH", Color(0.76, 0.22, 0.17)],
		["stamina", "STAMINA", Color(0.80, 0.66, 0.22)],
		["hydration", "HYDRATION", Color(0.24, 0.58, 0.78)],
		["nutrition", "NUTRITION", Color(0.42, 0.66, 0.30)],
		["hull", "CRAWLER HULL", Color(0.74, 0.48, 0.22)],
		["fuel", "PROPULSION", Color(0.84, 0.54, 0.16)],
	]:
		var row := HBoxContainer.new()
		v_box.add_child(row)
		var l := _make_lbl(entry[1], 11, Color(0.78, 0.74, 0.64))
		l.custom_minimum_size = Vector2(104, 0)
		row.add_child(l)
		var bar := ProgressBar.new()
		bar.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		bar.custom_minimum_size = Vector2(140, 14)
		bar.show_percentage = false
		var fill := StyleBoxFlat.new()
		fill.bg_color = entry[2]
		fill.set_corner_radius_all(2)
		bar.add_theme_stylebox_override("fill", fill)
		row.add_child(bar)
		var val := _make_lbl("100", 11, Color(0.92, 0.90, 0.84))
		val.custom_minimum_size = Vector2(40, 0)
		val.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		row.add_child(val)
		_vitals_bars[entry[0]] = {"label": l, "bar": bar, "val": val}

	_vitals_footer = _make_lbl("", 12, Color(0.76, 0.72, 0.60))
	v_box.add_child(_vitals_footer)

	# Bottom-Right Weapon & Hotkeys
	var bot_r := PanelContainer.new()
	bot_r.anchor_left = 1.0; bot_r.anchor_right = 1.0
	bot_r.anchor_top = 1.0; bot_r.anchor_bottom = 1.0
	bot_r.offset_left = -368; bot_r.offset_right = -16; bot_r.offset_top = -132; bot_r.offset_bottom = -16
	bot_r.add_theme_stylebox_override("panel", _steel_panel_box(12, Color(0.95, 0.92, 0.86, 0.90)))
	bot_r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_live_hud.add_child(bot_r)
	var wrv := VBoxContainer.new()
	bot_r.add_child(wrv)
	_weapon_lbl = _make_lbl("SCRAP CARBINE  12 / 48", 17, Color(0.92, 0.78, 0.48))
	_weapon_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	wrv.add_child(_weapon_lbl)
	_hotkey_lbl = _make_lbl("[1-4] Weapons · [R] Reload · [Q] Drink · [C] Eat/Helm View · [X] Medkit\n[G] Drop Pack · [I] Grid · [B] Build · [V] Drive · [TAB] Radar/Engine", 11, Color(0.68, 0.64, 0.54))
	_hotkey_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	wrv.add_child(_hotkey_lbl)

	# 3. Unified Modal Frame
	_modal_backdrop = PanelContainer.new()
	_modal_backdrop.visible = false
	_modal_backdrop.add_theme_stylebox_override("panel", _steel_panel_box(20, Color(0.96, 0.93, 0.88, 0.97)))
	add_child(_modal_backdrop)

	var mv := VBoxContainer.new()
	mv.add_theme_constant_override("separation", 10)
	_modal_backdrop.add_child(mv)

	var mhdr := HBoxContainer.new()
	mv.add_child(mhdr)
	_modal_title_lbl = _make_lbl("MODAL", 22, Color(0.92, 0.76, 0.38))
	_modal_title_lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	mhdr.add_child(_modal_title_lbl)
	var close_btn := _make_btn("CLOSE [ESC]", Color(0.78, 0.30, 0.20))
	close_btn.pressed.connect(func(): request_close_modal.emit())
	mhdr.add_child(close_btn)

	_modal_scroll = ScrollContainer.new()
	_modal_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_modal_scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	mv.add_child(_modal_scroll)

	_modal_body = VBoxContainer.new()
	_modal_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_modal_body.add_theme_constant_override("separation", 10)
	_modal_scroll.add_child(_modal_body)

func force_refresh_modal() -> void:
	_last_modal_sig = ""

func update_ui(dt: float) -> void:
	_title_panel.visible = (sim.mode == "title")
	var is_live: bool = sim.mode in ["foot", "helm", "cannon"]
	_live_hud.visible = is_live

	# Vignette
	var red_a: float = maxf(float(sim.player["damage_flash"]) * 0.55, 0.24 if (float(sim.player["hydration"]) < 18.0 or float(sim.player["nutrition"]) < 18.0) else 0.0)
	var storm_a: float = float(sim.weather["intensity"]) * 0.32
	if red_a > storm_a:
		_vignette.color = Color(0.62, 0.06, 0.04, clampf(red_a, 0.0, 0.45))
	else:
		_vignette.color = Color(0.32, 0.22, 0.12, clampf(storm_a, 0.0, 0.36))

	_hud_accum += dt
	if is_live and _hud_accum >= 0.066:
		_hud_accum = 0.0
		_refresh_live_hud()

	var is_modal: bool = sim.mode in ["build", "inventory", "ledger", "trade", "armory", "smithy", "paused", "gameover"]
	_modal_backdrop.visible = is_modal
	if is_modal:
		_position_modal_rect()
		var sig: String = _compute_modal_signature()
		if sig != _last_modal_sig:
			_last_modal_sig = sig
			_rebuild_modal_contents()
		if _radar_canvas != null and is_instance_valid(_radar_canvas):
			_radar_canvas.queue_redraw()
	else:
		_last_modal_sig = ""

func _position_modal_rect() -> void:
	if sim.mode == "build":
		_modal_backdrop.anchor_left = 0.58; _modal_backdrop.anchor_right = 0.99
		_modal_backdrop.anchor_top = 0.03; _modal_backdrop.anchor_bottom = 0.97
	elif sim.mode == "paused" or sim.mode == "gameover":
		_modal_backdrop.anchor_left = 0.30; _modal_backdrop.anchor_right = 0.70
		_modal_backdrop.anchor_top = 0.18; _modal_backdrop.anchor_bottom = 0.82
	else:
		_modal_backdrop.anchor_left = 0.08; _modal_backdrop.anchor_right = 0.92
		_modal_backdrop.anchor_top = 0.06; _modal_backdrop.anchor_bottom = 0.94
	_modal_backdrop.offset_left = 0; _modal_backdrop.offset_right = 0
	_modal_backdrop.offset_top = 0; _modal_backdrop.offset_bottom = 0

func _compute_modal_signature() -> String:
	return "%s|%d|%d|%d|%d|%d|%s|%s|%d|%d|%s|%s|%s|%d|%d|%s|%d|%d" % [
		sim.mode, int(sim.crawler["scrap"]), int(sim.crawler["credits"]), int(sim.crawler["tier"]),
		sim.modules.size(), sim.deployed_backpacks.size(),
		String(sim.crawler["fuel_mode"]), str(sim.selected_plot), sim.selected_rotation,
		int(sim.player["ammo"]), String(sim.player["weapon"]), String(sim.player["armor"]),
		held_item_id + ("R" if held_rotated else ""),
		sim.pockets["items"].size(),
		sim.worn_backpack["items"].size() if not sim.worn_backpack.is_empty() else -1,
		sim.active_corpse_id, sim.corpse_loots.size(), sim.count_damaged_engine_stations(),
	]

func _refresh_live_hud() -> void:
	# Compass & location
	var heading_deg: int = int(posmod(round(-rad_to_deg(float(sim.player["yaw"]))), 360.0))
	var card: String = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][int(round(float(heading_deg) / 45.0)) % 8]
	var near_poi_str: String = ""
	for poi in sim.pois:
		if not bool(poi["discovered"]):
			continue
		var d: float = Vector2(float(sim.player["x"]) - float(poi["x"]), float(sim.player["z"]) - float(poi["z"])).length()
		if d < 1600.0:
			near_poi_str += " · %s%s (%dm)" % [String(poi["name"]).split(" ")[0], "✓" if bool(poi["cleared"]) else "", int(d)]
	_compass_lbl.text = "HDG %03d° (%s)%s" % [heading_deg, card, near_poi_str]

	var dist_rig: float = Vector2(float(sim.player["x"]) - float(sim.crawler["x"]), float(sim.player["z"]) - float(sim.crawler["z"])).length()
	var loc_txt: String = "ON FOOT · %dm FROM RIG" % int(dist_rig)
	if sim.mode == "helm":
		loc_txt = "YELLOW HELM · UNDERBELLY CUPOLA" if String(sim.player.get("helm_view_mode", "upper")) == "lower" else "YELLOW HELM · UPPER BRIDGE"
	elif String(sim.player.get("on_ladder_id", "")) != "":
		loc_txt = "CLIMBING BOARDING LADDER"
	elif bool(sim.player.get("in_belly", false)):
		loc_txt = "BELLY ENGINE ROOM"
	elif bool(sim.player["on_crawler"]):
		loc_txt = "ABOARD 4-ACRE CRAWLER"
	var hr: int = int(sim.time_of_day * 24.0)
	var mn: int = int(fmod(sim.time_of_day * 24.0, 1.0) * 60.0)
	_meta_lbl.text = "%s · DAY %d (%02d:%02d) · PLOTS %d/%d" % [loc_txt, sim.days_elapsed, hr, mn, sim.modules.size(), int(sim.crawler["cols"]) * int(sim.crawler["rows"])]

	# Belly Engine Room Fault Alarm Pill
	var dmg_eng: int = sim.count_damaged_engine_stations()
	_engine_alert_box.visible = dmg_eng > 0
	if _engine_alert_box.visible:
		_engine_alert_lbl.text = "⚠ BELLY ENGINE ROOM: %d DAMAGED STATION%s — ENTER REAR HELM DOOR TO REPAIR!" % [dmg_eng, "S" if dmg_eng > 1 else ""]

	# Discovery / Conquest Banner
	_banner_box.visible = not sim.banner_alert.is_empty()
	if _banner_box.visible:
		_banner_title.text = String(sim.banner_alert["title"])
		_banner_sub.text = String(sim.banner_alert["subtitle"])

	# POI Zone Banner
	var active_poi: Dictionary = {}
	for poi in sim.pois:
		var d: float = Vector2(float(sim.player["x"]) - float(poi["x"]), float(sim.player["z"]) - float(poi["z"])).length()
		if d <= float(poi["radius"]) + 70.0:
			active_poi = poi
			break
	_poi_box.visible = (not active_poi.is_empty()) and (not _banner_box.visible)
	if _poi_box.visible:
		var rem_hostiles: int = 0
		for e in sim.enemies:
			if e["poi_id"] == active_poi["id"] and e["state"] != "dead":
				rem_hostiles += 1
		var total_c: int = 0; var looted_c: int = 0
		for n in sim.nodes:
			if n["poi_id"] == active_poi["id"]:
				total_c += 1
				if bool(n["harvested"]): looted_c += 1
		var status_s: String = "✓ CLEARED" if bool(active_poi["cleared"]) else String(active_poi["threat"])
		_poi_lbl.text = "%s — %s [%s]\nHostiles: %d · Caches Looted: %d/%d" % [String(active_poi["name"]), String(active_poi["subtitle"]), status_s, rem_hostiles, looted_c, total_c]

	# Boss Health Bar
	var near_boss: Dictionary = {}
	var best_bd: float = 135.0
	for e in sim.enemies:
		if e["state"] != "dead" and bool(e["is_boss"]):
			var d: float = Vector2(float(sim.player["x"]) - float(e["x"]), float(sim.player["z"]) - float(e["z"])).length()
			if d < best_bd:
				best_bd = d
				near_boss = e
	_boss_box.visible = (not near_boss.is_empty()) and (not _banner_box.visible)
	if _boss_box.visible:
		_boss_lbl.text = "☠ %s  (%d / %d HP)" % [String(near_boss["boss_title"]).to_upper(), int(ceil(float(near_boss["hp"]))), int(near_boss["max_hp"])]
		_boss_bar.max_value = float(near_boss["max_hp"])
		_boss_bar.value = float(near_boss["hp"])

	# Weather & Wind Shelter
	var wphase: String = String(sim.weather["phase"]).to_upper()
	var sh_txt: String = ("SHELTERED (%s · 0 STORM DMG)" % String(sim.player["shelter_source"]).to_upper()) if bool(sim.player["sheltered"]) else "EXPOSED"
	var w_ang_deg: int = int(posmod(round(rad_to_deg(float(sim.weather["wind_angle"]))), 360.0))
	var w_card: String = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"][int(round(float(w_ang_deg) / 45.0)) % 8]
	var w_extra: String = ("\nWind blowing %s — hide inside Yellow Helm, Belly Engine Room, or leeward!" % w_card) if sim.weather["phase"] in ["warning", "storm"] else ""
	_weather_lbl.text = "WEATHER: %s\nSTATUS: %s%s" % [wphase, sh_txt, w_extra]

	# Backpack & Well-Rested
	if sim.worn_backpack.is_empty():
		_backpack_lbl.text = "BACKPACK: DEPLOYED ON GROUND (+5% AGILITY)"
	else:
		var kg: float = GridInventory.get_container_weight(sim.worn_backpack)
		var cells: int = GridInventory.get_occupied_cells(sim.worn_backpack)
		var tot: int = int(sim.worn_backpack["cols"]) * int(sim.worn_backpack["rows"])
		_backpack_lbl.text = "PACK: %s (%d/%d cells · %.1f/%.0fkg)" % [String(sim.worn_backpack["name"]), cells, tot, kg, float(sim.worn_backpack["max_kg"])]
	if float(sim.player["rested_timer"]) > 0.0:
		_backpack_lbl.text += "\n★ WELL-RESTED (%ds)" % int(sim.player["rested_timer"])

	# Quest Tracker
	var q_txt: String = "All desert contracts complete!"
	for q in sim.quests:
		if not bool(q["claimed"]):
			var ready: bool = int(q["progress"]) >= int(q["target"])
			q_txt = ("★ READY [TAB]: %s" if ready else "CONTRACT: %s (%d/%d)") % [String(q["title"]), int(q["progress"]), int(q["target"])]
			break
	_quest_lbl.text = q_txt

	# Notifications
	var n_lines: PackedStringArray = []
	for n in sim.notifications:
		n_lines.append("• " + String(n["text"]))
	_notif_lbl.text = "\n".join(n_lines)

	# Resources & Drive
	var fm: String = String(sim.crawler["fuel_mode"])
	var th: int = int(sim.crawler["throttle"])
	var th_lbl: String = String(GameData.THROTTLE_SPECS[th]["label"])
	var solar_n: int = sim.count_completed_modules("solar")
	var exh_s: String = "PLUMING" if sim.is_exhaust_smoke_active() else "CLEAN/OFF"
	_resources_lbl.text = "DRIVE [V]: %s · %s (%.1f m/s) · EXH: %s\nSCRAP: %d/%d   TIMBER: %d\nALLOY: %d   CLOTH: %d\nGAS: %dL   WATER: %dL   FOOD: %d\nCREDITS: %d Cr   RELICS: %d%s" % [
		String(GameData.FUEL_MODE_SPECS[fm]["short"]), th_lbl, float(sim.crawler["speed"]), exh_s,
		int(sim.crawler["scrap"]), int(sim.crawler["max_scrap"]), int(sim.crawler["timber"]),
		int(sim.crawler["alloy"]), int(sim.crawler["cloth"]),
		int(sim.crawler["fuel"]), int(sim.crawler["water_reserve"]), int(sim.crawler["food_reserve"]),
		int(sim.crawler["credits"]), int(sim.crawler["relics"]),
		("   SOLAR: %d (%d%%)" % [solar_n, int(100.0 * float(sim.crawler["solar_charge"]) / maxf(1.0, float(sim.crawler["max_solar_charge"])))]) if solar_n > 0 else "",
	]

	# Reticle & Ballistic 90-Degree Blue Siege Cannon Overlay
	_reticle_lbl.text = "◎" if sim.mode == "cannon" else "+"
	_reticle_lbl.add_theme_color_override("font_color", Color(1.0, 0.25, 0.15) if float(sim.player["hit_flash"]) > 0.0 else Color(1.0, 0.96, 0.85, 0.85))
	_cannon_hud_box.visible = (sim.mode == "cannon")
	if _cannon_hud_box.visible:
		var yaw_deg: float = -rad_to_deg(player_fps.cannon_yaw)
		var pitch_deg: float = rad_to_deg(player_fps.cannon_pitch)
		var yaw_max_d: float = rad_to_deg(GameData.CANNON_MAX_YAW_RAD)
		var p_min_d: float = rad_to_deg(GameData.CANNON_MIN_PITCH_RAD)
		var p_max_d: float = rad_to_deg(GameData.CANNON_MAX_PITCH_RAD)
		var stop_warn: String = " [SECTOR STOP]" if abs(yaw_deg) >= yaw_max_d - 1.5 else ""
		_cannon_arc_lbl.text = "90° NODE ARC: %+0.0f° (±45°)%s   |   ELEV: %+0.0f°" % [yaw_deg, stop_warn, pitch_deg]
		_cannon_yaw_bar.min_value = -yaw_max_d
		_cannon_yaw_bar.max_value = yaw_max_d
		_cannon_yaw_bar.value = yaw_deg
		_cannon_elev_bar.min_value = p_min_d
		_cannon_elev_bar.max_value = p_max_d
		_cannon_elev_bar.value = pitch_deg

	_interact_box.visible = (sim.mode == "foot") and (not player_fps.current_interact.is_empty())
	if _interact_box.visible:
		_interact_lbl.text = String(player_fps.current_interact["prompt"])

	# Unified Construction Scaffold / Belly Engine Room Repair Bar
	var build_mod: Dictionary = {}
	if sim.active_build_module_id != "":
		build_mod = sim.get_module_by_id(sim.active_build_module_id)
	elif player_fps.current_interact.get("kind") == "scaffold":
		build_mod = sim.get_module_by_id(String(player_fps.current_interact["id"]))

	var rep_st: Dictionary = {}
	if sim.active_repair_station_id != "":
		rep_st = sim.get_engine_station_by_id(sim.active_repair_station_id)
	elif player_fps.current_interact.get("kind") == "engine_station" and bool(player_fps.current_interact.get("damaged", false)):
		rep_st = sim.get_engine_station_by_id(String(player_fps.current_interact["id"]))

	if not rep_st.is_empty() and bool(rep_st["damaged"]):
		_build_bar_box.visible = true
		var rprog: float = float(rep_st["repair_progress"])
		var rdur: float = maxf(0.1, float(rep_st["repair_time"]))
		var rpct: int = int(round(100.0 * rprog / rdur))
		var active_r: bool = (sim.active_repair_station_id == String(rep_st["id"]))
		_build_bar_lbl.text = "%s %s — %d%%" % ["REPAIRING" if active_r else "DAMAGED", String(rep_st["name"]).to_upper(), rpct]
		_build_bar.max_value = rdur
		_build_bar.value = rprog
	elif (not build_mod.is_empty()) and (not bool(build_mod["completed"])):
		_build_bar_box.visible = true
		var def: Dictionary = GameData.MODULE_DEFS[build_mod["type"]]
		var prog: float = float(build_mod["build_progress"])
		var dur: float = maxf(1.0, float(build_mod["build_duration"]))
		var pct: int = int(round(100.0 * prog / dur))
		var rem: int = int(ceil(dur - prog))
		var welding: bool = (sim.active_build_module_id == build_mod["id"])
		_build_bar_lbl.text = "%s %s — %d%% (%ds left)" % ["WELDING" if welding else "SCAFFOLD", String(def["name"]).to_upper(), pct, rem]
		_build_bar.max_value = dur
		_build_bar.value = prog
	else:
		_build_bar_box.visible = false

	if sim.mode == "helm":
		var vtag: String = "UNDERBELLY GLASS" if String(sim.player.get("helm_view_mode", "upper")) == "lower" else "UPPER BRIDGE"
		_station_lbl.text = "HELM SEAT (%s) · [W/S] Throttle · [A/D] Steer · [C] Toggle Above/Underbelly View · [V] Drive · [H] Horn · [E/ESC] Stand" % vtag
	elif sim.mode == "cannon":
		_station_lbl.text = "BLUE SIEGE CANNON (90° SECTOR BOUND) · [Mouse] Aim · [LMB] Fire 155mm HE Shell · [E/ESC] Dismount"
	elif not player_fps.pointer_locked:
		_station_lbl.text = "Click anywhere to lock mouse look · [ESC] Pause"
	else:
		_station_lbl.text = ""

	# 6 Vitals Bars
	_set_vital("health", float(sim.player["health"]), float(sim.player["max_health"]), "HEALTH")
	_set_vital("stamina", float(sim.player["stamina"]), 100.0, "STAMINA (WINDED)" if bool(sim.player["sprint_exhausted"]) else "STAMINA")
	_set_vital("hydration", float(sim.player["hydration"]), 100.0, "HYDRATION")
	_set_vital("nutrition", float(sim.player["nutrition"]), 100.0, "NUTRITION")
	_set_vital("hull", float(sim.crawler["hull"]), float(sim.crawler["max_hull"]), "CRAWLER HULL")

	match fm:
		"gasoline": _set_vital("fuel", float(sim.crawler["fuel"]), float(sim.crawler["max_fuel"]), "GASOLINE")
		"biofuel": _set_vital("fuel", float(sim.crawler["biofuel"]), float(sim.crawler["max_biofuel"]), "BIO-FUEL")
		"solar": _set_vital("fuel", float(sim.crawler["solar_charge"]), maxf(1.0, float(sim.crawler["max_solar_charge"])), "SOLAR CAP")
		"fusion": _set_vital("fuel", float(sim.crawler["fusion_charge"]), 100.0, "FUSION CORE")

	var armor_spec: Dictionary = GameData.ARMOR_SPECS[sim.player["armor"]]
	_vitals_footer.text = "ARMOR: %s (%d%% DR) · MEDKITS [X]: %d · %d Cr" % [String(armor_spec["name"]), int(round(float(armor_spec["dr"]) * 100.0)), int(sim.player["medkits"]), int(sim.crawler["credits"])]

	# Weapon Display
	if sim.mode == "cannon":
		_weapon_lbl.text = "BLUE SIEGE CANNON   ∞ / 155mm HE"
	else:
		var wspec: Dictionary = GameData.WEAPON_SPECS[sim.player["weapon"]]
		var rel_s: String = " [RELOADING...]" if float(sim.player["reload_timer"]) > 0.0 else ""
		_weapon_lbl.text = "%s   %d / %d%s" % [String(wspec["name"]).to_upper(), int(sim.player["mag_ammo"]), int(sim.player["ammo"]), rel_s]

func _set_vital(key: String, cur: float, mx: float, title: String) -> void:
	var item: Dictionary = _vitals_bars[key]
	(item["label"] as Label).text = title
	var bar: ProgressBar = item["bar"]
	bar.max_value = maxf(1.0, mx)
	bar.value = clampf(cur, 0.0, bar.max_value)
	(item["val"] as Label).text = "%d" % int(round(cur))

# ─── Modal Builders ───────────────────────────────────────────────────────────

func _clear_modal() -> void:
	_radar_canvas = null
	for c in _modal_body.get_children():
		c.queue_free()

func _rebuild_modal_contents() -> void:
	_clear_modal()
	match sim.mode:
		"build": _build_architect_modal()
		"inventory": _build_inventory_modal()
		"ledger": _build_ledger_modal()
		"trade": _build_trade_modal()
		"armory": _build_armory_modal()
		"smithy": _build_smithy_modal()
		"paused": _build_pause_modal()
		"gameover": _build_gameover_modal()

func _build_architect_modal() -> void:
	_modal_title_lbl.text = "DECK ARCHITECT [B]"
	_modal_body.add_child(_make_lbl("SCRAP: %d · TIMBER: %d · ALLOY: %d · CLOTH: %d" % [int(sim.crawler["scrap"]), int(sim.crawler["timber"]), int(sim.crawler["alloy"]), int(sim.crawler["cloth"])], 14, Color(0.98, 0.84, 0.50)))

	var cols: int = int(sim.crawler["cols"])
	var rows: int = int(sim.crawler["rows"])
	var grid := GridContainer.new()
	grid.columns = cols
	grid.add_theme_constant_override("h_separation", 6)
	grid.add_theme_constant_override("v_separation", 6)
	_modal_body.add_child(grid)

	for r in range(rows):
		for c in range(cols):
			var mod: Dictionary = sim.get_module_at(c, r)
			var sel: bool = (sim.selected_plot == Vector2i(c, r))
			var txt: String = "PLOT %d,%d\n(EMPTY)" % [c + 1, r + 1]
			if not mod.is_empty():
				var def: Dictionary = GameData.MODULE_DEFS[mod["type"]]
				if bool(mod["completed"]):
					txt = "%s\nHP %d/%d" % [String(def["name"]), int(mod["hp"]), int(mod["max_hp"])]
				else:
					var pct: int = int(round(100.0 * float(mod["build_progress"]) / maxf(1.0, float(mod["build_duration"]))))
					txt = "%s\n⚙ %d%% BUILT" % [String(def["name"]), pct]
			var b := _make_btn(txt, Color(1.0, 0.82, 0.28) if sel else Color(0.55, 0.45, 0.35))
			b.custom_minimum_size = Vector2(115, 58)
			var cc := c; var rr := r
			b.pressed.connect(func():
				sim.selected_plot = Vector2i(cc, rr)
				force_refresh_modal()
			)
			grid.add_child(b)

	var cur_mod: Dictionary = sim.get_module_at(sim.selected_plot.x, sim.selected_plot.y)
	var act_row := HBoxContainer.new()
	act_row.add_theme_constant_override("separation", 8)
	_modal_body.add_child(act_row)

	if cur_mod.is_empty():
		var rot_btn := _make_btn("ROTATE (%d°)" % (sim.selected_rotation * 90))
		rot_btn.pressed.connect(func():
			sim.selected_rotation = (sim.selected_rotation + 1) % 4
			force_refresh_modal()
		)
		act_row.add_child(rot_btn)

		var lay_btn := _make_btn("LAY %s BLUEPRINT" % String(GameData.MODULE_DEFS[sim.selected_blueprint]["name"]).to_upper(), Color(0.35, 0.90, 0.52))
		lay_btn.pressed.connect(func():
			sim.place_blueprint(sim.selected_plot.x, sim.selected_plot.y, sim.selected_blueprint, sim.selected_rotation)
			force_refresh_modal()
		)
		act_row.add_child(lay_btn)
	else:
		var d_btn := _make_btn("DISMANTLE (+65%)" if bool(cur_mod["completed"]) else "CANCEL BLUEPRINT (100% REFUND)", Color(0.94, 0.32, 0.24))
		d_btn.pressed.connect(func():
			sim.dismantle_module(sim.selected_plot.x, sim.selected_plot.y)
			force_refresh_modal()
		)
		act_row.add_child(d_btn)

	var rep_btn := _make_btn("REPAIR ALL DAMAGED STRUCTURES", Color(0.42, 0.78, 0.96))
	rep_btn.pressed.connect(func():
		sim.repair_all_modules()
		force_refresh_modal()
	)
	_modal_body.add_child(rep_btn)

	_modal_body.add_child(_make_lbl("MODULE BLUEPRINTS (~50-70s on-deck welding):", 15, Color(1.0, 0.78, 0.35)))
	for mid in GameData.MODULE_ORDER:
		var def: Dictionary = GameData.MODULE_DEFS[mid]
		var cost_parts: PackedStringArray = []
		for ck in def["cost"].keys():
			cost_parts.append("%d %s" % [int(def["cost"][ck]), String(ck).to_upper()])
		var chosen: bool = (sim.selected_blueprint == mid)
		var card_btn := _make_btn("%s (%ds) — %s\n%s" % [String(def["name"]), int(def["build_time"]), ", ".join(cost_parts), String(def["summary"])], Color(1.0, 0.80, 0.25) if chosen else Color(0.48, 0.40, 0.30))
		card_btn.alignment = HORIZONTAL_ALIGNMENT_LEFT
		var m_id := mid
		card_btn.pressed.connect(func():
			sim.selected_blueprint = m_id
			force_refresh_modal()
		)
		_modal_body.add_child(card_btn)

func _build_inventory_modal() -> void:
	_modal_title_lbl.text = "CORPSE SALVAGE & TARKOV TACTICAL RIG [I]" if sim.active_corpse_id != "" else "TARKOV TACTICAL RIG & BACKPACKS [I]"
	if held_item_id != "":
		var hrow := HBoxContainer.new()
		hrow.add_theme_constant_override("separation", 10)
		_modal_body.add_child(hrow)
		hrow.add_child(_make_lbl("HELD ITEM READY TO PLACE — Click a grid cell to drop/stack", 13, Color(0.42, 0.96, 0.62)))
		var rbtn := _make_btn("ROTATE [R]")
		rbtn.pressed.connect(func():
			held_rotated = not held_rotated
			force_refresh_modal()
		)
		hrow.add_child(rbtn)
		var cbtn := _make_btn("CANCEL", Color(0.92, 0.34, 0.26))
		cbtn.pressed.connect(func():
			held_item_id = ""; held_src_id = ""; held_rotated = false
			force_refresh_modal()
		)
		hrow.add_child(cbtn)

	var cols_box := HBoxContainer.new()
	cols_box.add_theme_constant_override("separation", 18)
	_modal_body.add_child(cols_box)

	var left_col := VBoxContainer.new()
	left_col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	left_col.add_theme_constant_override("separation", 10)
	cols_box.add_child(left_col)

	var right_col := VBoxContainer.new()
	right_col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	right_col.add_theme_constant_override("separation", 10)
	cols_box.add_child(right_col)

	# LEFT: Belt Pockets + Worn Backpack status
	_add_grid_widget(left_col, sim.pockets, "pockets", "BELT POCKETS (4×1)")

	var bp_panel := PanelContainer.new()
	bp_panel.add_theme_stylebox_override("panel", _style_box(Color(0.09, 0.08, 0.06, 0.92), Color(0.68, 0.56, 0.34, 0.65), 1, 6, 10))
	left_col.add_child(bp_panel)
	var bpv := VBoxContainer.new()
	bp_panel.add_child(bpv)
	if not sim.worn_backpack.is_empty():
		var kg: float = GridInventory.get_container_weight(sim.worn_backpack)
		bpv.add_child(_make_lbl("WORN: %s (%.1f / %.0f kg)" % [String(sim.worn_backpack["name"]), kg, float(sim.worn_backpack["max_kg"])], 14, Color(0.98, 0.84, 0.45)))
		bpv.add_child(_make_lbl("Deploy pack onto the ground or deck to organize its grid.", 12, Color(0.78, 0.72, 0.64)))
		var drop_b := _make_btn("DEPLOY BACKPACK ON GROUND [G]", Color(0.95, 0.68, 0.22))
		drop_b.pressed.connect(func():
			sim.deploy_worn_backpack()
			force_refresh_modal()
		)
		bpv.add_child(drop_b)
		if bool(sim.player["on_crawler"]) or sim.cargo_locker_open:
			var off_b := _make_btn("OFFLOAD WORN PACK TO CRAWLER STORES", Color(0.38, 0.88, 0.54))
			off_b.pressed.connect(func():
				sim.offload_container_to_crawler(sim.worn_backpack)
				force_refresh_modal()
			)
			bpv.add_child(off_b)
	else:
		bpv.add_child(_make_lbl("BACK SLOT EMPTY (+5% Combat Agility)", 14, Color(0.45, 0.92, 0.60)))

	# RIGHT: Physical Fallen Corpse / Wreck Loot, Supply Cache, Cargo Locker, Nearby Ground Packs
	if sim.active_corpse_id != "":
		var cp: Dictionary = sim.get_corpse_by_id(sim.active_corpse_id)
		if not cp.is_empty() and not bool(cp.get("looted", false)) and cp.has("container"):
			_add_grid_widget(right_col, cp["container"], "corpse", "FALLEN %s SALVAGE" % String(cp["name"]).to_upper())
			var la_btn := _make_btn("LOOT ALL FROM FALLEN %s" % String(cp["name"]).to_upper(), Color(1.0, 0.78, 0.24))
			var cont_cp: Dictionary = cp["container"]
			la_btn.pressed.connect(func():
				var n_m: int = sim.loot_all_from_container(cont_cp)
				if n_m > 0:
					sim.push_notification("Looted %d items from fallen %s!" % [n_m, String(cp["name"])], "good")
				else:
					sim.push_notification("Pack/Pockets full! Drop or offload items first.", "warn")
				force_refresh_modal()
			)
			right_col.add_child(la_btn)

	if bool(sim.player["on_crawler"]) or sim.cargo_locker_open:
		var cl := PanelContainer.new()
		cl.add_theme_stylebox_override("panel", _style_box(Color(0.08, 0.09, 0.07, 0.92), Color(0.42, 0.84, 0.52, 0.75), 1, 6, 10))
		right_col.add_child(cl)
		var clv := VBoxContainer.new()
		cl.add_child(clv)
		clv.add_child(_make_lbl("CRAWLER CARGO INTAKE LOCKER", 14, Color(0.48, 0.94, 0.60)))
		var b_p := _make_btn("OFFLOAD BELT POCKETS TO CRAWLER", Color(0.42, 0.86, 0.54))
		b_p.pressed.connect(func():
			sim.offload_container_to_crawler(sim.pockets)
			force_refresh_modal()
		)
		clv.add_child(b_p)

	# Open Cache Container
	if sim.active_cache_node_id != "":
		for n in sim.nodes:
			if n["id"] == sim.active_cache_node_id and not bool(n["harvested"]) and not n["cache_container"].is_empty():
				_add_grid_widget(right_col, n["cache_container"], "cache", String(n["cache_container"]["name"]))
				var la_c := _make_btn("LOOT ALL FROM CACHE", Color(1.0, 0.78, 0.24))
				var cont_c: Dictionary = n["cache_container"]
				la_c.pressed.connect(func():
					sim.loot_all_from_container(cont_c)
					force_refresh_modal()
				)
				right_col.add_child(la_c)
				break

	# Nearby Deployed Ground Packs (<= 7.0m)
	var nearby_packs: Array[Dictionary] = []
	for dp in sim.deployed_backpacks:
		var d: float = Vector2(float(sim.player["x"]) - float(dp["x"]), float(sim.player["z"]) - float(dp["z"])).length()
		if d <= 7.0:
			nearby_packs.append(dp)
	for idx in range(mini(2, nearby_packs.size())):
		var dp: Dictionary = nearby_packs[idx]
		var tag_id: String = "ground" if idx == 0 else "second"
		_add_grid_widget(right_col, dp["container"], tag_id, "%s (%dx%d)" % [String(dp["container"]["name"]), int(dp["container"]["cols"]), int(dp["container"]["rows"])])
		var act := HBoxContainer.new()
		right_col.add_child(act)
		var dp_id: String = dp["id"]
		var eq_b := _make_btn("PUT BACKPACK ON" if sim.worn_backpack.is_empty() else "SWAP BACKPACKS", Color(0.95, 0.72, 0.24))
		eq_b.pressed.connect(func():
			sim.equip_or_swap_backpack(dp_id)
			force_refresh_modal()
		)
		act.add_child(eq_b)
		if bool(sim.player["on_crawler"]) or sim.cargo_locker_open:
			var off_g := _make_btn("OFFLOAD PACK TO CRAWLER", Color(0.38, 0.88, 0.54))
			var cont_ref: Dictionary = dp["container"]
			off_g.pressed.connect(func():
				sim.offload_container_to_crawler(cont_ref)
				force_refresh_modal()
			)
			act.add_child(off_g)

func _get_container_by_tag(tag: String) -> Dictionary:
	if tag == "pockets":
		return sim.pockets
	if tag == "corpse" and sim.active_corpse_id != "":
		var cp: Dictionary = sim.get_corpse_by_id(sim.active_corpse_id)
		if not cp.is_empty() and cp.has("container"):
			return cp["container"]
	if tag == "cache" and sim.active_cache_node_id != "":
		for n in sim.nodes:
			if n["id"] == sim.active_cache_node_id:
				return n["cache_container"]
	var nearby: Array[Dictionary] = []
	for dp in sim.deployed_backpacks:
		if Vector2(float(sim.player["x"]) - float(dp["x"]), float(sim.player["z"]) - float(dp["z"])).length() <= 7.0:
			nearby.append(dp)
	if tag == "ground" and nearby.size() >= 1:
		return nearby[0]["container"]
	if tag == "second" and nearby.size() >= 2:
		return nearby[1]["container"]
	return {}

func _add_grid_widget(parent: VBoxContainer, container: Dictionary, tag: String, title: String) -> void:
	parent.add_child(_make_lbl(title + "  (Click pick/drop · Shift+Click quick-transfer)", 13, Color(0.96, 0.86, 0.62)))
	var cols: int = int(container["cols"])
	var rows: int = int(container["rows"])
	var grid := GridContainer.new()
	grid.columns = cols
	grid.add_theme_constant_override("h_separation", 2)
	grid.add_theme_constant_override("v_separation", 2)
	parent.add_child(grid)

	for gy in range(rows):
		for gx in range(cols):
			var it: Dictionary = GridInventory.get_item_at(container, gx, gy)
			var cell_btn := Button.new()
			cell_btn.custom_minimum_size = Vector2(58, 54)
			cell_btn.add_theme_font_size_override("font_size", 11)
			var bg := Color(0.09, 0.09, 0.08, 0.92)
			var bd := Color(0.32, 0.28, 0.22, 0.65)
			if not it.is_empty():
				var kind_key: String = String(it["kind"])
				var spec: Dictionary = GameData.GRID_ITEM_SPECS[kind_key]
				var col: Color = spec["color"]
				bg = col.darkened(0.66)
				bd = Color(1.0, 0.88, 0.32) if (held_item_id == it["id"] and held_src_id == tag) else col
				if int(it["x"]) == gx and int(it["y"]) == gy:
					if _item_icons.has(kind_key):
						var ic := TextureRect.new()
						ic.texture = _item_icons[kind_key]
						ic.set_anchors_preset(Control.PRESET_FULL_RECT)
						ic.offset_left = 3; ic.offset_right = -3; ic.offset_top = 2; ic.offset_bottom = -12
						ic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
						ic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
						ic.mouse_filter = Control.MOUSE_FILTER_IGNORE
						cell_btn.add_child(ic)
						var q_lbl := _make_lbl("%s ×%d" % [String(spec["short"]), int(it["qty"])], 9, Color(0.98, 0.94, 0.82))
						q_lbl.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
						q_lbl.offset_top = -14; q_lbl.offset_bottom = -1
						q_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
						q_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
						cell_btn.add_child(q_lbl)
					else:
						cell_btn.text = "%s\nx%d" % [String(spec["short"]), int(it["qty"])]
				else:
					cell_btn.text = "·"
			cell_btn.add_theme_stylebox_override("normal", _style_box(bg, bd, 1, 3, 2))
			cell_btn.add_theme_stylebox_override("hover", _style_box(bg.lightened(0.14), Color(1.0, 0.84, 0.36), 2, 3, 2))

			var c_tag := tag; var cx := gx; var cy := gy
			cell_btn.pressed.connect(func(): _on_grid_cell_clicked(c_tag, cx, cy))
			grid.add_child(cell_btn)

	# Quick Use row for usable items in this container
	var urow := HBoxContainer.new()
	urow.add_theme_constant_override("separation", 6)
	var has_usable: bool = false
	for it in container["items"]:
		var spec: Dictionary = GameData.GRID_ITEM_SPECS[it["kind"]]
		if bool(spec["usable"]):
			has_usable = true
			var ub := _make_btn("USE %s" % String(spec["short"]), Color(0.36, 0.82, 0.94))
			var iid: String = it["id"]
			var cont_ref: Dictionary = container
			ub.pressed.connect(func():
				sim.use_grid_item(cont_ref, iid)
				if sim.active_cache_node_id != "":
					sim.check_cache_emptied(sim.active_cache_node_id)
				if sim.active_corpse_id != "":
					sim.check_corpse_emptied(sim.active_corpse_id)
				force_refresh_modal()
			)
			urow.add_child(ub)
	if has_usable:
		parent.add_child(urow)

func _on_grid_cell_clicked(tag: String, gx: int, gy: int) -> void:
	var cont: Dictionary = _get_container_by_tag(tag)
	if cont.is_empty():
		return
	var clicked: Dictionary = GridInventory.get_item_at(cont, gx, gy)

	# Shift+Click quick transfer
	if Input.is_key_pressed(KEY_SHIFT) and not clicked.is_empty():
		var dst_order: Array[String] = []
		if tag == "cache" or tag == "corpse": dst_order = ["ground", "pockets"]
		elif tag == "pockets": dst_order = ["ground", "second"]
		elif tag == "ground": dst_order = ["second", "pockets"]
		else: dst_order = ["ground", "pockets"]
		for dtag in dst_order:
			var dst := _get_container_by_tag(dtag)
			if not dst.is_empty() and GridInventory.quick_transfer_item(cont, clicked["id"], dst):
				sim.emit_event("ui_sound", {"kind": "hit"})
				if tag == "cache":
					sim.check_cache_emptied(sim.active_cache_node_id)
				elif tag == "corpse":
					sim.check_corpse_emptied(sim.active_corpse_id)
				held_item_id = ""; held_src_id = ""
				force_refresh_modal()
				return
		return

	if held_item_id == "":
		if not clicked.is_empty():
			held_src_id = tag
			held_item_id = clicked["id"]
			held_rotated = bool(clicked.get("rotated", false))
			sim.emit_event("ui_sound", {"kind": "hit"})
			force_refresh_modal()
	else:
		var src := _get_container_by_tag(held_src_id)
		if not src.is_empty() and GridInventory.try_place_or_merge(src, held_item_id, cont, gx, gy, held_rotated):
			sim.emit_event("ui_sound", {"kind": "hit"})
			if held_src_id == "cache":
				sim.check_cache_emptied(sim.active_cache_node_id)
			elif held_src_id == "corpse":
				sim.check_corpse_emptied(sim.active_corpse_id)
		held_item_id = ""; held_src_id = ""; held_rotated = false
		force_refresh_modal()

func _build_ledger_modal() -> void:
	_modal_title_lbl.text = "BASIN RADAR, BELLY ENGINE ROOM, CHASSIS & CONTRACTS [TAB]"
	var split := HBoxContainer.new()
	split.add_theme_constant_override("separation", 18)
	_modal_body.add_child(split)

	var left := VBoxContainer.new()
	left.custom_minimum_size = Vector2(330, 0)
	left.add_theme_constant_override("separation", 8)
	split.add_child(left)

	_radar_canvas = RadarCanvas.new()
	_radar_canvas.sim = sim
	left.add_child(_radar_canvas)
	left.add_child(_make_lbl("LANDMARK FIELD LOG:", 14, Color(1.0, 0.80, 0.36)))
	for poi in sim.pois:
		if bool(poi["discovered"]):
			var st: String = "✓ CLEARED" if bool(poi["cleared"]) else String(poi["threat"])
			var pl := _make_lbl("• %s [%s]\n  %s" % [String(poi["name"]), st, String(poi["lore"])], 11, Color(0.84, 0.78, 0.68))
			pl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
			left.add_child(pl)

	var right := VBoxContainer.new()
	right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	right.add_theme_constant_override("separation", 10)
	split.add_child(right)

	# Belly Engine Room Live Diagnostics
	var dmg_n: int = sim.count_damaged_engine_stations()
	right.add_child(_make_lbl("BELLY ENGINE ROOM DIAGNOSTICS (%s)" % ("ALL SYSTEMS NOMINAL" if dmg_n == 0 else "%d FAULTS — GO BELOW DECK TO REPAIR" % dmg_n), 15, Color(0.45, 0.94, 0.56) if dmg_n == 0 else Color(1.0, 0.38, 0.24)))
	var eng_grid := GridContainer.new()
	eng_grid.columns = 2
	eng_grid.add_theme_constant_override("h_separation", 14)
	eng_grid.add_theme_constant_override("v_separation", 3)
	right.add_child(eng_grid)
	for st in sim.engine_stations:
		var dmgd: bool = bool(st["damaged"])
		var s_txt: String = "• %s: %s" % [String(st["name"]), ("BREACH/FAULT" if dmgd else "ONLINE")]
		eng_grid.add_child(_make_lbl(s_txt, 12, Color(1.0, 0.40, 0.26) if dmgd else Color(0.62, 0.90, 0.66)))

	# Engine & Multi-Fuel Bay
	right.add_child(_make_lbl("ENGINE & MULTI-FUEL BAY", 15, Color(1.0, 0.78, 0.32)))
	var frow := HBoxContainer.new()
	frow.add_theme_constant_override("separation", 6)
	right.add_child(frow)
	for fm in GameData.FUEL_MODE_ORDER:
		var active: bool = (sim.crawler["fuel_mode"] == fm)
		var b := _make_btn(String(GameData.FUEL_MODE_SPECS[fm]["short"]) + (" ★" if active else ""), Color(1.0, 0.78, 0.22) if active else Color(0.46, 0.40, 0.32))
		var f_id := fm
		b.pressed.connect(func():
			sim.set_fuel_mode(f_id)
			force_refresh_modal()
		)
		frow.add_child(b)

	var fc_row := HBoxContainer.new()
	fc_row.add_theme_constant_override("separation", 8)
	right.add_child(fc_row)
	var b_gas := _make_btn("Crack +24L Gas (14S, 4A)")
	b_gas.pressed.connect(func(): sim.craft_gasoline(); force_refresh_modal())
	fc_row.add_child(b_gas)
	var b_bio := _make_btn("Brew +28L Bio (14T, 12W)" if bool(sim.crawler["biofuel_unlocked"]) else "Install Bio Adapter (38S,14A,10T)")
	b_bio.pressed.connect(func(): sim.unlock_or_brew_biofuel(); force_refresh_modal())
	fc_row.add_child(b_bio)
	var b_fus := _make_btn("Recharge Fusion (1 Relic)" if bool(sim.crawler["fusion_unlocked"]) else "Install Fusion Core (70S,28A,2R)")
	b_fus.pressed.connect(func(): sim.unlock_or_recharge_fusion(); force_refresh_modal())
	fc_row.add_child(b_fus)

	# Chassis Expansion
	var cur_ch: Dictionary = GameData.get_chassis(int(sim.crawler["tier"]))
	right.add_child(_make_lbl("CHASSIS: %s (%dx%d Plots · Max Hull %d)" % [String(cur_ch["name"]), int(cur_ch["cols"]), int(cur_ch["rows"]), int(sim.crawler["max_hull"])], 14, Color(0.95, 0.84, 0.54)))
	if int(sim.crawler["tier"]) < GameData.CHASSIS_TIERS.size():
		var nxt: Dictionary = GameData.get_chassis(int(sim.crawler["tier"]) + 1)
		var up_b := _make_btn("EXPAND TO %s (%dx%d) — %d Scrap, %d Cr, %d Relics" % [String(nxt["name"]), int(nxt["cols"]), int(nxt["rows"]), int(nxt["scrap"]), int(nxt["credits"]), int(nxt["relics"])], Color(0.36, 0.90, 0.54))
		up_b.pressed.connect(func(): sim.upgrade_chassis(); force_refresh_modal())
		right.add_child(up_b)

	# Contracts
	right.add_child(_make_lbl("DESERT CONTRACTS", 15, Color(1.0, 0.78, 0.32)))
	for q in sim.quests:
		var qrow := HBoxContainer.new()
		right.add_child(qrow)
		var ql := _make_lbl("%s (%d/%d) — %s" % [String(q["title"]), int(q["progress"]), int(q["target"]), String(q["desc"])], 12)
		ql.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		qrow.add_child(ql)
		if bool(q["claimed"]):
			qrow.add_child(_make_lbl("✓ CLAIMED", 12, Color(0.45, 0.92, 0.55)))
		elif int(q["progress"]) >= int(q["target"]):
			var cb := _make_btn("CLAIM REWARD", Color(1.0, 0.80, 0.24))
			var qid: String = q["id"]
			cb.pressed.connect(func(): sim.claim_quest(qid); force_refresh_modal())
			qrow.add_child(cb)

func _build_trade_modal() -> void:
	_modal_title_lbl.text = "FRONTIER TRADE BROKER — %d CREDITS" % int(sim.crawler["credits"])
	_modal_body.add_child(_make_lbl("GAS: %dL · WATER: %dL · FOOD: %d · SCRAP: %d · TIMBER: %d · ALLOY: %d · CLOTH: %d · RELICS: %d" % [
		int(sim.crawler["fuel"]), int(sim.crawler["water_reserve"]), int(sim.crawler["food_reserve"]),
		int(sim.crawler["scrap"]), int(sim.crawler["timber"]), int(sim.crawler["alloy"]), int(sim.crawler["cloth"]), int(sim.crawler["relics"])
	], 13, Color(0.96, 0.84, 0.52)))

	for ti in GameData.TRADE_ITEMS:
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 10)
		_modal_body.add_child(row)
		var lbl := _make_lbl("%s (×%d)" % [String(ti["name"]), int(ti["batch"])], 14)
		lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(lbl)
		var tid: String = ti["id"]
		var buy_b := _make_btn("BUY (%d Cr)" % int(ti["buy"]), Color(0.38, 0.86, 0.52))
		buy_b.pressed.connect(func(): sim.trade_buy(tid); force_refresh_modal())
		row.add_child(buy_b)
		if int(ti["sell"]) > 0:
			var sell_b := _make_btn("SELL (+%d Cr)" % int(ti["sell"]), Color(0.94, 0.68, 0.24))
			sell_b.pressed.connect(func(): sim.trade_sell(tid); force_refresh_modal())
			row.add_child(sell_b)

func _build_armory_modal() -> void:
	_modal_title_lbl.text = "ARMORY WORKBENCH"
	_modal_body.add_child(_make_lbl("SCRAP: %d · ALLOY: %d · TIMBER: %d · RELICS: %d · RESERVE AMMO: %d" % [int(sim.crawler["scrap"]), int(sim.crawler["alloy"]), int(sim.crawler["timber"]), int(sim.crawler["relics"]), int(sim.player["ammo"])], 13, Color(0.96, 0.84, 0.52)))
	var ammo_b := _make_btn("PRESS AMMUNITION BATCH (+24 Rounds — 10 Scrap, 4 Alloy)", Color(0.94, 0.72, 0.24))
	ammo_b.pressed.connect(func(): sim.craft_ammo_batch(); force_refresh_modal())
	_modal_body.add_child(ammo_b)

	for wid in GameData.WEAPON_ORDER:
		var sp: Dictionary = GameData.WEAPON_SPECS[wid]
		var unlocked: bool = wid in sim.player["unlocked_weapons"]
		var equipped: bool = (sim.player["weapon"] == wid)
		var row := HBoxContainer.new()
		_modal_body.add_child(row)
		var desc := _make_lbl("%s — DMG %d×%d · MAG %d · %s" % [String(sp["name"]), int(sp["damage"]), int(sp["pellets"]), int(sp["mag_size"]), String(sp["desc"])], 13)
		desc.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(desc)
		var txt := "EQUIPPED" if equipped else ("EQUIP" if unlocked else "CRAFT")
		var b := _make_btn(txt, Color(0.42, 0.90, 0.54) if equipped else Color(0.94, 0.66, 0.22))
		var w_id := wid
		b.pressed.connect(func(): sim.craft_or_equip_weapon(w_id); force_refresh_modal())
		row.add_child(b)

func _build_smithy_modal() -> void:
	_modal_title_lbl.text = "SMITHY FORGE"
	_modal_body.add_child(_make_lbl("SCRAP: %d · ALLOY: %d · CLOTH: %d · RELICS: %d · HULL: %d/%d" % [int(sim.crawler["scrap"]), int(sim.crawler["alloy"]), int(sim.crawler["cloth"]), int(sim.crawler["relics"]), int(sim.crawler["hull"]), int(sim.crawler["max_hull"])], 13, Color(0.96, 0.84, 0.52)))
	var hrow := HBoxContainer.new()
	hrow.add_theme_constant_override("separation", 10)
	_modal_body.add_child(hrow)
	var hp_b := _make_btn("FORGE HULL PLATING (+95 Hull — 14S, 5A)", Color(0.95, 0.66, 0.22))
	hp_b.pressed.connect(func(): sim.forge_hull_plating(); force_refresh_modal())
	hrow.add_child(hp_b)
	var rep_b := _make_btn("REPAIR ALL DECK STRUCTURES", Color(0.38, 0.82, 0.94))
	rep_b.pressed.connect(func(): sim.repair_all_modules(); force_refresh_modal())
	hrow.add_child(rep_b)

	for aid in GameData.ARMOR_ORDER:
		var sp: Dictionary = GameData.ARMOR_SPECS[aid]
		var unlocked: bool = aid in sim.player["unlocked_armors"]
		var equipped: bool = (sim.player["armor"] == aid)
		var row := HBoxContainer.new()
		_modal_body.add_child(row)
		var desc := _make_lbl("%s — %d%% DR · +%d HP · %d%% Storm Resist" % [String(sp["name"]), int(round(float(sp["dr"]) * 100.0)), int(sp["hp_bonus"]), int(round(float(sp["storm_resist"]) * 100.0))], 13)
		desc.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(desc)
		var txt := "EQUIPPED" if equipped else ("EQUIP" if unlocked else "FORGE")
		var b := _make_btn(txt, Color(0.42, 0.90, 0.54) if equipped else Color(0.94, 0.66, 0.22))
		var a_id := aid
		b.pressed.connect(func(): sim.craft_or_equip_armor(a_id); force_refresh_modal())
		row.add_child(b)

func _build_pause_modal() -> void:
	_modal_title_lbl.text = "EXPEDITION PAUSED"
	for entry in [
		["RESUME CRAWL", func(): request_resume.emit(), Color(0.38, 0.90, 0.54)],
		["SAVE EXPEDITION TO DISK", func(): request_save_game.emit(), Color(0.94, 0.72, 0.24)],
		["TOGGLE AUDIO MUTE [M]", func(): request_toggle_mute.emit(), Color(0.46, 0.74, 0.92)],
		["START NEW EXPEDITION", func(): request_new_expedition.emit(), Color(0.92, 0.44, 0.22)],
		["QUIT TO DESKTOP", func(): request_quit_game.emit(), Color(0.86, 0.24, 0.20)],
	]:
		var b := _make_btn(entry[0], entry[2])
		b.custom_minimum_size = Vector2(0, 44)
		b.pressed.connect(entry[1])
		_modal_body.add_child(b)

func _build_gameover_modal() -> void:
	_modal_title_lbl.text = "EXPEDITION LOST"
	_modal_body.add_child(_make_lbl(sim.game_over_reason, 16, Color(1.0, 0.42, 0.30)))
	_modal_body.add_child(_make_lbl(
		"Days Survived: %d\nDistance Crawled: %.0f m\nCaches Scavenged: %d\nThreats Eliminated: %d\nCorpses Looted: %d\nBelly Engine Repairs: %d\nBuildings Completed: %d\nItems Crafted: %d\nShots Blocked by Bulwarks: %d\nChassis Tier Reached: Mk %d" % [
			sim.days_elapsed, float(sim.crawler["distance_traveled"]),
			int(sim.stats["caches_harvested"]), int(sim.stats["enemies_defeated"]),
			int(sim.stats.get("corpses_looted", 0)), int(sim.stats.get("engine_repairs", 0)),
			int(sim.stats["buildings_completed"]), int(sim.stats["items_crafted"]),
			int(sim.stats["shots_blocked"]), int(sim.crawler["tier"]),
		], 14, Color(0.92, 0.86, 0.76)))
	var b := _make_btn("LAUNCH NEW CRAWLER", Color(1.0, 0.74, 0.24))
	b.custom_minimum_size = Vector2(0, 48)
	b.pressed.connect(func(): request_new_expedition.emit())
	_modal_body.add_child(b)
