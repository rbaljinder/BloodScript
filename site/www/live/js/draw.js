// Draws a frame with WebGL 2: pkg/ui/linux/shaders.wgsl.inc in GLSL, instance for instance, for the quads, triangles,
// pictures and strokes raktui declares, and the strips of text js/text.js rasterises. Glass, vibrancy and glow, which raktui
// draws nowhere, are left out. Colours are linear and premultiplied, and blend in an sRGB target as they do natively.

const COMMON = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec2 viewport;
uniform float scale;
vec4 ndc(vec2 pt) { return vec4(pt.x / viewport.x * 2.0 - 1.0, pt.y / viewport.y * 2.0 - 1.0, 0.0, 1.0); }
vec2 corner(int v) { return vec2(float((0x1A >> v) & 1), float((0x34 >> v) & 1)); }
`

// The clip table is a texture, two texels to a clip.
const CLIPS = `
uniform sampler2D clips;
uniform int clip_count;
bool clipped(vec4 c, vec2 pt) {
    if (c == vec4(0.0)) return false;
    return !(c.z > 0.0) || !(c.w > 0.0) || pt.x < c.x || pt.x > c.x + c.z || pt.y < c.y || pt.y > c.y + c.w;
}
vec4 clip_rect(int i) { return texelFetch(clips, ivec2((i & 1023) * 2, i >> 10), 0); }
float clip_coverage(int i, vec2 pt, float aa) {
    vec4 c = clip_rect(i);
    if (c == vec4(0.0)) return 1.0;
    vec2 lo = c.xy, hi = c.xy + c.zw;
    if (!(c.z > 0.0 && c.w > 0.0) || !(pt.x >= lo.x && pt.x <= hi.x && pt.y >= lo.y && pt.y <= hi.y)) return 0.0;
    vec4 r = texelFetch(clips, ivec2((i & 1023) * 2 + 1, i >> 10), 0);
    r = mix(vec4(0.0), r, greaterThan(r, vec4(0.01)));
    if (max(max(r.x, r.y), max(r.z, r.w)) <= 0.01) return 1.0;
    vec2 q = max(lo - pt, pt - hi);
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
    if (r.x > 0.0 && pt.x < lo.x + r.x && pt.y < lo.y + r.x) d = max(d, length(pt - (lo + r.x)) - r.x);
    if (r.y > 0.0 && pt.x > hi.x - r.y && pt.y < lo.y + r.y) d = max(d, length(pt - vec2(hi.x - r.y, lo.y + r.y)) - r.y);
    if (r.z > 0.0 && pt.x > hi.x - r.z && pt.y > hi.y - r.z) d = max(d, length(pt - (hi - r.z)) - r.z);
    if (r.w > 0.0 && pt.x < lo.x + r.w && pt.y > hi.y - r.w) d = max(d, length(pt - vec2(lo.x + r.w, hi.y - r.w)) - r.w);
    return clamp(0.5 - d / (2.0 * aa), 0.0, 1.0);
}
float dither(vec2 at) { return (fract(52.9829189 * fract(dot(at, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; }
vec3 dithered(vec2 at, vec4 c) {
    vec3 slope = clamp(2.27488 * pow(max(c.rgb / max(c.a, 1e-6), vec3(0.0031308)), vec3(7.0 / 12.0)), vec3(1.0 / 12.92), vec3(1.0));
    return max(c.rgb + dither(at) * slope * c.a, vec3(0.0));
}
`

const QUAD_VS = COMMON + `
layout(location = 0) in vec4 a_rect;
layout(location = 1) in vec4 a_clip;
layout(location = 2) in uvec2 a_info;
layout(location = 3) in vec4 a_radii;
layout(location = 4) in vec4 a_border;
layout(location = 5) in vec4 a_fill;
layout(location = 6) in vec4 a_ink;
layout(location = 7) in vec4 a_shadow;
out vec2 pt;
flat out vec4 rect, clip, radii, border, fill, ink, shadow;
flat out uvec2 info;
void main() {
    float pad = a_info.x == 0u && a_shadow.x > 0.01 && a_shadow.w > 0.001 ? a_shadow.x * 2.4 + abs(a_shadow.y) + 2.0 : 1.5;
    pt = mix(a_rect.xy - pad, a_rect.xy + a_rect.zw + pad, corner(gl_VertexID));
    gl_Position = ndc(pt);
    rect = a_rect; clip = a_clip; radii = a_radii; border = a_border; fill = a_fill; ink = a_ink; shadow = a_shadow; info = a_info;
}`

const SDF = `
float sdf(vec2 p, vec2 half_size, float r, bool squircle) {
    float min_half = min(half_size.x, half_size.y), rad = min(r, min_half);
    vec2 q = abs(p) - (half_size - rad), qp = max(q, 0.0);
    float outer = length(qp);
    if (squircle && rad > 1.5 && rad < min_half * 0.95 && qp.x > 0.0 && qp.y > 0.0) {
        float e = mix(2.7, 2.0, smoothstep(0.55, 0.95, rad / max(min_half, 1e-4)));
        vec2 n = qp / rad;
        outer = pow(pow(n.x, e) + pow(n.y, e), 1.0 / e) * rad;
    }
    return outer + min(max(q.x, q.y), 0.0) - rad;
}
`

const QUAD_FS = COMMON + CLIPS + SDF + `
in vec2 pt;
flat in vec4 rect, clip, radii, border, fill, ink, shadow;
flat in uvec2 info;
out vec4 colour;
float poly_erf(float x) {
    float a = abs(x), t = 1.0 / (1.0 + 0.3275911 * a);
    return sign(x) * (1.0 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * exp(-a * a));
}
float shadow_box(vec2 p, vec2 half_size, float r, float sigma, bool sharp) {
    float s = max(sigma * 0.5, 0.5), inv_s = 1.0 / (1.41421356 * s);
    vec2 qa = abs(p);
    if (sharp) {
        float gx = 0.5 * (poly_erf((half_size.x - qa.x) * inv_s) + poly_erf((half_size.x + qa.x) * inv_s));
        float gy = 0.5 * (poly_erf((half_size.y - qa.y) * inv_s) + poly_erf((half_size.y + qa.y) * inv_s));
        return clamp(gx * gy, 0.0, 1.0);
    }
    float rad = clamp(r, 0.0, min(half_size.x, half_size.y));
    vec2 q = qa - (half_size - rad);
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rad;
    float base = 0.5 * (1.0 - poly_erf(d * inv_s));
    float delta = 3.0 * s * s / (2.0 * max(rad, 1e-3));
    float arc = 0.6666667 * base + 0.3333333 * (0.5 * (1.0 - poly_erf((d + delta) * inv_s)));
    float w = 0.0;
    if (q.x > 0.0 && q.y > 0.0) w = 1.0;
    else if (q.y > 0.0) w = clamp(0.5 + q.x * (0.5 / s), 0.0, 1.0);
    else if (q.x > 0.0) w = clamp(0.5 + q.y * (0.5 / s), 0.0, 1.0);
    return clamp(mix(base, arc, w), 0.0, 1.0);
}
void main() {
    float aa = 0.5 / max(scale, 1.0), clip_cov = 1.0;
    if ((info.y & 32u) != 0u) {
        clip_cov = clip_coverage(int(info.y >> 16), pt, aa);
        if (clip_cov <= 0.0005) discard;
    } else if (clipped(clip, pt)) discard;
    vec2 half_size = rect.zw * 0.5, p = pt - (rect.xy + half_size);
    vec2 side = p.x > 0.0 ? radii.yz : radii.xw;
    float rad = max(p.y > 0.0 ? side.y : side.x, 0.0);
    float most = max(max(radii.x, radii.y), max(radii.z, radii.w));
    float d = sdf(p, half_size, rad, (info.y & 1u) != 0u);
    float fill_cov = clamp(0.5 - d / (2.0 * aa), 0.0, 1.0);
    if (most <= 0.01) fill_cov = abs(p.x) <= half_size.x && abs(p.y) <= half_size.y ? 1.0 : 0.0;
    if (info.x == 5u) {
        if (fill_cov <= 0.0005) discard;
        vec2 along = clamp((pt - rect.xy) / max(rect.zw, vec2(1.0)), 0.0, 1.0);
        vec4 grad = mix(fill, ink, shadow.x > 0.5 ? along.y : along.x);
        float rim = 0.0;
        if (border.x > 0.01 && shadow.y > 0.001) rim = clamp(shadow.y * clamp(fill_cov - clamp(0.5 - (d + border.x) / (2.0 * aa), 0.0, 1.0), 0.0, 1.0), 0.0, 1.0);
        vec4 c = (vec4(rim) + grad * max(fill_cov - rim, 0.0)) * clip_cov;
        if (c.a <= 0.0005) discard;
        colour = vec4(dithered(gl_FragCoord.xy, c), c.a);
        return;
    }
    if (info.x != 0u) discard;
    vec4 behind = vec4(0.0);
    bool has_shadow = shadow.x > 0.01 && shadow.w > 0.001;
    if (has_shadow) {
        vec2 sp = p - vec2(0.0, shadow.y);
        float s = max(shadow.x * 0.5, 0.5);
        vec2 t = smoothstep(vec2(-s), vec2(s), sp);
        vec4 r = max(radii, vec4(0.0));
        float corner_r = mix(mix(r.x, r.y, t.x), mix(r.w, r.z, t.x), t.y);
        behind.a = shadow_box(sp, half_size, corner_r, shadow.x, most <= 0.01) * shadow.w;
        if (fill.a <= 0.0) behind *= 1.0 - fill_cov;
    }
    vec4 line = vec4(0.0);
    if (border.x > 0.01 && ink.a > 0.001) line = ink * clamp(fill_cov - clamp(0.5 - (d + border.x) / (2.0 * aa), 0.0, 1.0), 0.0, 1.0);
    vec4 box = line + fill * max(fill_cov - line.a, 0.0);
    vec4 c = (box + behind * (1.0 - clamp(box.a, 0.0, 1.0))) * clip_cov;
    if (c.a <= 0.0005) discard;
    if (has_shadow && box.a < 1.0) c.rgb = dithered(gl_FragCoord.xy, c);
    colour = c;
}`

const TRI_VS = COMMON + `
layout(location = 0) in vec4 a_ab;
layout(location = 1) in vec2 a_c;
layout(location = 2) in vec4 a_ink_a;
layout(location = 3) in vec4 a_ink_b;
layout(location = 4) in vec4 a_ink_c;
layout(location = 5) in uint a_clip;
out vec2 pt;
out vec4 ink;
flat out uint clip;
void main() {
    pt = gl_VertexID == 0 ? a_ab.xy : gl_VertexID == 1 ? a_ab.zw : a_c;
    ink = gl_VertexID == 0 ? a_ink_a : gl_VertexID == 1 ? a_ink_b : a_ink_c;
    clip = a_clip;
    gl_Position = ndc(pt);
}`

const TRI_FS = COMMON + CLIPS + `
in vec2 pt;
in vec4 ink;
flat in uint clip;
out vec4 colour;
void main() {
    float clip_cov = clip == 0xFFFFFFFFu ? 1.0 : clip_coverage(int(clip & 0xFFFFu), pt, 0.5 / max(scale, 1.0));
    if (clip_cov <= 0.0005) discard;
    colour = ink * clip_cov;
}`

const IMAGE_VS = COMMON + `
layout(location = 0) in vec4 a_rect;
layout(location = 1) in vec4 a_clip;
layout(location = 2) in vec4 a_uv;
layout(location = 3) in vec4 a_tint;
layout(location = 4) in uint a_flags;
out vec2 pt;
out vec2 uv;
flat out vec4 clip, tint;
flat out uint flags;
void main() {
    vec2 o = corner(gl_VertexID);
    pt = a_rect.xy + o * a_rect.zw;
    uv = mix(a_uv.xy, a_uv.zw, o);
    clip = a_clip; tint = a_tint; flags = a_flags;
    gl_Position = ndc(pt);
}`

const IMAGE_FS = COMMON + CLIPS + `
uniform sampler2D picture;
in vec2 pt;
in vec2 uv;
flat in vec4 clip, tint;
flat in uint flags;
out vec4 colour;
void main() {
    float clip_cov = 1.0;
    if ((flags & 32u) != 0u) {
        clip_cov = clip_coverage(int(flags >> 16), pt, 0.5 / max(scale, 1.0));
        if (clip_cov <= 0.0005) discard;
    } else if (clipped(clip, pt)) discard;
    vec4 c = textureLod(picture, uv, 0.0);
    colour = vec4(c.rgb * c.a, c.a) * tint * clip_cov;
    if (colour.a <= 0.0005) discard;
}`

const STROKE_VS = COMMON + `
layout(location = 0) in vec4 a_ctrl;
layout(location = 1) in vec4 a_end;
layout(location = 2) in vec4 a_arc;
layout(location = 3) in vec4 a_ink;
layout(location = 4) in uvec4 a_info;
out vec2 pt;
flat out vec4 ctrl, end_w, arc, ink;
flat out uvec4 info;
void main() {
    float pad = a_end.z + 2.0;
    vec2 lo, hi;
    if (a_info.w == 2u) { lo = a_ctrl.xy - (a_end.x + pad); hi = a_ctrl.xy + (a_end.x + pad); }
    else { lo = min(a_ctrl.xy, min(a_ctrl.zw, a_end.xy)) - pad; hi = max(a_ctrl.xy, max(a_ctrl.zw, a_end.xy)) + pad; }
    pt = mix(lo, hi, corner(gl_VertexID));
    gl_Position = ndc(pt);
    ctrl = a_ctrl; end_w = a_end; arc = a_arc; ink = a_ink; info = a_info;
}`

const STROKE_FS = COMMON + CLIPS + `
in vec2 pt;
flat in vec4 ctrl, end_w, arc, ink;
flat in uvec4 info;
out vec4 colour;
vec2 bezier_at(vec2 a, vec2 b, vec2 c, float t) { float m = 1.0 - t; return m * m * a + 2.0 * m * t * b + t * t * c; }
float bezier_t(vec2 p, vec2 a, vec2 b, vec2 c) {
    float t = 0.5;
    for (int i = 0; i < 5; i++) {
        vec2 db = 2.0 * (1.0 - t) * (b - a) + 2.0 * t * (c - b);
        t = clamp(t - dot(bezier_at(a, b, c, t) - p, db) / (dot(db, db) + 1e-5), 0.0, 1.0);
    }
    return t;
}
float speed_int(float x, float d2, float eps) {
    float r = sqrt(x * x + d2), lt = 0.0;
    if (d2 > eps) lt = d2 * sign(x) * log(max((abs(x) + r) / sqrt(d2), 1.0));
    return 0.5 * (x * r + lt);
}
float arc_len(vec2 a, vec2 b, float t) {
    float c2 = dot(a, a), a2 = dot(b, b);
    if (a2 <= 1e-4 * c2) return t * length(a + (0.5 * t) * b);
    float sa = sqrt(a2), u0 = dot(a, b) / sa, u1 = u0 + sa * t, d2 = max(c2 - u0 * u0, 0.0), eps = 1e-10 * max(c2, a2);
    return max((speed_int(u1, d2, eps) - speed_int(u0, d2, eps)) / sa, 0.0);
}
float t_for(vec2 a, vec2 b, float total, float s) {
    if (s <= 0.0 || s >= 1.0 || total <= 1e-6) return s;
    float goal = s * total, lo = 0.0, hi = 1.0, t = s;
    for (int i = 0; i < 6; i++) {
        float err = arc_len(a, b, t) - goal;
        if (abs(err) <= 1e-5 * total) return t;
        if (err < 0.0) lo = t; else hi = t;
        float spd = length(a + t * b), cand = spd > 1e-5 ? t - err / spd : 0.5 * (lo + hi);
        t = cand > lo && cand < hi ? cand : 0.5 * (lo + hi);
    }
    return t;
}
void main() {
    float hw = end_w.z, len = end_w.w, aa = 0.75 / max(scale, 1.0), clip_cov = 1.0;
    if (info.x != 0xFFFFFFFFu) {
        clip_cov = clip_coverage(int(info.x), pt, 0.5 / max(scale, 1.0));
        if (clip_cov <= 0.0005) discard;
    }
    vec2 p = pt, p0 = ctrl.xy, p1 = ctrl.zw, p2 = end_w.xy;
    float s0 = arc.x, s1 = arc.y, feather = arc.z, period = arc.w;
    bool dashed = (info.z & 16u) != 0u && period > 0.01, is_arc = info.w == 2u, by_len = false;
    float a0 = ctrl.z, sweep = ctrl.w - a0, d, t, total = 0.0;
    vec2 ba = vec2(0.0), bb = vec2(0.0);
    if (is_arc) {
        vec2 v = p - p0;
        d = abs(length(v) - end_w.x);
        float ang = dot(v, v) >= 1e-12 ? atan(v.y, v.x) : a0, rel = ang - a0;
        rel -= 6.2831853 * trunc(rel / 6.2831853);
        if (sweep >= 0.0) { if (rel < 0.0) rel += 6.2831853; } else if (rel > 0.0) rel -= 6.2831853;
        t = sweep == 0.0 ? 0.0 : rel / sweep;
    } else {
        t = bezier_t(p, p0, p1, p2);
        d = length(p - bezier_at(p0, p1, p2, t));
    }
    float raw = t;
    if (!is_arc && (s0 > 0.0 || s1 < 1.0 || feather > 0.01 || dashed)) {
        ba = p1 - p0;
        bb = p0 - 2.0 * p1 + p2;
        if (dot(bb, bb) > 1e-4 * dot(ba, ba)) {
            total = arc_len(ba, bb, 1.0);
            if (total > 1e-6) {
                by_len = true;
                t = raw <= 0.0 ? 0.0 : raw >= 1.0 ? 1.0 : clamp(arc_len(ba, bb, raw) / total, 0.0, 1.0);
            }
        }
    }
    if ((info.z & 1u) != 0u) {
        vec2 e0, e1;
        if (is_arc) {
            e0 = p0 + end_w.x * vec2(cos(a0 + sweep * s0), sin(a0 + sweep * s0));
            e1 = p0 + end_w.x * vec2(cos(a0 + sweep * s1), sin(a0 + sweep * s1));
        } else {
            e0 = bezier_at(p0, p1, p2, by_len ? t_for(ba, bb, total, s0) : s0);
            e1 = bezier_at(p0, p1, p2, by_len ? t_for(ba, bb, total, s1) : s1);
        }
        float d0 = length(p - e0), d1 = length(p - e1), cap = min(d0, d1);
        if (t < s0 || t > s1) {
            if (cap > hw + aa) discard;
            d = cap;
            t = d0 <= d1 ? s0 : s1;
        } else d = min(d, cap);
    } else {
        if (t < s0 || t > s1) discard;
        if (!is_arc) {
            if (s0 <= 0.0 && raw <= 0.0) {
                vec2 g = p1 - p0;
                if (dot(g, g) < 1e-8) g = p2 - p0;
                if (dot(p - p0, g) < 0.0) discard;
            }
            if (s1 >= 1.0 && raw >= 1.0) {
                vec2 g = p2 - p1;
                if (dot(g, g) < 1e-8) g = p2 - p0;
                if (dot(p - p2, g) > 0.0) discard;
            }
        }
    }
    float cov = clamp((hw + 0.5 * aa - d) / max(aa, 1e-4), 0.0, 1.0) * clip_cov;
    if (cov <= 0.002) discard;
    float fade = 1.0;
    if (feather > 0.01) {
        fade = clamp((t - s0) * max(len * scale, 1e-3) / feather, 0.0, 1.0);
        fade *= fade;
    }
    if (dashed && fract(t * len / period) > float(info.y) / 255.0) discard;
    vec4 c = ink * cov * fade;
    if (c.a <= 0.0005) discard;
    if (feather > 0.01) c.rgb = dithered(gl_FragCoord.xy, c);
    colour = c;
}`

const TEXT_VS = COMMON + `
layout(location = 0) in vec4 a_at;
layout(location = 1) in vec2 a_cell;
layout(location = 2) in vec4 a_ink;
layout(location = 3) in uint a_clip;
out vec2 pt;
out vec2 cell;
flat out vec4 ink;
flat out vec2 part, size, from;
flat out uint clip;
void main() {
    vec2 o = corner(gl_VertexID), px = floor(a_at.xy);
    part = a_at.xy - px;
    size = a_at.zw;
    cell = o * (size + ceil(part));
    pt = (px + cell) / scale;
    from = a_cell; ink = a_ink; clip = a_clip;
    gl_Position = ndc(pt);
}`

const TEXT_FS = COMMON + CLIPS + `
uniform sampler2D atlas;
in vec2 pt;
in vec2 cell;
flat in vec4 ink;
flat in vec2 part, size, from;
flat in uint clip;
out vec4 colour;
float encode(float l) { return l <= 0.0031308 ? l * 12.92 : 1.055 * pow(max(l, 0.0031308), 1.0 / 2.4) - 0.055; }
float decode(float c) { return c <= 0.04045 ? c / 12.92 : pow(max(c + 0.055, 0.09545) / 1.055, 2.4); }
float against(float a, float ink_lin, float ink_srgb, float ground) {
    float bg = decode(ground), by = ink_lin - bg;
    if (abs(by) < 0.02) return a;
    return clamp((decode(mix(ground, ink_srgb, a)) - bg) / by, 0.0, 1.0);
}
float texel(ivec2 at) {
    if (any(lessThan(at, ivec2(0))) || any(greaterThanEqual(at, ivec2(size)))) return 0.0;
    return texelFetch(atlas, ivec2(from) + at, 0).r;
}
void main() {
    float held = 1.0;
    int slot = int(clip & 0xFFFFu);
    if (slot < clip_count) {
        held = clip_coverage(slot, pt, 0.5 / max(scale, 1.0));
        if (held <= 0.0005) discard;
        uint feather = (clip >> 16) & 0x3FFFu;
        if (feather != 0u) {
            vec4 box = clip_rect(slot);
            held *= clamp(min(pt.y - box.y, box.y + box.w - pt.y) * (64.0 / float(feather)), 0.0, 1.0);
        }
    }
    ivec2 at = ivec2(cell);
    float cov = texel(at);
    if (part.x > 0.0 || part.y > 0.0)
        cov = mix(mix(cov, texel(at - ivec2(1, 0)), part.x), mix(texel(at - ivec2(0, 1)), texel(at - 1), part.x), part.y);
    if (cov <= 0.002) discard;
    float lum = clamp(dot(ink.rgb / max(ink.a, 1e-6), vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0), lum_s = encode(lum);
    uint ground = clip >> 30;
    float a = ground == 1u ? against(cov, lum, lum_s, 0.94) : ground == 2u ? against(cov, lum, lum_s, 0.06) : ground == 3u ? against(cov, lum, lum_s, 0.5)
        : mix(against(cov, lum, lum_s, 0.94), against(cov, lum, lum_s, 0.06), smoothstep(0.35, 0.65, lum_s));
    a *= held;
    if (a <= 0.002) discard;
    colour = ink * a;
}`

// What lies under a scrim, out of focus as `backdrop-filter: blur(4px)` has it: blurred at half the size, across and then down, in the
// colours as they are written, not in light, for that is how a browser does it. And then laid under each box that asks for it.
const BLUR_FS = `#version 300 es
precision highp float;
uniform highp sampler2D drawn;
uniform vec2 along;
uniform float spread;
uniform bool first;
out vec4 colour;
vec3 written(vec3 c) { return first ? mix(1.055 * pow(max(c, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055, c * 12.92, lessThanEqual(c, vec3(0.0031308))) : c; }
void main() {
    vec2 at = gl_FragCoord.xy * (first ? 2.0 : 1.0) / vec2(textureSize(drawn, 0));
    vec3 sum = written(texture(drawn, at).rgb);
    float all = 1.0;
    for (float i = 1.0; i <= ceil(spread * 3.0); i++) {
        float w = exp(-i * i / (2.0 * spread * spread));
        sum += w * (written(texture(drawn, at + along * i).rgb) + written(texture(drawn, at - along * i).rgb));
        all += 2.0 * w;
    }
    colour = vec4(sum / all, 1.0);
}`

const FROST_FS = COMMON + CLIPS + SDF + `
in vec2 pt;
flat in vec4 rect, clip, radii, border, fill, ink, shadow;
flat in uvec2 info;
uniform sampler2D drawn;
uniform vec2 size;
out vec4 colour;
void main() {
    float aa = 0.5 / max(scale, 1.0), cov = 1.0;
    if ((info.y & 32u) != 0u) cov = clip_coverage(int(info.y >> 16), pt, aa);
    else if (clipped(clip, pt)) discard;
    vec2 half_size = rect.zw * 0.5, p = pt - (rect.xy + half_size);
    vec2 side = p.x > 0.0 ? radii.yz : radii.xw;
    cov *= clamp(0.5 - sdf(p, half_size, max(p.y > 0.0 ? side.y : side.x, 0.0), (info.y & 1u) != 0u) / (2.0 * aa), 0.0, 1.0) * border.w;
    if (cov <= 0.0005) discard;
    vec3 c = texture(drawn, gl_FragCoord.xy / size).rgb;
    c = mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, lessThanEqual(c, vec3(0.04045)));
    colour = vec4(dithered(gl_FragCoord.xy, vec4(c, 1.0)) * cov, cov);
}`

const SHOW_VS = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`

const SHOW_FS = `#version 300 es
precision highp float;
uniform highp sampler2D drawn;
out vec4 colour;
void main() {
    ivec2 size = textureSize(drawn, 0), at = ivec2(gl_FragCoord.xy);
    vec3 c = texelFetch(drawn, ivec2(at.x, size.y - 1 - at.y), 0).rgb;
    colour = vec4(mix(1.055 * pow(max(c, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055, c * 12.92, lessThanEqual(c, vec3(0.0031308))), 1.0);
}`

// Each kind's bytes: [location, components, type, offset]; whole numbers stay whole.
const F = 'FLOAT', H = 'HALF_FLOAT', U = 'UNSIGNED_INT'
const KINDS = {
  quad: { stride: 80, verts: 6, layout: [[0, 4, F, 0], [1, 4, F, 16], [2, 2, U, 32], [3, 4, H, 40], [4, 4, H, 48], [5, 4, H, 56], [6, 4, H, 64], [7, 4, H, 72]],
    flags: 9, clip: (w, i) => w[i + 9] & 32 ? w[i + 9] >>> 16 : -1 },
  tri: { stride: 64, verts: 3, layout: [[0, 4, F, 0], [1, 2, F, 16], [2, 4, H, 24], [3, 4, H, 32], [4, 4, H, 40], [5, 1, U, 48]],
    flags: 13, clip: (w, i) => w[i + 12] === 0xffffffff ? -1 : w[i + 12] },
  image: { stride: 64, verts: 6, layout: [[0, 4, F, 0], [1, 4, F, 16], [2, 4, F, 32], [3, 4, H, 48], [4, 1, U, 60]],
    flags: 15, clip: (w, i) => w[i + 15] & 32 ? w[i + 15] >>> 16 : -1 },
  stroke: { stride: 64, verts: 6, layout: [[0, 4, F, 0], [1, 4, F, 16], [2, 4, H, 32], [3, 4, H, 40], [4, 4, U, 48]],
    flags: 14, clip: (w, i) => w[i + 12] === 0xffffffff ? -1 : w[i + 12] },
  text: { stride: 44, verts: 6, layout: [[0, 4, F, 0], [1, 2, F, 16], [2, 4, F, 24], [3, 1, U, 40]] },
}
const OVERLAY = 4
const CLIP_ROW = 1024

// The order instances are drawn in: the window, then what lies over it, each by its bands. `spans` holds, for each
// layer * 256 + band, the first instance and how many.
function sort(kind, words, n, clips) {
  const step = kind.stride / 4, keys = new Uint16Array(n), counts = new Map()
  let straight = true, last = 0
  for (let k = 0, i = 0; k < n; k++, i += step) {
    const flags = words[i + kind.flags], clip = kind.clip(words, i)
    if (clip >= clips) { keys[k] = 0xffff; straight = false; continue }
    const key = (flags & OVERLAY ? 256 : 0) + (flags >>> 8 & 255)
    keys[k] = key
    if (key < last) straight = false
    last = key
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const spans = new Map()
  let at = 0
  for (const key of [...counts.keys()].sort((a, b) => a - b)) { spans.set(key, [at, counts.get(key)]); at += counts.get(key) }
  if (straight) return { words, spans, n }
  const out = new Uint32Array(at * step), next = new Map([...spans].map(([key, [first]]) => [key, first]))
  for (let k = 0; k < n; k++) {
    if (keys[k] === 0xffff) continue
    const to = next.get(keys[k])
    next.set(keys[k], to + 1)
    out.set(words.subarray(k * step, (k + 1) * step), to * step)
  }
  return { words: out, spans, n: at }
}

const FROST = 16, SOFT = 4
const calm = globalThis.matchMedia?.('(prefers-reduced-transparency: reduce)')

// The boxes over the page that blur it, if any.
function frosted(quads) {
  const out = []
  if (!calm?.matches) for (let i = 0; i < quads.length; i += 20) if ((quads[i + 9] & (FROST | OVERLAY)) === (FROST | OVERLAY)) out.push(...quads.subarray(i, i + 20))
  return out.length ? new Uint32Array(out) : null
}

export function painter(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false })
  if (!gl) throw Error('This browser has no WebGL 2')
  const shader = (type, text) => {
    const s = gl.createShader(type)
    gl.shaderSource(s, text)
    gl.compileShader(s)
    return s
  }
  const program = (vs, fs) => {
    const p = gl.createProgram(), parts = [shader(gl.VERTEX_SHADER, vs), shader(gl.FRAGMENT_SHADER, fs)]
    for (const s of parts) gl.attachShader(p, s)
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) + parts.map(s => gl.getShaderInfoLog(s)).join('\n'))
    const at = {}
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const { name } = gl.getActiveUniform(p, i)
      at[name] = gl.getUniformLocation(p, name)
    }
    return { p, at }
  }
  const sources = { quad: [QUAD_VS, QUAD_FS], tri: [TRI_VS, TRI_FS], image: [IMAGE_VS, IMAGE_FS], stroke: [STROKE_VS, STROKE_FS], text: [TEXT_VS, TEXT_FS] }
  const texture = (wrap, filter) => {
    const t = gl.createTexture()
    // A unit nothing draws from, so making one leaves the bound ones be.
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, t)
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap], [gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    return t
  }
  const pictures = new Map()
  let kinds, show, blur, clipTex, clipRows, atlas, atlasW, atlasH, targets = new Map()

  function begin() {
    kinds = {}
    for (const name in sources) {
      const vao = gl.createVertexArray(), buffer = gl.createBuffer()
      gl.bindVertexArray(vao)
      for (const [loc] of KINDS[name].layout) { gl.enableVertexAttribArray(loc); gl.vertexAttribDivisor(loc, 1) }
      kinds[name] = { ...KINDS[name], ...program(...sources[name]), vao, buffer }
    }
    show = { ...program(SHOW_VS, SHOW_FS), vao: gl.createVertexArray() }
    blur = null
    clipTex = texture(gl.CLAMP_TO_EDGE, gl.NEAREST)
    clipRows = 0
    atlas = texture(gl.CLAMP_TO_EDGE, gl.NEAREST)
    atlasW = atlasH = 0
    targets.clear()
  }
  begin()

  // What window `id` is drawn into, `w` by `h` pixels.
  function into(id, w, h) {
    let t = targets.get(id)
    if (t?.w === w && t.h === h) return t
    release(id)
    t = { w, h, tex: texture(gl.CLAMP_TO_EDGE, gl.NEAREST), frame: gl.createFramebuffer() }
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.SRGB8_ALPHA8, w, h)
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0)
    targets.set(id, t)
    return t
  }

  function release(id) {
    const t = targets.get(id)
    if (!t) return
    gl.deleteTexture(t.tex)
    gl.deleteFramebuffer(t.frame)
    targets.delete(id)
  }

  // Blurs what is drawn in `t` so far and lays it under the boxes in `words`. Made at the first of them: most pages have none.
  function lay(t, words, scale, uniforms) {
    if (!blur) {
      const vao = gl.createVertexArray()
      gl.bindVertexArray(vao)
      for (const [loc] of KINDS.quad.layout) { gl.enableVertexAttribArray(loc); gl.vertexAttribDivisor(loc, 1) }
      blur = { ...program(SHOW_VS, BLUR_FS), box: { ...KINDS.quad, ...program(QUAD_VS, FROST_FS), vao, buffer: gl.createBuffer() }, w: 0, h: 0, on: [] }
    }
    const w = t.w + 1 >> 1, h = t.h + 1 >> 1
    if (blur.w !== w || blur.h !== h) {
      for (const o of blur.on) { gl.deleteTexture(o.tex); gl.deleteFramebuffer(o.frame) }
      blur.on = [0, 1].map(() => {
        const o = { tex: texture(gl.CLAMP_TO_EDGE, gl.LINEAR), frame: gl.createFramebuffer() }
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h)
        gl.bindFramebuffer(gl.FRAMEBUFFER, o.frame)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.tex, 0)
        return o
      })
      blur.w = w
      blur.h = h
    }
    gl.disable(gl.BLEND)
    gl.viewport(0, 0, w, h)
    gl.useProgram(blur.p)
    gl.uniform1i(blur.at.drawn, 3)
    gl.uniform1f(blur.at.spread, SOFT * scale / 2)
    gl.bindVertexArray(show.vao)
    gl.activeTexture(gl.TEXTURE3)
    for (const first of [true, false]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, blur.on[first ? 0 : 1].frame)
      gl.bindTexture(gl.TEXTURE_2D, first ? t.tex : blur.on[0].tex)
      if (first) for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR)
      gl.uniform1i(blur.at.first, first)
      gl.uniform2f(blur.at.along, first ? 2 / t.w : 0, first ? 0 : 1 / h)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    gl.bindTexture(gl.TEXTURE_2D, blur.on[1].tex)
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame)
    gl.viewport(0, 0, t.w, t.h)
    gl.enable(gl.BLEND)
    put(blur.box, words)
    uniforms(blur.box)
    gl.uniform1i(blur.box.at.drawn, 3)
    gl.uniform2f(blur.box.at.size, t.w, t.h)
    draw(blur.box, 0, words.length / 20)
  }

  function put(kind, words) {
    gl.bindBuffer(gl.ARRAY_BUFFER, kind.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, words, gl.STREAM_DRAW)
  }

  // WebGL 2 has no first instance to name, so a span is drawn by pointing the attributes at it.
  function draw(kind, first, count) {
    gl.useProgram(kind.p)
    gl.bindVertexArray(kind.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, kind.buffer)
    for (const [loc, n, type, offset] of kind.layout) {
      const from = first * kind.stride + offset
      if (type === U) gl.vertexAttribIPointer(loc, n, gl.UNSIGNED_INT, kind.stride, from)
      else gl.vertexAttribPointer(loc, n, gl[type], false, kind.stride, from)
    }
    gl.drawArraysInstanced(gl.TRIANGLES, 0, kind.verts, count)
  }

  function upload(p) {
    p.tex = texture(gl.CLAMP_TO_EDGE, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, p.w, p.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, p.rgba)
  }

  function drawImages(words, first, count) {
    for (let i = first, end = first + count, j; i < end; i = j) {
      const id = words[i * 16 + 14]
      for (j = i + 1; j < end && words[j * 16 + 14] === id; j++);
      const picture = pictures.get(id)
      if (!picture) continue
      gl.activeTexture(gl.TEXTURE2)
      gl.bindTexture(gl.TEXTURE_2D, picture.tex)
      draw(kinds.image, i, j - i)
    }
  }

  return {
    gl,
    // A context that comes back has lost everything; the pictures are put in it again.
    restore() { begin(); for (const [id, p] of pictures) p.rgba ? upload(p) : pictures.delete(id) },
    picture(id, rgba, pw, ph) {
      const p = { rgba: rgba.slice(), w: pw, h: ph, tex: null }
      gl.deleteTexture(pictures.get(id)?.tex ?? null)
      pictures.set(id, p)
      upload(p)
    },
    // The part of window `from` at `x`, `y` as a picture; false where nothing was drawn yet.
    part(id, from, x, y, w, h) {
      const t = targets.get(from)
      let p = pictures.get(id)
      if (!t || x + w > t.w || y + h > t.h) return false
      if (!p || p.rgba || p.w !== w || p.h !== h) {
        gl.deleteTexture(p?.tex ?? null)
        pictures.set(id, p = { rgba: null, w, h, tex: texture(gl.CLAMP_TO_EDGE, gl.LINEAR) })
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.SRGB8_ALPHA8, w, h)
      }
      gl.activeTexture(gl.TEXTURE3)
      gl.bindTexture(gl.TEXTURE_2D, p.tex)
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame)
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, x, y, w, h)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      return true
    },
    drop(id) { gl.deleteTexture(pictures.get(id)?.tex ?? null); pictures.delete(id) },
    release,
    // Tells `done` the colour at the canvas's corner. Asked right after a frame, and answered once the frame is drawn: to wait
    // for that here would hold up the page.
    corner(done) {
      const t = targets.get(1), into = gl.createBuffer(), px = new Uint8Array(4)
      gl.bindFramebuffer(gl.FRAMEBUFFER, t?.frame ?? null)
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, into)
      gl.bufferData(gl.PIXEL_PACK_BUFFER, 4, gl.STREAM_READ)
      gl.readPixels(0, t ? 0 : canvas.height - 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, 0)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
      const drawn = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
      const look = () => {
        if (gl.isContextLost()) return
        if (gl.getSyncParameter(drawn, gl.SYNC_STATUS) !== gl.SIGNALED) return void setTimeout(look, 30)
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, into)
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px)
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
        gl.deleteSync(drawn)
        gl.deleteBuffer(into)
        done(`rgb(${px[0]} ${px[1]} ${px[2]})`)
      }
      setTimeout(look, 30)
    },
    // Window `id`'s picture, blue first and from the top down, as every host gives it; false where nothing was drawn yet.
    read(id, out) {
      const t = targets.get(id)
      if (!t || out.length < t.w * t.h * 4) return false
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame)
      gl.readPixels(0, 0, t.w, t.h, gl.RGBA, gl.UNSIGNED_BYTE, out)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      return t
    },
    // One strip of letters into the atlas, a byte to a pixel.
    strip(x, y, sw, sh, bytes, width, height) {
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, atlas)
      if (atlasW !== width || atlasH !== height) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, atlasW = width, atlasH = height, 0, gl.RED, gl.UNSIGNED_BYTE, null)
      }
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, sw, sh, gl.RED, gl.UNSIGNED_BYTE, bytes)
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    },
    // `f.quads`, `tris`, `images` and `strokes` are words as the toolkit wrote them; `f.clips` the frame's clips and, after
    // `f.own` of them, the text's; `f.text` the strips, already in order, with their own spans.
    // Drawn for window `id`, `w` by `h` pixels, and shown in the canvas where `id` is 1.
    frame(id, w, h, f, scale) {
      const t = into(id, w, h)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, clipTex)
      const clips = f.clips.length / 8, rows = Math.max(1, Math.ceil(clips / CLIP_ROW))
      if (rows > clipRows) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, CLIP_ROW * 2, clipRows = rows, 0, gl.RGBA, gl.FLOAT, null)
      for (let y = 0; y * CLIP_ROW < clips; y++) {
        const part = f.clips.subarray(y * CLIP_ROW * 8, Math.min(clips, (y + 1) * CLIP_ROW) * 8)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, part.length / 4, 1, gl.RGBA, gl.FLOAT, part)
      }
      const sorted = {}, bands = new Set(f.text.spans.keys())
      for (const [name, words] of [['quad', f.quads], ['tri', f.tris], ['image', f.images], ['stroke', f.strokes]]) {
        const s = sorted[name] = sort(KINDS[name], words, words.length * 4 / KINDS[name].stride, f.own)
        if (s.n) put(kinds[name], s.words)
        for (const key of s.spans.keys()) bands.add(key)
      }
      if (f.text.words.length) put(kinds.text, f.text.words)

      gl.bindFramebuffer(gl.FRAMEBUFFER, t.frame)
      gl.viewport(0, 0, w, h)
      gl.clearColor(0.0080232, 0.0080232, 0.0091341, 1)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      const uniforms = k => {
        gl.useProgram(k.p)
        gl.uniform2f(k.at.viewport, w / scale, h / scale)
        gl.uniform1f(k.at.scale, scale)
        gl.uniform1i(k.at.clips, 0)
        gl.uniform1i(k.at.clip_count, clips)
        if (k.at.atlas) gl.uniform1i(k.at.atlas, 1)
        if (k.at.picture) gl.uniform1i(k.at.picture, 2)
      }
      for (const k of Object.values(kinds)) uniforms(k)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, atlas)
      let under = frosted(f.quads)
      for (const key of [...bands].sort((a, b) => a - b)) {
        if (under && key > 255) { lay(t, under, scale, uniforms); under = null }
        const span = name => sorted[name].spans.get(key)
        if (span('quad')) draw(kinds.quad, ...span('quad'))
        if (span('tri')) draw(kinds.tri, ...span('tri'))
        if (span('image')) drawImages(sorted.image.words, ...span('image'))
        if (span('stroke')) draw(kinds.stroke, ...span('stroke'))
        if (f.text.spans.has(key)) draw(kinds.text, ...f.text.spans.get(key))
      }

      gl.bindVertexArray(null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.disable(gl.BLEND)
      if (id !== 1) return
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, t.tex)
      gl.useProgram(show.p)
      gl.uniform1i(show.at.drawn, 0)
      gl.bindVertexArray(show.vao)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.bindVertexArray(null)
    },
  }
}
