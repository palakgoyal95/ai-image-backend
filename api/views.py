import uuid
import os
import time
import requests
from rest_framework.decorators import api_view
from rest_framework.response import Response
from django.conf import settings
from django.http import FileResponse

# In-memory job store (in production, use database)
JOB_STORE = {}


def cleanup_old_files(max_age_seconds=3600):
    """Remove temporary files older than max_age_seconds (default: 1 hour)"""
    try:
        if not os.path.exists(settings.TEMP_DIR):
            return 0
        
        removed_count = 0
        current_time = time.time()
        
        for file in os.listdir(settings.TEMP_DIR):
            path = os.path.join(settings.TEMP_DIR, file)
            
            if os.path.isfile(path):
                file_age = current_time - os.path.getmtime(path)
                
                if file_age > max_age_seconds:
                    try:
                        os.remove(path)
                        removed_count += 1
                    except OSError:
                        pass
        
        return removed_count
    except Exception as e:
        print(f"Cleanup error: {e}")
        return 0


@api_view(['POST'])
def upload_image(request):
    """Upload an image file and create a job"""
    file = request.FILES.get('image')

    if not file:
        return Response({"error": "No file uploaded"}, status=400)

    job_id = str(uuid.uuid4())
    file_path = os.path.join(settings.TEMP_DIR, f"{job_id}.png")

    with open(file_path, 'wb+') as f:
        for chunk in file.chunks():
            f.write(chunk)

    JOB_STORE[job_id] = {
        "status": "uploaded",
        "file": file_path
    }
    
    print(f"✓ Job created: {job_id}")
    print(f"  Total jobs in store: {len(JOB_STORE)}")
    print(f"  File saved to: {file_path}")

    return Response({"jobId": job_id})


@api_view(['GET'])
def get_status(request, job_id):
    """Get the status of a job"""
    job = JOB_STORE.get(job_id)
    
    print(f"Status check for job: {job_id}")
    print(f"  Jobs in store: {list(JOB_STORE.keys())}")
    print(f"  Job exists: {job is not None}")

    if not job:
        return Response({"error": "Not found"}, status=404)

    return Response(job)


@api_view(['POST'])
def remove_bg(request, job_id):
    """Remove background from uploaded image"""
    print(f"\n🔄 Remove BG request for job: {job_id}")
    print(f"  Jobs in store: {list(JOB_STORE.keys())}")
    
    job = JOB_STORE.get(job_id)

    if not job:
        print(f"  ❌ Job NOT found!")
        return Response({"error": "Invalid job"}, status=404)
    
    print(f"  ✓ Job found, status: {job['status']}")

    job["status"] = "processing"

    try:
        with open(job["file"], 'rb') as f:
            response = requests.post(
                "http://localhost:5000/remove-bg",
                files={"file": f},
                timeout=120
            )
            response.raise_for_status()  # Raise an error for bad status codes
        
        output_path = job["file"].replace(".png", "_bg.png")

        with open(output_path, 'wb') as f:
            f.write(response.content)

        job["file"] = output_path
        job["status"] = "completed"
        print(f"  ✓ Background removed successfully!")

        return Response({"message": "Done"})
    except requests.exceptions.ConnectionError as e:
        job["status"] = "failed"
        job["error"] = f"Failed to connect to background removal service: {str(e)}"
        print(f"  ❌ Connection Error: {e}")
        return Response({"error": job["error"]}, status=503)
    except Exception as e:
        job["status"] = "failed"
        job["error"] = str(e)
        print(f"  ❌ Remove BG Error: {e}")
        return Response({"error": f"Background removal failed: {str(e)}"}, status=500)
        return Response({"error": str(e)}, status=500)


@api_view(['GET'])
def get_result(request, job_id):
    """Download the processed image"""
    job = JOB_STORE.get(job_id)

    if not job:
        return Response({"error": "Not found"}, status=404)

    try:
        response = FileResponse(open(job["file"], 'rb'), content_type='image/png')
        response['Content-Disposition'] = f'attachment; filename="result_{job_id}.png"'
        return response
    except FileNotFoundError:
        return Response({"error": "File not found"}, status=404)
