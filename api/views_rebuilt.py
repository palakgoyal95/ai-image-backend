import os
import time
import uuid

import requests
from django.conf import settings
from django.http import FileResponse
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .image_tools import (
    BACKGROUND_PRESETS,
    OUTFIT_PRESETS,
    SubjectIsolationError,
    STYLE_PRESETS,
    apply_profile_builder_controls,
    apply_style_preset,
    build_background,
    count_visible_faces,
    composite_subject,
    enhance_group_photo,
    enhance_portrait,
    extract_primary_subject,
    open_rgba,
    render_group_portrait,
    save_png,
    validate_single_subject_cutout,
)


JOB_STORE = {}


def parse_bool(value):
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        return value.strip().lower() in {"1", "true", "yes", "on"}
    return bool(value)


def parse_float(value, default=0.0):
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def track_artifact(job, path):
    artifacts = job.setdefault("artifacts", [])
    if path not in artifacts:
        artifacts.append(path)


def set_job_state(job, status, step=None, error=None):
    job["status"] = status
    if step is not None:
        job["step"] = step
    if error:
        job["error"] = error
    else:
        job.pop("error", None)
    job["updated_at"] = time.time()


def add_history(job, action, detail):
    job.setdefault("history", []).append(
        {
            "action": action,
            "detail": detail,
            "timestamp": int(time.time()),
        }
    )


def create_output_path(job_id, suffix):
    return os.path.join(settings.TEMP_DIR, f"{job_id}_{suffix}_{uuid.uuid4().hex[:8]}.png")


def save_job_image(job, image, suffix, assign_to_current=True):
    output_path = create_output_path(job["id"], suffix)
    save_png(image, output_path)
    track_artifact(job, output_path)
    if assign_to_current:
        job["file"] = output_path
    return output_path


def build_result_url(request, job_id):
    return request.build_absolute_uri(f"/api/result/{job_id}/")


def serialize_job(request, job_id, job):
    return {
        "jobId": job_id,
        "status": job.get("status"),
        "step": job.get("step"),
        "error": job.get("error"),
        "style": job.get("style", "original"),
        "backgroundMode": job.get("background_mode", "keep"),
        "backgroundRemoved": job.get("background_removed", False),
        "enhanced": job.get("enhanced", False),
        "faceCount": job.get("face_count", 0),
        "groupMode": job.get("group_mode", False),
        "brightness": job.get("brightness", 0),
        "contrast": job.get("contrast", 0),
        "detailBoost": job.get("detail_boost", 0),
        "outfitMode": job.get("outfit_mode", "keep"),
        "outfitColor": job.get("outfit_color", "#334155"),
        "history": job.get("history", [])[-8:],
        "resultUrl": build_result_url(request, job_id) if job.get("file") else None,
    }


def cleanup_old_files(max_age_seconds=3600):
    try:
        if not os.path.exists(settings.TEMP_DIR):
            return 0

        removed_count = 0
        current_time = time.time()

        for filename in os.listdir(settings.TEMP_DIR):
            path = os.path.join(settings.TEMP_DIR, filename)

            if not os.path.isfile(path):
                continue

            file_age = current_time - os.path.getmtime(path)
            if file_age <= max_age_seconds:
                continue

            try:
                os.remove(path)
                removed_count += 1
            except OSError:
                pass

        expired_jobs = []
        for job_id, job in JOB_STORE.items():
            updated_at = job.get("updated_at", job.get("created_at", current_time))
            still_has_artifacts = any(os.path.exists(path) for path in job.get("artifacts", []))
            if current_time - updated_at > max_age_seconds and not still_has_artifacts:
                expired_jobs.append(job_id)

        for job_id in expired_jobs:
            JOB_STORE.pop(job_id, None)

        return removed_count
    except Exception as exc:
        print(f"Cleanup error: {exc}")
        return 0


def get_job_or_404(job_id):
    job = JOB_STORE.get(job_id)
    if job is None:
        return None, Response({"error": "Not found"}, status=404)
    return job, None


def call_remove_bg_service(image_path):
    with open(image_path, "rb") as image_file:
        response = requests.post(
            settings.AI_SERVICE_URL,
            files={"file": image_file},
            timeout=120,
        )
        response.raise_for_status()
        return response.content


def ensure_subject_cutout(job):
    subject_path = job.get("subject_file")
    if subject_path and os.path.exists(subject_path):
        return subject_path

    output_bytes = call_remove_bg_service(job["file"])
    output_path = create_output_path(job["id"], "subject")
    with open(output_path, "wb") as output_file:
        output_file.write(output_bytes)

    try:
        cleaned_subject = extract_primary_subject(open_rgba(output_path))
        validate_single_subject_cutout(cleaned_subject)
        save_png(cleaned_subject, output_path)
    except SubjectIsolationError:
        try:
            os.remove(output_path)
        except OSError:
            pass
        raise

    track_artifact(job, output_path)
    job["subject_file"] = output_path
    job["background_removed"] = True
    return output_path


@api_view(["POST"])
def upload_image(request):
    cleanup_old_files(max_age_seconds=getattr(settings, "TEMP_FILE_MAX_AGE", 3600))

    file = request.FILES.get("image")
    if not file:
        return Response({"error": "No file uploaded"}, status=400)

    job_id = str(uuid.uuid4())
    file_path = os.path.join(settings.TEMP_DIR, f"{job_id}_original.png")

    with open(file_path, "wb+") as output_file:
        for chunk in file.chunks():
            output_file.write(chunk)

    face_count = count_visible_faces(open_rgba(file_path))
    group_mode = face_count > 1

    job = {
        "id": job_id,
        "status": "uploaded",
        "step": "Selfie uploaded",
        "file": file_path,
        "original_file": file_path,
        "subject_file": None,
        "background_removed": False,
        "background_mode": "keep",
        "background_color": "#d7efe8",
        "style": "original",
        "enhanced": False,
        "brightness": 0,
        "contrast": 0,
        "detail_boost": 0,
        "outfit_mode": "keep",
        "outfit_color": "#334155",
        "face_count": face_count,
        "group_mode": group_mode,
        "artifacts": [file_path],
        "history": [],
        "created_at": time.time(),
        "updated_at": time.time(),
    }
    if group_mode:
        detail = f"Detected {face_count} people. Group portrait mode will keep everyone together on styled backgrounds"
    else:
        detail = "Selfie uploaded and ready for editing"
    add_history(job, "upload", detail)
    JOB_STORE[job_id] = job

    return Response(
        {
            "jobId": job_id,
            "status": job["status"],
            "styleOptions": STYLE_PRESETS,
            "backgroundOptions": BACKGROUND_PRESETS,
            "outfitOptions": OUTFIT_PRESETS,
        }
    )


@api_view(["GET"])
def get_status(request, job_id):
    job, error_response = get_job_or_404(job_id)
    if error_response:
        return error_response

    return Response(serialize_job(request, job_id, job))


@api_view(["POST"])
def remove_bg(request, job_id):
    job, error_response = get_job_or_404(job_id)
    if error_response:
        return error_response

    set_job_state(job, "processing", step="Removing background")

    try:
        if job.get("group_mode"):
            subject_image, _ = render_group_portrait(
                open_rgba(job["original_file"]),
                "transparent",
                style=job.get("style", "original"),
                enhance=job.get("enhanced", False),
            )
            output_path = save_job_image(job, subject_image, "group-cutout")
            job["file"] = output_path
            job["subject_file"] = output_path
            job["background_removed"] = True
            job["background_mode"] = "transparent"
            set_job_state(job, "completed", step="Prepared group portrait cut-out")
            add_history(job, "remove-bg", "Prepared a softer transparent group portrait for everyone in the selfie")
            return Response({"message": "Background removed"})

        output_bytes = call_remove_bg_service(job["file"])
        output_path = create_output_path(job_id, "cutout")
        with open(output_path, "wb") as output_file:
            output_file.write(output_bytes)

        try:
            cleaned_subject = extract_primary_subject(open_rgba(output_path))
            validate_single_subject_cutout(cleaned_subject)
            save_png(cleaned_subject, output_path)
        except SubjectIsolationError:
            try:
                os.remove(output_path)
            except OSError:
                pass
            raise

        track_artifact(job, output_path)
        job["file"] = output_path
        job["subject_file"] = output_path
        job["background_removed"] = True
        job["background_mode"] = "transparent"
        set_job_state(job, "completed", step="Background removed")
        add_history(job, "remove-bg", "Removed the background for a clean cut-out")
        return Response({"message": "Background removed"})
    except SubjectIsolationError as exc:
        error = str(exc)
        set_job_state(job, "failed", step="Need a clearer selfie", error=error)
        return Response({"error": error}, status=422)
    except requests.exceptions.ConnectionError as exc:
        error = f"Could not connect to the background removal service: {exc}"
        set_job_state(job, "failed", step="Background removal failed", error=error)
        return Response({"error": error}, status=503)
    except Exception as exc:
        error = f"Background removal failed: {exc}"
        set_job_state(job, "failed", step="Background removal failed", error=error)
        return Response({"error": error}, status=500)


@api_view(["POST"])
def apply_style(request, job_id):
    job, error_response = get_job_or_404(job_id)
    if error_response:
        return error_response

    style = request.data.get("style", "professional")
    background_mode = request.data.get("backgroundMode", "keep")
    background_color = request.data.get("backgroundColor", "#d7efe8")
    enhance_face = parse_bool(request.data.get("enhanceFace", False))
    brightness = parse_float(request.data.get("brightness", 0))
    contrast = parse_float(request.data.get("contrast", 0))
    detail_boost = parse_float(request.data.get("detailBoost", 0))
    outfit_mode = request.data.get("outfitMode", "keep")
    outfit_color = request.data.get("outfitColor", "#334155")

    if style not in STYLE_PRESETS:
        return Response({"error": "Invalid style preset"}, status=400)

    if background_mode not in BACKGROUND_PRESETS:
        return Response({"error": "Invalid background mode"}, status=400)

    if outfit_mode not in OUTFIT_PRESETS:
        return Response({"error": "Invalid outfit option"}, status=400)

    set_job_state(job, "processing", step="Applying studio look")

    try:
        if job.get("group_mode"):
            if background_mode == "keep":
                working_image = apply_style_preset(open_rgba(job["original_file"]), style)
                if enhance_face:
                    working_image = enhance_group_photo(working_image)
                working_image = apply_profile_builder_controls(
                    working_image,
                    brightness=brightness,
                    contrast=contrast,
                    detail_boost=detail_boost,
                    outfit_mode=outfit_mode,
                    outfit_color=outfit_color,
                )
                final_path = save_job_image(job, working_image, "group-styled")
                job["file"] = final_path
                job["subject_file"] = None
                job["background_removed"] = False
            else:
                final_image, subject_image = render_group_portrait(
                    open_rgba(job["original_file"]),
                    background_mode,
                    style=style,
                    color=background_color,
                    enhance=enhance_face,
                    brightness=brightness,
                    contrast=contrast,
                    detail_boost=detail_boost,
                    outfit_mode=outfit_mode,
                    outfit_color=outfit_color,
                )
                subject_output_path = save_job_image(job, subject_image, "group-subject", assign_to_current=False)
                job["subject_file"] = subject_output_path
                job["background_removed"] = True

                if background_mode == "transparent":
                    job["file"] = subject_output_path
                else:
                    final_path = save_job_image(job, final_image, "group-scene")
                    job["file"] = final_path
        elif background_mode == "keep":
            working_image = open_rgba(job["file"])
            styled_image = apply_style_preset(working_image, style)
            if enhance_face:
                styled_image = enhance_portrait(styled_image)
            styled_image = apply_profile_builder_controls(
                styled_image,
                brightness=brightness,
                contrast=contrast,
                detail_boost=detail_boost,
                outfit_mode=outfit_mode,
                outfit_color=outfit_color,
            )
            final_path = save_job_image(job, styled_image, "styled")
            job["file"] = final_path
        else:
            subject_path = ensure_subject_cutout(job)
            subject_image = apply_style_preset(open_rgba(subject_path), style)
            if enhance_face:
                subject_image = enhance_portrait(subject_image)
            subject_image = apply_profile_builder_controls(
                subject_image,
                brightness=brightness,
                contrast=contrast,
                detail_boost=detail_boost,
                outfit_mode=outfit_mode,
                outfit_color=outfit_color,
            )

            subject_output_path = save_job_image(job, subject_image, "subject", assign_to_current=False)
            job["subject_file"] = subject_output_path
            job["background_removed"] = True

            if background_mode == "transparent":
                job["file"] = subject_output_path
            else:
                original_image = open_rgba(job["original_file"]) if background_mode == "blur" else None
                background = build_background(
                    background_mode,
                    subject_image.size,
                    color=background_color,
                    original=original_image,
                )
                composited_image = composite_subject(subject_image, background)
                final_path = save_job_image(job, composited_image, "scene")
                job["file"] = final_path

        job["style"] = style
        job["background_mode"] = background_mode
        job["background_color"] = background_color
        job["enhanced"] = job.get("enhanced", False) or enhance_face
        job["brightness"] = brightness
        job["contrast"] = contrast
        job["detail_boost"] = detail_boost
        job["outfit_mode"] = outfit_mode
        job["outfit_color"] = outfit_color
        detail = f"Applied {STYLE_PRESETS[style].lower()} with {BACKGROUND_PRESETS[background_mode].lower()}"
        if enhance_face:
            detail += " and face enhancement"
        if brightness or contrast or detail_boost:
            detail += " plus profile tuning"
        if outfit_mode != "keep":
            detail += " and an outfit color change"
        if job.get("group_mode") and background_mode != "keep":
            detail += " in group portrait mode"
        add_history(job, "apply-style", detail)
        set_job_state(job, "completed", step="Studio look ready")
        return Response({"message": "Style applied"})
    except SubjectIsolationError as exc:
        error = str(exc)
        set_job_state(job, "failed", step="Need a clearer selfie", error=error)
        return Response({"error": error}, status=422)
    except requests.exceptions.ConnectionError as exc:
        error = f"Could not connect to the background removal service: {exc}"
        set_job_state(job, "failed", step="Studio look failed", error=error)
        return Response({"error": error}, status=503)
    except Exception as exc:
        error = f"Could not apply the selected look: {exc}"
        set_job_state(job, "failed", step="Studio look failed", error=error)
        return Response({"error": error}, status=500)


@api_view(["POST"])
def enhance_face(request, job_id):
    job, error_response = get_job_or_404(job_id)
    if error_response:
        return error_response

    set_job_state(job, "processing", step="Enhancing portrait")

    try:
        if job.get("group_mode"):
            if job.get("background_mode") == "keep":
                enhanced_image = enhance_group_photo(
                    apply_style_preset(open_rgba(job["original_file"]), job.get("style", "original"))
                )
                enhanced_image = apply_profile_builder_controls(
                    enhanced_image,
                    brightness=job.get("brightness", 0),
                    contrast=job.get("contrast", 0),
                    detail_boost=job.get("detail_boost", 0),
                    outfit_mode=job.get("outfit_mode", "keep"),
                    outfit_color=job.get("outfit_color", "#334155"),
                )
                current_path = save_job_image(job, enhanced_image, "group-enhanced")
                job["file"] = current_path
                job["subject_file"] = None
                job["background_removed"] = False
            else:
                final_image, subject_image = render_group_portrait(
                    open_rgba(job["original_file"]),
                    job.get("background_mode", "transparent"),
                    style=job.get("style", "original"),
                    color=job.get("background_color", "#d7efe8"),
                    enhance=True,
                    brightness=job.get("brightness", 0),
                    contrast=job.get("contrast", 0),
                    detail_boost=job.get("detail_boost", 0),
                    outfit_mode=job.get("outfit_mode", "keep"),
                    outfit_color=job.get("outfit_color", "#334155"),
                )
                subject_output_path = save_job_image(job, subject_image, "group-subject-enhanced", assign_to_current=False)
                job["subject_file"] = subject_output_path
                job["background_removed"] = True

                if job.get("background_mode") == "transparent":
                    job["file"] = subject_output_path
                else:
                    job["file"] = save_job_image(job, final_image, "group-enhanced-scene")
        else:
            subject_path = job.get("subject_file")
            if subject_path and os.path.exists(subject_path):
                enhanced_subject = enhance_portrait(open_rgba(subject_path))
                subject_output_path = save_job_image(job, enhanced_subject, "subject-enhanced", assign_to_current=False)
                job["subject_file"] = subject_output_path

                if job.get("background_mode") == "transparent":
                    job["file"] = subject_output_path
                else:
                    original_image = open_rgba(job["original_file"]) if job.get("background_mode") == "blur" else None
                    background = build_background(
                        job.get("background_mode", "studio"),
                        enhanced_subject.size,
                        color=job.get("background_color", "#d7efe8"),
                        original=original_image,
                    )
                    composed_image = composite_subject(enhanced_subject, background)
                    job["file"] = save_job_image(job, composed_image, "enhanced-scene")
            else:
                current_image = enhance_portrait(open_rgba(job["file"]))
                current_path = save_job_image(job, current_image, "enhanced")
                job["file"] = current_path

        job["enhanced"] = True
        detail = "Applied a stronger portrait-focused enhancement pass"
        if job.get("group_mode"):
            detail = "Applied a softer group-wide enhancement pass for the multi-person portrait"
        add_history(job, "enhance-face", detail)
        set_job_state(job, "completed", step="Portrait enhanced")
        return Response({"message": "Face enhanced"})
    except Exception as exc:
        error = f"Face enhancement failed: {exc}"
        set_job_state(job, "failed", step="Portrait enhancement failed", error=error)
        return Response({"error": error}, status=500)


@api_view(["GET"])
def get_result(request, job_id):
    job, error_response = get_job_or_404(job_id)
    if error_response:
        return error_response

    try:
        response = FileResponse(open(job["file"], "rb"), content_type="image/png")
        response["Content-Disposition"] = f'attachment; filename="result_{job_id}.png"'
        return response
    except FileNotFoundError:
        return Response({"error": "File not found"}, status=404)
