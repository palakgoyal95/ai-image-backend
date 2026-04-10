from collections import deque

import cv2
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageOps


STYLE_PRESETS = {
    "original": "Keep the natural look",
    "professional": "Balanced tone with a clean studio finish",
    "editorial": "Sharper contrast and magazine-style color",
    "cinematic": "Cooler shadows with a dramatic grade",
    "dreamy": "Soft contrast with warm highlights",
}


BACKGROUND_PRESETS = {
    "keep": "Keep the existing background",
    "transparent": "Transparent cut-out",
    "studio": "Soft studio gradient",
    "sunset": "Warm creative gradient",
    "blur": "Blurred version of the original background",
    "solid": "Solid custom color",
}

OUTFIT_PRESETS = {
    "keep": "Keep the current shirt or dress",
    "charcoal": "Deep charcoal outfit",
    "navy": "Rich navy outfit",
    "emerald": "Emerald green outfit",
    "burgundy": "Burgundy outfit",
    "ivory": "Soft ivory outfit",
    "custom": "Custom outfit color",
}


class SubjectIsolationError(ValueError):
    """Raised when the extracted foreground does not look like one clear subject."""


FACE_CASCADE = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")


def hex_to_rgb(value):
    cleaned = (value or "#d7efe8").strip().lstrip("#")
    if len(cleaned) != 6:
        cleaned = "d7efe8"
    return tuple(int(cleaned[index:index + 2], 16) for index in (0, 2, 4))


def clamp(value, minimum, maximum):
    return max(minimum, min(maximum, value))


def outfit_color_from_mode(mode, custom_color=None):
    palette = {
        "charcoal": (54, 63, 79),
        "navy": (33, 63, 122),
        "emerald": (18, 125, 105),
        "burgundy": (127, 29, 59),
        "ivory": (236, 229, 214),
        "custom": hex_to_rgb(custom_color or "#334155"),
    }
    return palette.get(mode)


def detect_primary_face_box(image, max_side=960):
    rgb_image = image.convert("RGB")
    width, height = rgb_image.size
    scale = max(width, height) / max_side if max(width, height) > max_side else 1

    if scale > 1:
        rgb_image = rgb_image.resize(
            (max(1, int(width / scale)), max(1, int(height / scale))),
            Image.Resampling.LANCZOS,
        )

    gray = cv2.cvtColor(np.array(rgb_image), cv2.COLOR_RGB2GRAY)
    gray = cv2.equalizeHist(gray)
    min_face_size = max(30, int(min(gray.shape[:2]) * 0.08))
    faces = FACE_CASCADE.detectMultiScale(
        gray,
        scaleFactor=1.08,
        minNeighbors=5,
        minSize=(min_face_size, min_face_size),
    )

    if len(faces) == 0:
        return None

    x, y, face_width, face_height = max(
        (tuple(int(value) for value in face) for face in faces),
        key=lambda face: face[2] * face[3],
    )

    if scale > 1:
        return (
            int(x * scale),
            int(y * scale),
            int(face_width * scale),
            int(face_height * scale),
        )

    return x, y, face_width, face_height


def open_rgba(path):
    with Image.open(path) as image:
        return image.convert("RGBA")


def save_png(image, path):
    image.save(path, format="PNG")
    return path


def blend_tint(image, color, opacity):
    tint = Image.new("RGB", image.size, color)
    return Image.blend(image, tint, opacity)


def with_preserved_alpha(image, transform):
    rgba = image.convert("RGBA")
    alpha = rgba.getchannel("A")
    rgb = rgba.convert("RGB")
    styled = transform(rgb).convert("RGBA")
    styled.putalpha(alpha)
    return styled


def apply_profile_adjustments(image, brightness=0, contrast=0, detail_boost=0):
    brightness = clamp(float(brightness or 0), -40, 40)
    contrast = clamp(float(contrast or 0), -40, 40)
    detail_boost = clamp(float(detail_boost or 0), 0, 60)

    def transform(rgb):
        adjusted = rgb

        if brightness:
            adjusted = ImageEnhance.Brightness(adjusted).enhance(1 + (brightness / 100))

        if contrast:
            adjusted = ImageEnhance.Contrast(adjusted).enhance(1 + (contrast / 100))

        if detail_boost:
            adjusted = adjusted.filter(
                ImageFilter.UnsharpMask(
                    radius=2,
                    percent=int(140 + (detail_boost * 3)),
                    threshold=2,
                )
            )

        return adjusted

    return with_preserved_alpha(image, transform)


def build_skin_protection_mask(image):
    rgba = image.convert("RGBA")
    alpha = np.array(rgba.getchannel("A"), dtype=np.uint8)
    rgb = np.array(rgba.convert("RGB"))
    ycrcb = cv2.cvtColor(rgb, cv2.COLOR_RGB2YCrCb)
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)

    cr = ycrcb[:, :, 1]
    cb = ycrcb[:, :, 2]
    saturation = hsv[:, :, 1]

    skin_pixels = (
        (cr >= 132)
        & (cr <= 177)
        & (cb >= 76)
        & (cb <= 135)
        & (saturation >= 24)
    )
    skin_alpha = np.where(skin_pixels, alpha, 0).astype(np.uint8)

    return Image.fromarray(skin_alpha, mode="L").filter(
        ImageFilter.GaussianBlur(radius=max(8, int(max(image.size) * 0.015)))
    )


def build_outfit_mask(image):
    rgba = image.convert("RGBA")
    width, height = rgba.size
    alpha = rgba.getchannel("A")
    subject_bounds = alpha.getbbox()
    if not subject_bounds:
        return alpha

    left, top, right, bottom = subject_bounds
    subject_width = max(1, right - left)
    subject_height = max(1, bottom - top)
    face_box = detect_primary_face_box(rgba)

    garment_top = top + int(subject_height * 0.28)
    if face_box:
        _, face_y, _, face_height = face_box
        garment_top = max(garment_top, face_y + int(face_height * 1.08))

    base_mask = Image.new("L", rgba.size, 0)
    draw = ImageDraw.Draw(base_mask)
    draw.rounded_rectangle(
        (
            max(0, left - int(subject_width * 0.05)),
            garment_top,
            min(width, right + int(subject_width * 0.05)),
            bottom,
        ),
        radius=max(28, int(min(subject_width, subject_height) * 0.08)),
        fill=210,
    )
    draw.rectangle(
        (
            max(0, left - int(subject_width * 0.08)),
            top + int(subject_height * 0.52),
            min(width, right + int(subject_width * 0.08)),
            bottom,
        ),
        fill=255,
    )

    face_exclusion = Image.new("L", image.size, 0)
    face_draw = ImageDraw.Draw(face_exclusion)
    if face_box:
        face_x, face_y, face_width, face_height = face_box
        face_draw.ellipse(
            (
                max(0, face_x - int(face_width * 0.72)),
                max(0, face_y - int(face_height * 0.4)),
                min(width, face_x + face_width + int(face_width * 0.72)),
                min(height, face_y + face_height + int(face_height * 1.0)),
            ),
            fill=255,
        )
    else:
        face_draw.ellipse(
            (
                left + int(subject_width * 0.12),
                max(0, top - int(subject_height * 0.02)),
                right - int(subject_width * 0.12),
                top + int(subject_height * 0.42),
            ),
            fill=255,
        )

    face_exclusion = face_exclusion.filter(
        ImageFilter.GaussianBlur(radius=max(18, int(max(width, height) * 0.03)))
    )
    skin_exclusion = build_skin_protection_mask(rgba)
    base_mask = ImageChops.subtract(base_mask, face_exclusion)
    base_mask = ImageChops.subtract(base_mask, skin_exclusion)
    base_mask = base_mask.filter(
        ImageFilter.GaussianBlur(radius=max(12, int(max(width, height) * 0.02)))
    )

    return ImageChops.multiply(base_mask, alpha)


def apply_outfit_tone(image, outfit_mode="keep", outfit_color=None):
    outfit_mode = outfit_mode or "keep"
    if outfit_mode == "keep":
        return image.convert("RGBA")

    color = outfit_color_from_mode(outfit_mode, outfit_color)
    if color is None:
        return image.convert("RGBA")

    rgba = image.convert("RGBA")
    alpha = rgba.getchannel("A")
    mask = build_outfit_mask(rgba)
    if not mask.getbbox():
        return rgba

    base_rgb = np.asarray(rgba.convert("RGB"), dtype=np.float32) / 255.0
    luminance = (
        (base_rgb[:, :, 0] * 0.299)
        + (base_rgb[:, :, 1] * 0.587)
        + (base_rgb[:, :, 2] * 0.114)
    )[:, :, None]
    target_rgb = np.array(color, dtype=np.float32).reshape((1, 1, 3)) / 255.0
    target_map = np.clip((0.34 + (luminance * 0.92)) * target_rgb, 0, 1)
    blend_strength = 0.5 if sum(color) / 3 < 160 else 0.34
    recolored = np.clip((base_rgb * (1 - blend_strength)) + (target_map * blend_strength), 0, 1)
    toned_rgb = Image.fromarray((recolored * 255).astype(np.uint8), mode="RGB")
    toned_rgb = ImageEnhance.Contrast(toned_rgb).enhance(1.06)
    toned_rgb = ImageEnhance.Color(toned_rgb).enhance(0.94 if outfit_mode in {"charcoal", "navy", "burgundy"} else 0.98)

    toned = toned_rgb.convert("RGBA")
    toned.putalpha(alpha)
    return Image.composite(toned, rgba, mask)


def apply_profile_builder_controls(
    image,
    brightness=0,
    contrast=0,
    detail_boost=0,
    outfit_mode="keep",
    outfit_color=None,
):
    adjusted = apply_profile_adjustments(
        image,
        brightness=brightness,
        contrast=contrast,
        detail_boost=detail_boost,
    )
    return apply_outfit_tone(adjusted, outfit_mode=outfit_mode, outfit_color=outfit_color)


def build_portrait_focus_mask(image):
    width, height = image.size
    mask = Image.new("L", image.size, 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse(
        (
            int(width * 0.18),
            int(height * 0.08),
            int(width * 0.82),
            int(height * 0.86),
        ),
        fill=230,
    )
    mask = mask.filter(ImageFilter.GaussianBlur(radius=max(18, int(max(width, height) * 0.08))))

    alpha = image.getchannel("A")
    if alpha.getbbox():
        mask = ImageChops.multiply(mask, alpha)

    return mask


def build_feature_glow_mask(image):
    width, height = image.size
    mask = Image.new("L", image.size, 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse(
        (
            int(width * 0.28),
            int(height * 0.16),
            int(width * 0.72),
            int(height * 0.56),
        ),
        fill=170,
    )
    return mask.filter(ImageFilter.GaussianBlur(radius=max(14, int(max(width, height) * 0.05))))


def local_detail_pass(rgb_image):
    refined = ImageOps.autocontrast(rgb_image, cutoff=1)
    refined = ImageEnhance.Color(refined).enhance(1.05)
    refined = ImageEnhance.Brightness(refined).enhance(1.03)
    refined = ImageEnhance.Contrast(refined).enhance(1.1)
    return refined.filter(ImageFilter.UnsharpMask(radius=2, percent=180, threshold=2))


def add_soft_spotlight(image, color=(255, 255, 255), opacity=0.24):
    width, height = image.size
    overlay = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    draw.ellipse(
        (
            int(width * 0.08),
            int(height * 0.02),
            int(width * 0.92),
            int(height * 0.92),
        ),
        fill=(*color, int(255 * opacity)),
    )
    blur_radius = max(14, int(max(width, height) * 0.08))
    overlay = overlay.filter(ImageFilter.GaussianBlur(radius=blur_radius))
    return Image.alpha_composite(image.convert("RGBA"), overlay)


def build_gradient_background(size, start_color, end_color):
    width, height = size
    background = Image.new("RGBA", size)
    draw = ImageDraw.Draw(background)

    for y in range(height):
        ratio = y / max(height - 1, 1)
        row_color = tuple(
            int(start_color[index] * (1 - ratio) + end_color[index] * ratio)
            for index in range(3)
        )
        draw.line((0, y, width, y), fill=(*row_color, 255))

    return add_soft_spotlight(background)


def build_background(mode, size, color=None, original=None):
    if mode == "transparent":
        return Image.new("RGBA", size, (0, 0, 0, 0))

    if mode == "solid":
        return Image.new("RGBA", size, (*hex_to_rgb(color), 255))

    if mode == "sunset":
        return build_gradient_background(size, (253, 210, 173), (102, 181, 210))

    if mode == "blur" and original is not None:
        blurred = original.convert("RGBA").filter(ImageFilter.GaussianBlur(radius=22))
        blurred = add_soft_spotlight(blurred, color=(255, 247, 238), opacity=0.2)
        return blurred

    return build_gradient_background(size, (230, 244, 240), (246, 225, 208))


def apply_style_preset(image, style):
    style = style or "original"

    if style == "professional":
        return with_preserved_alpha(
            image,
            lambda rgb: ImageEnhance.Sharpness(
                ImageEnhance.Contrast(
                    ImageEnhance.Color(
                        ImageEnhance.Brightness(ImageOps.autocontrast(rgb, cutoff=1)).enhance(1.03)
                    ).enhance(0.95)
                ).enhance(1.12)
            ).enhance(1.16),
        )

    if style == "editorial":
        return with_preserved_alpha(
            image,
            lambda rgb: ImageEnhance.Sharpness(
                ImageEnhance.Contrast(
                    blend_tint(ImageOps.autocontrast(rgb, cutoff=2), (28, 48, 62), 0.08)
                ).enhance(1.2)
            ).enhance(1.25),
        )

    if style == "cinematic":
        return with_preserved_alpha(
            image,
            lambda rgb: ImageEnhance.Contrast(
                blend_tint(
                    ImageEnhance.Color(rgb).enhance(0.88),
                    (34, 54, 82),
                    0.14,
                )
            ).enhance(1.24),
        )

    if style == "dreamy":
        soft = with_preserved_alpha(
            image,
            lambda rgb: ImageEnhance.Color(
                ImageEnhance.Brightness(
                    blend_tint(ImageEnhance.Contrast(rgb).enhance(0.92), (255, 230, 214), 0.12)
                ).enhance(1.05)
            ).enhance(1.06),
        )
        return soft.filter(ImageFilter.SMOOTH_MORE)

    return image.convert("RGBA")


def enhance_portrait(image):
    rgba = image.convert("RGBA")
    alpha = rgba.getchannel("A")
    base_rgb = rgba.convert("RGB")

    global_pass = ImageEnhance.Sharpness(
        ImageEnhance.Contrast(
            ImageEnhance.Color(ImageEnhance.Brightness(base_rgb).enhance(1.02)).enhance(1.04)
        ).enhance(1.08)
    ).enhance(1.16)
    global_pass = global_pass.filter(ImageFilter.DETAIL)

    focus_mask = build_portrait_focus_mask(rgba)
    feature_mask = build_feature_glow_mask(rgba)

    focused_pass = local_detail_pass(global_pass)
    focused_rgb = Image.composite(focused_pass, global_pass, focus_mask)

    brightened_features = ImageEnhance.Brightness(focused_rgb).enhance(1.05)
    final_rgb = Image.composite(brightened_features, focused_rgb, feature_mask)

    final_image = final_rgb.convert("RGBA")
    final_image.putalpha(alpha)
    return final_image


def extract_primary_subject(image, alpha_threshold=24):
    rgba = image.convert("RGBA")
    alpha = np.array(rgba.getchannel("A"), dtype=np.uint8)
    binary = (alpha > alpha_threshold).astype(np.uint8)
    component_count, labels, stats, centroids = cv2.connectedComponentsWithStats(binary, connectivity=8)

    if component_count <= 1:
        return rgba

    main_label = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    main_left = stats[main_label, cv2.CC_STAT_LEFT]
    main_top = stats[main_label, cv2.CC_STAT_TOP]
    main_width = stats[main_label, cv2.CC_STAT_WIDTH]
    main_height = stats[main_label, cv2.CC_STAT_HEIGHT]
    main_area = stats[main_label, cv2.CC_STAT_AREA]

    expand_x = max(16, int(main_width * 0.18))
    expand_y = max(16, int(main_height * 0.12))
    keep_left = max(0, main_left - expand_x)
    keep_top = max(0, main_top - expand_y)
    keep_right = min(rgba.size[0], main_left + main_width + expand_x)
    keep_bottom = min(rgba.size[1], main_top + main_height + expand_y)

    keep_mask = np.zeros_like(binary, dtype=np.uint8)
    for label in range(1, component_count):
        component_area = stats[label, cv2.CC_STAT_AREA]
        component_left = stats[label, cv2.CC_STAT_LEFT]
        component_top = stats[label, cv2.CC_STAT_TOP]
        component_width = stats[label, cv2.CC_STAT_WIDTH]
        component_height = stats[label, cv2.CC_STAT_HEIGHT]
        component_center_x, component_center_y = centroids[label]

        overlaps_main_window = not (
            component_left + component_width < keep_left
            or component_left > keep_right
            or component_top + component_height < keep_top
            or component_top > keep_bottom
        )
        center_inside_main_window = (
            keep_left <= component_center_x <= keep_right
            and keep_top <= component_center_y <= keep_bottom
        )

        if label == main_label or (
            component_area >= max(64, int(main_area * 0.01))
            and (overlaps_main_window or center_inside_main_window)
        ):
            keep_mask[labels == label] = 255

    cleaned_alpha = np.where(keep_mask > 0, alpha, 0).astype(np.uint8)
    softened_alpha = Image.fromarray(cleaned_alpha, mode="L").filter(
        ImageFilter.GaussianBlur(radius=max(2, int(min(rgba.size) * 0.003)))
    )

    cleaned = rgba.copy()
    cleaned.putalpha(softened_alpha)
    return cleaned


def frame_subject_for_profile(subject, canvas_size):
    subject_rgba = subject.convert("RGBA")
    alpha = subject_rgba.getchannel("A")
    bounds = alpha.getbbox()
    if not bounds:
        return subject_rgba

    left, top, right, bottom = bounds
    subject_width = max(1, right - left)
    subject_height = max(1, bottom - top)
    crop_box = (
        max(0, left - int(subject_width * 0.12)),
        max(0, top - int(subject_height * 0.18)),
        min(subject_rgba.size[0], right + int(subject_width * 0.12)),
        min(subject_rgba.size[1], bottom + int(subject_height * 0.08)),
    )

    cropped_subject = subject_rgba.crop(crop_box)
    target_width = int(canvas_size[0] * 0.76)
    target_height = int(canvas_size[1] * 0.86)
    scale_ratio = min(
        target_width / max(cropped_subject.size[0], 1),
        target_height / max(cropped_subject.size[1], 1),
    )
    resized_subject = cropped_subject.resize(
        (
            max(1, int(cropped_subject.size[0] * scale_ratio)),
            max(1, int(cropped_subject.size[1] * scale_ratio)),
        ),
        Image.Resampling.LANCZOS,
    )

    framed_subject = Image.new("RGBA", canvas_size, (0, 0, 0, 0))
    x_offset = (canvas_size[0] - resized_subject.size[0]) // 2
    y_offset = max(18, int(canvas_size[1] * 0.08))
    y_offset = min(y_offset, max(0, canvas_size[1] - resized_subject.size[1]))
    framed_subject.alpha_composite(resized_subject, (x_offset, y_offset))
    return framed_subject


def composite_subject(subject, background):
    canvas = background.resize(subject.size).convert("RGBA")
    framed_subject = frame_subject_for_profile(subject, canvas.size)
    return Image.alpha_composite(canvas, framed_subject)


def detect_face_layout(image, max_side=1280):
    rgb_image = image.convert("RGB")
    width, height = rgb_image.size
    scale = max(width, height) / max_side if max(width, height) > max_side else 1

    if scale > 1:
        rgb_image = rgb_image.resize(
            (max(1, int(width / scale)), max(1, int(height / scale))),
            Image.Resampling.LANCZOS,
        )

    best_rotated_image = rgb_image
    best_faces = []

    for angle in (0, -25, 25, -35, 35):
        rotated = (
            rgb_image.rotate(angle, expand=True, fillcolor=(255, 255, 255))
            if angle
            else rgb_image
        )
        gray = cv2.cvtColor(np.array(rotated), cv2.COLOR_RGB2GRAY)
        gray = cv2.equalizeHist(gray)
        min_face_size = max(30, int(min(gray.shape[:2]) * 0.08))

        detected_faces = FACE_CASCADE.detectMultiScale(
            gray,
            scaleFactor=1.08,
            minNeighbors=4,
            minSize=(min_face_size, min_face_size),
        )

        if len(detected_faces) > len(best_faces):
            best_rotated_image = rotated
            best_faces = [tuple(int(value) for value in face) for face in detected_faces]
            if len(best_faces) > 1:
                break

    return best_rotated_image.convert("RGBA"), best_faces


def count_visible_faces(image, max_side=1280):
    _, faces = detect_face_layout(image, max_side=max_side)
    return len(faces)


def build_group_photo_mask(size):
    width, height = size
    inset = max(16, int(min(width, height) * 0.04))
    radius = max(32, int(min(width, height) * 0.09))

    mask = Image.new("L", size, 0)
    draw = ImageDraw.Draw(mask)
    draw.rounded_rectangle(
        (inset, inset, width - inset, height - inset),
        radius=radius,
        fill=255,
    )
    blur_radius = max(24, int(max(width, height) * 0.03))
    return mask.filter(ImageFilter.GaussianBlur(radius=blur_radius))


def enhance_group_photo(image):
    return with_preserved_alpha(
        image,
        lambda rgb: ImageEnhance.Sharpness(
            ImageEnhance.Contrast(
                ImageEnhance.Color(local_detail_pass(ImageOps.autocontrast(rgb, cutoff=1))).enhance(1.03)
            ).enhance(1.06)
        ).enhance(1.08),
    )


def build_group_subject_image(
    image,
    style="original",
    enhance=False,
    brightness=0,
    contrast=0,
    detail_boost=0,
    outfit_mode="keep",
    outfit_color=None,
):
    rotated_image, faces = detect_face_layout(image)
    if len(faces) < 2:
        raise SubjectIsolationError(
            "We could not detect a clear small group in this photo. Try a closer selfie with visible faces."
        )

    left_edge = min(x for x, _, _, _ in faces)
    top_edge = min(y for _, y, _, _ in faces)
    right_edge = max(x + width for x, _, width, _ in faces)
    bottom_edge = max(y + height for _, y, _, height in faces)
    face_span_width = right_edge - left_edge
    face_span_height = bottom_edge - top_edge

    horizontal_padding = max(36, int(face_span_width * 0.55))
    top_padding = max(48, int(face_span_height * 0.95))
    bottom_padding = max(96, int(face_span_height * 2.2))

    crop_box = (
        max(0, left_edge - horizontal_padding),
        max(0, top_edge - top_padding),
        min(rotated_image.size[0], right_edge + horizontal_padding),
        min(rotated_image.size[1], bottom_edge + bottom_padding),
    )

    crop = rotated_image.crop(crop_box).convert("RGBA")
    subject = apply_style_preset(crop, style)
    if enhance:
        subject = enhance_group_photo(subject)
    subject = apply_profile_builder_controls(
        subject,
        brightness=brightness,
        contrast=contrast,
        detail_boost=detail_boost,
        outfit_mode=outfit_mode,
        outfit_color=outfit_color,
    )

    group_mask = build_group_photo_mask(subject.size)
    subject.putalpha(group_mask)
    return subject, rotated_image


def composite_group_subject(subject, background):
    canvas = background.convert("RGBA")
    grouped_subject = subject.convert("RGBA")
    max_width = int(canvas.size[0] * 0.82)
    max_height = int(canvas.size[1] * 0.8)

    if grouped_subject.size[0] > max_width or grouped_subject.size[1] > max_height:
        width_ratio = max_width / grouped_subject.size[0]
        height_ratio = max_height / grouped_subject.size[1]
        scale_ratio = min(width_ratio, height_ratio)
        grouped_subject = grouped_subject.resize(
            (
                max(1, int(grouped_subject.size[0] * scale_ratio)),
                max(1, int(grouped_subject.size[1] * scale_ratio)),
            ),
            Image.Resampling.LANCZOS,
        )

    subject_alpha = grouped_subject.getchannel("A")
    shadow = Image.new("RGBA", grouped_subject.size, (0, 0, 0, 0))
    shadow.putalpha(subject_alpha.point(lambda value: int(value * 0.32)))
    shadow = shadow.filter(ImageFilter.GaussianBlur(radius=max(24, int(max(grouped_subject.size) * 0.02))))

    x_offset = (canvas.size[0] - grouped_subject.size[0]) // 2
    y_offset = max(28, int(canvas.size[1] * 0.08))
    shadow_offset = max(14, int(canvas.size[1] * 0.015))

    canvas.alpha_composite(shadow, (x_offset, y_offset + shadow_offset))
    canvas.alpha_composite(grouped_subject, (x_offset, y_offset))
    return canvas


def render_group_portrait(
    image,
    background_mode,
    style="original",
    color=None,
    enhance=False,
    brightness=0,
    contrast=0,
    detail_boost=0,
    outfit_mode="keep",
    outfit_color=None,
):
    subject, rotated_image = build_group_subject_image(
        image,
        style=style,
        enhance=enhance,
        brightness=brightness,
        contrast=contrast,
        detail_boost=detail_boost,
        outfit_mode=outfit_mode,
        outfit_color=outfit_color,
    )

    if background_mode == "transparent":
        return subject, subject

    background = build_background(
        background_mode,
        rotated_image.size,
        color=color,
        original=rotated_image if background_mode == "blur" else None,
    )
    return composite_group_subject(subject, background), subject


def validate_single_subject_cutout(image, alpha_threshold=24, max_side=256):
    rgba = image.convert("RGBA")
    alpha = rgba.getchannel("A").point(lambda value: 255 if value > alpha_threshold else 0)

    if not alpha.getbbox():
        raise SubjectIsolationError(
            "We could not isolate a clear subject from this photo. Try a brighter selfie with one person."
        )

    width, height = alpha.size
    scale = max(width, height) / max_side if max(width, height) > max_side else 1
    if scale > 1:
        alpha = alpha.resize(
            (max(1, int(width / scale)), max(1, int(height / scale))),
            Image.Resampling.NEAREST,
        )

    width, height = alpha.size
    pixels = alpha.load()
    visited = [[False] * width for _ in range(height)]
    component_areas = []

    for y in range(height):
        for x in range(width):
            if visited[y][x] or pixels[x, y] == 0:
                continue

            queue = deque([(x, y)])
            visited[y][x] = True
            area = 0

            while queue:
                current_x, current_y = queue.popleft()
                area += 1

                for next_x, next_y in (
                    (current_x + 1, current_y),
                    (current_x - 1, current_y),
                    (current_x, current_y + 1),
                    (current_x, current_y - 1),
                ):
                    if (
                        0 <= next_x < width
                        and 0 <= next_y < height
                        and not visited[next_y][next_x]
                        and pixels[next_x, next_y] != 0
                    ):
                        visited[next_y][next_x] = True
                        queue.append((next_x, next_y))

            component_areas.append(area)

    component_areas.sort(reverse=True)

    if not component_areas:
        raise SubjectIsolationError(
            "We could not isolate a clear subject from this photo. Try a brighter selfie with one person."
        )

    largest_component = component_areas[0]
    second_component = component_areas[1] if len(component_areas) > 1 else 0
    image_area = width * height
    foreground_area = sum(component_areas)
    fragmented_share = 1 - (largest_component / max(foreground_area, 1))
    secondary_component_threshold = max(int(image_area * 0.04), int(foreground_area * 0.08))

    if second_component >= secondary_component_threshold and fragmented_share >= 0.18:
        raise SubjectIsolationError(
            "Use a selfie with one clearly visible person. Group photos or split cut-outs are not supported yet."
        )


def ensure_square_preview(image):
    width, height = image.size
    if width == height:
        return image

    side = max(width, height)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    offset = ((side - width) // 2, (side - height) // 2)
    canvas.paste(image, offset, image)
    return canvas


def circle_crop(image):
    square = ensure_square_preview(image).convert("RGBA")
    mask = Image.new("L", square.size, 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0, square.size[0], square.size[1]), fill=255)
    output = Image.new("RGBA", square.size, (0, 0, 0, 0))
    output.paste(square, (0, 0), mask)
    return output


def create_contact_sheet(images, gap=24):
    if not images:
        raise ValueError("At least one image is required")

    width, height = images[0].size
    sheet_width = len(images) * width + (len(images) - 1) * gap
    sheet = Image.new("RGBA", (sheet_width, height), (246, 240, 233, 255))

    for index, image in enumerate(images):
        x = index * (width + gap)
        sheet.paste(image.convert("RGBA"), (x, 0), image.convert("RGBA"))

    return sheet
