import { motion } from "framer-motion";
import { CheckCircle2, ImagePlus, Sparkles, UploadCloud } from "lucide-react";
import { useDropzone } from "react-dropzone";

import Button from "./Button";

const checklist = [
  "Single portraits work best, but small group selfies now use group portrait mode",
  "JPG or PNG works great",
  "Files stay temporary and are cleaned automatically",
];

export default function UploadCard({ file, previewUrl, uploading, hasUploaded, onUpload, onClear }) {
  const onDrop = (acceptedFiles) => {
    const selectedFile = acceptedFiles[0];
    if (selectedFile) {
      onUpload(selectedFile);
    }
  };

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    maxFiles: 1,
    multiple: false,
    accept: {
      "image/jpeg": [".jpg", ".jpeg"],
      "image/png": [".png"],
      "image/webp": [".webp"],
    },
    noClick: true,
    disabled: uploading,
  });

  return (
    <motion.section
      className="panel-surface overflow-hidden"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45 }}
    >
      <div className="grid gap-6 p-6 md:grid-cols-[1.1fr_0.9fr] md:p-8">
        <div>
          <p className="eyebrow mb-3">Step 1</p>
          <h2 className="max-w-lg text-3xl font-semibold tracking-tight text-[color:var(--ink)] md:text-4xl">
            Upload a selfie or small group photo and start building a polished profile image.
          </h2>
          <p className="mt-4 max-w-xl text-sm leading-6 text-[color:var(--muted)] md:text-base">
            This studio is designed around your project brief: no account wall, quick feedback, and a clean workflow
            for cut-out, background replacement, style presets, and final download.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            <span className="stat-chip">
              <Sparkles className="h-4 w-4" />
              Open-source friendly flow
            </span>
            <span className="stat-chip">
              <CheckCircle2 className="h-4 w-4" />
              Stateless upload session
            </span>
          </div>

          <div className="mt-6 space-y-2 text-sm text-[color:var(--muted)]">
            {checklist.map((item) => (
              <div key={item} className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[color:var(--accent)]" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div
            {...getRootProps()}
            className={`upload-zone ${isDragActive ? "upload-zone-active" : ""} ${uploading ? "opacity-70" : ""}`}
          >
            <input {...getInputProps()} />
            {!previewUrl ? (
              <div className="flex flex-col items-center text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-[22px] bg-white/70 text-[color:var(--brand)] shadow-sm">
                  <UploadCloud className="h-7 w-7" />
                </div>
                <p className="text-lg font-semibold text-[color:var(--ink)]">
                  {isDragActive ? "Drop your selfie here" : "Drag your selfie into the studio"}
                </p>
                <p className="mt-2 max-w-xs text-sm leading-6 text-[color:var(--muted)]">
                  Start with one portrait or a small group. Multi-person photos now switch to a softer framed group
                  mode when you change the background.
                </p>
                <Button onClick={open} variant="primary" size="md" className="mt-5 min-w-[180px]">
                  {uploading ? "Uploading..." : "Choose Photo"}
                </Button>
              </div>
            ) : (
              <div className="w-full">
                <div className="preview-well mx-auto max-w-sm">
                  <img src={previewUrl} alt="Uploaded preview" className="h-full w-full rounded-[24px] object-cover" />
                </div>
                <div className="mt-4 text-center">
                  <p className="text-sm font-semibold text-[color:var(--ink)]">{file?.name || "Portrait selected"}</p>
                  <p className="mt-1 text-xs text-[color:var(--muted)]">
                    {hasUploaded ? "Ready for studio tools" : "Uploading to the Django API"}
                  </p>
                </div>
                <div className="mt-4 flex flex-wrap justify-center gap-3">
                  <Button onClick={open} variant="secondary" icon={ImagePlus}>
                    Replace Photo
                  </Button>
                  <Button onClick={onClear} variant="ghost">
                    Clear
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.section>
  );
}
