shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_disabled, diffuse_burley, specular_schlick_ggx;

uniform sampler2D tread_albedo : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D tread_normal : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D tread_orm : hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable;
uniform vec2 uv_scale = vec2(1.0, 1.0);
uniform float scroll_offset = 0.0;

void fragment() {
	vec2 uv = UV * uv_scale + vec2(0.0, scroll_offset);
	vec3 alb = texture(tread_albedo, uv).rgb;
	vec3 nrm = texture(tread_normal, uv).rgb;
	vec3 orm = texture(tread_orm, uv).rgb;
	ALBEDO = alb;
	NORMAL_MAP = nrm;
	NORMAL_MAP_DEPTH = 1.45;
	AO = orm.r;
	AO_LIGHT_AFFECT = 0.72;
	ROUGHNESS = orm.g;
	METALLIC = orm.b;
}
