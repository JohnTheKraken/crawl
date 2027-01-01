shader_type spatial;
render_mode blend_mix, depth_draw_never, cull_back, diffuse_lambert, specular_disabled;

// Volumetric 3D billowing diesel/biofuel exhaust cloud shader for CRAWL v2.6.0.
// Displaces multi-lobe 3D cloud geometry with animated 3D world-space billows,
// shades sunlit Arrakis desert tops vs deep charcoal soot undersides, adds hot
// stack-mouth combustion under-glow, and feathers silhouettes softly via Fresnel + 3D noise.

uniform vec4 core_color : source_color = vec4(0.07, 0.065, 0.06, 0.94);
uniform vec4 sunlit_color : source_color = vec4(0.32, 0.25, 0.19, 0.94);
uniform vec4 ember_color : source_color = vec4(1.0, 0.36, 0.08, 1.0);
uniform float cloud_opacity : hint_range(0.0, 1.0) = 0.88;
uniform float ember_glow : hint_range(0.0, 1.5) = 0.0;
uniform float billow_amp : hint_range(0.0, 0.65) = 0.28;
uniform float cloud_seed = 0.0;
uniform vec3 sun_dir = vec3(0.45, 0.72, -0.52);

varying vec3 v_world_pos;
varying vec3 v_world_nrm;
varying float v_billow_h;

float wave_noise3(vec3 p) {
	float n1 = sin(p.x * 1.35 + p.y * 0.95) * cos(p.z * 1.25 - p.y * 0.85);
	float n2 = sin(p.y * 2.45 + p.z * 1.95 - p.x * 1.65) * 0.55;
	float n3 = cos(p.x * 3.80 - p.z * 3.20 + p.y * 2.90) * 0.28;
	return (n1 + n2 + n3) / 1.83;
}

void vertex() {
	vec3 wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float t = TIME * 0.72 + cloud_seed * 6.2831;
	vec3 sample_p = VERTEX * 2.15 + vec3(cloud_seed * 11.3, -t * 0.85, cloud_seed * 7.1);
	float disp = wave_noise3(sample_p);
	vec3 pushed = VERTEX + NORMAL * (disp * billow_amp);
	VERTEX = pushed;
	v_billow_h = disp * 0.5 + 0.5;
	v_world_pos = (MODEL_MATRIX * vec4(pushed, 1.0)).xyz;
	v_world_nrm = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}

void fragment() {
	vec3 wn = normalize(v_world_nrm);
	vec3 sdir = normalize(sun_dir);
	float sun_ndl = clamp(dot(wn, sdir) * 0.5 + 0.5, 0.0, 1.0);
	float sky_up = clamp(wn.y * 0.5 + 0.5, 0.0, 1.0);

	// 3D rolling turbulent soot detail across cloud surface
	float t = TIME * 0.55 + cloud_seed * 4.7;
	float fbm = wave_noise3(v_world_pos * 0.19 + vec3(0.0, -t, cloud_seed * 3.1)) * 0.5 + 0.5;
	float shade_t = clamp(sun_ndl * 0.65 + sky_up * 0.25 + (v_billow_h - 0.5) * 0.35 + (fbm - 0.5) * 0.22, 0.0, 1.0);

	// Dense dark soot belly -> warm sunlit ochre-gray billowing crown
	vec3 smoke_rgb = mix(core_color.rgb, sunlit_color.rgb, smoothstep(0.18, 0.92, shade_t));

	// Soft volumetric Fresnel edge feathering so 3D cloud volumes blend seamlessly into sky!
	float ndv = clamp(dot(normalize(NORMAL), normalize(VIEW)), 0.0, 1.0);
	float edge_soft = smoothstep(0.08, 0.62, ndv + (fbm - 0.45) * 0.30);
	float alpha = clamp(cloud_opacity * edge_soft, 0.0, 0.96);

	ALBEDO = smoke_rgb;
	ROUGHNESS = 0.98;
	METALLIC = 0.0;
	// Warm exhaust-mouth combustion under-glow cooling quickly as cloud rises
	float under_hot = clamp((1.0 - sky_up) * 0.75 + fbm * 0.35, 0.0, 1.0);
	EMISSION = ember_color.rgb * (ember_glow * under_hot * 1.45);
	ALPHA = alpha;
}
