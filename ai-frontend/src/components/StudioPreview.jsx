import { motion } from "framer-motion";
import { Download, Image as ImageIcon, Sparkles } from "lucide-react";

import Button from "./Button";

const styleLabels = {
  original: "Natural",
  professional: "Professional",
  editorial: "Editorial",
  cinematic: "Cinematic",
  dreamy: "Dreamy",
};

const backgroundLabels = {
  keep: "Keep original",
  transparent: "Transparent",
  studio: "Studio gradient",
  sunset: "Sunset scene",
  blur: "Blurred background",
  solid: "Solid color",
};

const outfitLabels = {
  keep: "Keep outfit",
  charcoal: "Charcoal outfit",
  navy: "Navy outfit",
  emerald: "Emerald outfit",
  burgundy: "Burgundy outfit",
  ivory: "Ivory outfit",
  custom: "Custom outfit",
};

const formatSignedValue = (value) => `${value > 0 ? "+" : ""}${Math.round(value)}`;

const shapeClassById = {
  square: "preview-shape-square",
  rounded: "preview-shape-rounded",
  circle: "preview-shape-circle",
  portrait: "preview-shape-portrait",
  diamond: "preview-shape-diamond",
  hex: "preview-shape-hex",
};

function PreviewPanel({ title, image, checkerboard = false, previewShape = "square" }) {
  const shapeClass = shapeClassById[previewShape] || shapeClassById.square;

  return (
    <div className="space-y-3">
      <p className="mini-label">{title}</p>
      <div className={`preview-frame ${checkerboard ? "checkerboard" : ""}`}>
        {image ? (
          <div className={`preview-shape-shell ${shapeClass}`}>
            <img src={image} alt={title} className="h-full w-full object-contain bg-[color:var(--panel-soft)]" />
          </div>
        ) : (
          <div className="flex h-full min-h-[280px] flex-col items-center justify-center gap-3 text-center text-[color:var(--muted)]">
            <ImageIcon className="h-8 w-8" />
            <p className="max-w-[220px] text-sm">Your result preview will appear here after the first tool runs.</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function StudioPreview({ originalPreview, currentPreview, jobState, onDownload, canDownload, previewShape = "square" }) {
  return (
    <motion.section
      className="panel-surface overflow-hidden p-6 md:p-8"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.05 }}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow mb-3">Live Preview</p>
          <h2 className="text-2xl font-semibold tracking-tight text-[color:var(--ink)] md:text-3xl">
            Compare the original selfie with the current studio output.
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[color:var(--muted)]">
            The preview updates after each background, style, or enhancement action, which fits the fast stateless flow
            you outlined for the MVP.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <span className="status-pill">{styleLabels[jobState?.style] || "Natural"}</span>
          <span className="status-pill">{backgroundLabels[jobState?.backgroundMode] || "Keep original"}</span>
          {jobState?.enhanced ? <span className="status-pill">Face enhanced</span> : null}
          {jobState?.brightness ? <span className="status-pill">Brightness {formatSignedValue(jobState.brightness)}</span> : null}
          {jobState?.contrast ? <span className="status-pill">Contrast {formatSignedValue(jobState.contrast)}</span> : null}
          {jobState?.detailBoost ? <span className="status-pill">Detail {Math.round(jobState.detailBoost)}</span> : null}
          {jobState?.outfitMode && jobState.outfitMode !== "keep" ? (
            <span className="status-pill">{outfitLabels[jobState.outfitMode] || "Outfit edited"}</span>
          ) : null}
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <PreviewPanel title="Original selfie" image={originalPreview} previewShape={previewShape} />
        <PreviewPanel
          title="Current result"
          image={currentPreview}
          checkerboard={jobState?.backgroundMode === "transparent"}
          previewShape={previewShape}
        />
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-[24px] border border-[color:var(--line)] bg-white/55 p-4 dark:bg-white/6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,rgba(15,118,110,0.18),rgba(245,158,11,0.22))] text-[color:var(--brand)]">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[color:var(--ink)]">{jobState?.step || "Upload a selfie to begin"}</p>
            <p className="text-xs text-[color:var(--muted)]">
              Download is available as soon as a current result exists in temporary storage.
            </p>
          </div>
        </div>

        <Button onClick={onDownload} icon={Download} variant="accent" size="md" disabled={!canDownload}>
          Download PNG
        </Button>
      </div>
    </motion.section>
  );
}
