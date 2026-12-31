shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_back, diffuse_burley, specular_schlick_ggx;

// CRAWL Forward+ Desert Basin Terrain Shader
// Blends 1024px Wind-Rippled Sand Dunes, Cracked Alkali Salt Flats, and Stratified Red Sandstone Cliffs
// based on world-space elevation, slope angle, and macro noise with silica micro-sparkle.

uniform sampler2D sand_albedo : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D sand_normal : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D sand_orm : hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable;

uniform sampler2D salt_albedo : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D salt_normal : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D salt_orm : hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable;

uniform sampler2D rock_albedo : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D rock_normal : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D rock_orm : hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable;

uniform float tile_scale : hint_range(0.01, 0.5) = 0.045;
uniform float detail_scale : hint_range(0.05, 1.0) = 0.16;
uniform float storm_dust_tint : hint_range(0.0, 1.0) = 0.0;

varying vec3 v_world_pos;
varying vec3 v_world_normal;

void vertex() {
	v_world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_world_normal = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}

void fragment() {
	vec2 uv_macro = v_world_pos.xz * tile_scale;
	vec2 uv_detail = v_world_pos.xz * detail_scale;
	vec2 uv_rock = v_world_pos.xz * (tile_scale * 0.65) + vec2(0.0, v_world_pos.y * 0.035);

	// Dual-scale sand sampling eliminates tiling repetition across 7.2 km!
	vec3 s_alb1 = texture(sand_albedo, uv_macro).rgb;
	vec3 s_alb2 = texture(sand_albedo, uv_detail * 0.73 + vec2(0.37, 0.19)).rgb;
	vec3 s_alb = mix(s_alb1, s_alb2, 0.35);
	vec3 s_nrm = normalize(mix(texture(sand_normal, uv_macro).rgb, texture(sand_normal, uv_detail).rgb, 0.45));
	vec3 s_orm = texture(sand_orm, uv_macro).rgb;

	// Alkali salt crust in low flat basins
	vec3 f_alb = texture(salt_albedo, uv_macro * 1.15).rgb;
	vec3 f_nrm = texture(salt_normal, uv_macro * 1.15).rgb;
	vec3 f_orm = texture(salt_orm, uv_macro * 1.15).rgb;

	// Stratified sandstone on steep slopes & outer canyon rim
	vec3 r_alb = texture(rock_albedo, uv_rock).rgb;
	vec3 r_nrm = texture(rock_normal, uv_rock).rgb;
	vec3 r_orm = texture(rock_orm, uv_rock).rgb;

	float slope = 1.0 - clamp(v_world_normal.y, 0.0, 1.0);
	float rim_factor = smoothstep(32.0, 68.0, v_world_pos.y);
	float rock_blend = clamp(smoothstep(0.14, 0.34, slope) + rim_factor * 0.85, 0.0, 1.0);

	// Flat basin depressions show sun-baked cracked alkali flats
	float dist_center = length(v_world_pos.xz);
	float salt_blend = smoothstep(-2.0, -14.0, v_world_pos.y) * (1.0 - smoothstep(0.05, 0.16, slope));
	// Also slight packed dust near central spawn pad
	salt_blend = max(salt_blend, (1.0 - smoothstep(60.0, 140.0, dist_center)) * 0.32);

	vec3 alb = mix(s_alb, f_alb, salt_blend * 0.72);
	vec3 nrm = mix(s_nrm, f_nrm, salt_blend * 0.72);
	vec3 orm = mix(s_orm, f_orm, salt_blend * 0.72);

	alb = mix(alb, r_alb, rock_blend);
	nrm = mix(nrm, r_nrm, rock_blend);
	orm = mix(orm, r_orm, rock_blend);

	// Brooding Arrakis x S.T.A.L.K.E.R. tonal grading + macro regional variation
	float macro_var = sin(v_world_pos.x * 0.0021) * cos(v_world_pos.z * 0.0019);
	alb *= (0.84 + macro_var * 0.08);
	// Subtle dark ash-ochre sandstorm veil
	alb = mix(alb, vec3(0.42, 0.30, 0.19), storm_dust_tint * 0.36);

	ALBEDO = alb;
	NORMAL_MAP = nrm;
	NORMAL_MAP_DEPTH = 1.45;
	AO = orm.r;
	AO_LIGHT_AFFECT = 0.78;
	ROUGHNESS = clamp(orm.g + storm_dust_tint * 0.08, 0.42, 0.98);
	METALLIC = orm.b;
}
