import {
  startTransition,
  useDeferredValue,
  useEffect,
  useEffectEvent,
  useState,
} from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Clock3,
  Crop,
  Download,
  Palette,
  ScanFace,
  Scissors,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { Toaster, toast } from "sonner";

import Header from "./components/Header";
import UploadCard from "./components/UploadCard";
import StudioPreview from "./components/StudioPreview";
import Button from "./components/Button";
import Loader from "./components/Loader";
import {
  applyStyle,
  downloadResult,
  enhanceFace,
  getResultBlob,
  getResultUrl,
  getStatus,
  removeBg,
  uploadImage,
} from "./services/api";

const styleOptions = [
  {
    id: "professional",
    label: "Professional",
    description: "Balanced color and a cleaner studio-ready finish.",
  },
  {
    id: "editorial",
    label: "Editorial",
    description: "Sharper contrast for a polished magazine look.",
  },
  {
    id: "cinematic",
    label: "Cinematic",
    description: "Cooler shadows with a more dramatic grade.",
  },
  {
    id: "dreamy",
    label: "Dreamy",
    description: "Softer highlights for creative profile pictures.",
  },
];

const backgroundOptions = [
  { id: "keep", label: "Keep", hint: "Use the current background." },
  { id: "transparent", label: "Transparent", hint: "Export a clean PNG cut-out." },
  { id: "studio", label: "Studio", hint: "Soft gradient portrait backdrop." },
  { id: "sunset", label: "Sunset", hint: "Creative warm gradient scene." },
  { id: "blur", label: "Blur", hint: "Blur the original background." },
  { id: "solid", label: "Solid", hint: "Use a custom color." },
];

const artisticBackgroundEffects = [
  { id: "effect-studio-mint", label: "Studio Mint", mode: "studio" },
  { id: "effect-soft-sun", label: "Soft Sun", mode: "sunset" },
  { id: "effect-clean-blur", label: "Clean Blur", mode: "blur" },
  { id: "effect-sand", label: "Sand Matte", mode: "solid", color: "#ddc4a7" },
  { id: "effect-ice", label: "Ice Blue", mode: "solid", color: "#9fc6df" },
  { id: "effect-charcoal", label: "Charcoal", mode: "solid", color: "#3d4655" },
  { id: "effect-olive", label: "Olive Studio", mode: "solid", color: "#7f9574" },
  { id: "effect-rose", label: "Rose Wall", mode: "solid", color: "#cf9085" },
  { id: "effect-lavender", label: "Lavender Air", mode: "solid", color: "#b8acd7" },
  { id: "effect-teal", label: "Teal Glow", mode: "solid", color: "#4f9fa4" },
];

const shapeOptions = [
  { id: "square", label: "Square" },
  { id: "rounded", label: "Rounded" },
  { id: "circle", label: "Circle" },
  { id: "portrait", label: "Portrait" },
  { id: "diamond", label: "Diamond" },
  { id: "hex", label: "Hex" },
];

const stackHighlights = [
  {
    title: "Frontend",
    copy: "React, motion-driven previews, and a single-screen studio flow.",
  },
  {
    title: "Backend",
    copy: "Django endpoints keep the workflow simple while the AI service stays isolated.",
  },
  {
    title: "AI Layer",
    copy: "Ready for rembg today, with local brightness, detail, and artistic effects layered on top.",
  },
];

const heroHighlights = [
  {
    title: "Portrait Tune",
    copy: "Adjust brightness, contrast, and detail without leaving the builder.",
  },
  {
    title: "Style Shift",
    copy: "Apply cinematic, editorial, and dreamy style treatments quickly.",
  },
  {
    title: "Background Cleanup",
    copy: "Switch between cut-out, blur, studio gradients, or a custom solid scene.",
  },
];

const heroMosaicFallbacks = {
  original: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=900&q=80",
  styled: "https://images.unsplash.com/photo-1542206395-9feb3edaa68d?auto=format&fit=crop&w=1200&q=80",
  cutout: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=900&q=80",
  tune: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=900&q=80",
  builder: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=900&q=80",
};

const processingLabels = {
  upload: "Uploading the selfie to the Django backend...",
  "remove-bg": "Removing the background and preparing a clean cut-out...",
  "apply-style": "Applying profile builder settings and background treatment...",
  "enhance-face": "Running a portrait enhancement pass...",
  "batch-effects": "Generating previews for all artistic effects...",
};

const sleep = (duration) => new Promise((resolve) => window.setTimeout(resolve, duration));
const formatSignedValue = (value) => `${value > 0 ? "+" : ""}${value}`;

const downloadFromObjectUrl = (url, filename) => {
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  link.parentNode.removeChild(link);
};

export default function StudioApp() {
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === "undefined") {
      return false;
    }
    return document.documentElement.classList.contains("dark");
  });
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [resultUrl, setResultUrl] = useState(null);
  const [jobId, setJobId] = useState(null);
  const [jobState, setJobState] = useState(null);
  const [busyAction, setBusyAction] = useState(null);
  const [error, setError] = useState("");
  const [selectedStyle, setSelectedStyle] = useState("professional");
  const [backgroundMode, setBackgroundMode] = useState("studio");
  const [backgroundColor, setBackgroundColor] = useState("#d7efe8");
  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [detailBoost, setDetailBoost] = useState(0);
  const [enhanceOnApply, setEnhanceOnApply] = useState(true);
  const [faceBrightness, setFaceBrightness] = useState(8);
  const [selectedArtEffect, setSelectedArtEffect] = useState(artisticBackgroundEffects[0]);
  const [appliedArtEffectId, setAppliedArtEffectId] = useState(null);
  const [artEffectPreviewUrls, setArtEffectPreviewUrls] = useState({});
  const [artEffectsGeneratedForJobId, setArtEffectsGeneratedForJobId] = useState(null);
  const [previewShape, setPreviewShape] = useState("square");

  const deferredResultUrl = useDeferredValue(resultUrl);
  const currentPreview = deferredResultUrl || previewUrl;
  const isBusy = Boolean(busyAction);
  const location = useLocation();
  const navigate = useNavigate();
  const currentPage =
    location.pathname === "/upload"
      ? "upload"
      : location.pathname === "/editor"
        ? "editor"
        : location.pathname === "/tools/remove-background"
          ? "tool-remove-background"
          : location.pathname === "/tools/artistic-background-effects"
            ? "tool-artistic-background-effects"
            : location.pathname === "/tools/face-enhancement"
              ? "tool-face-enhancement"
              : location.pathname === "/tools/change-shape"
                ? "tool-change-shape"
                : "home";
  const isGroupMode = Boolean(jobState?.groupMode);
  const enhancementLabel = isGroupMode ? "Enhance group during style apply" : "Enhance face during style apply";
  const enhancementHelp = isGroupMode
    ? "Group photos use a softer detail boost and a framed portrait blend when the background changes."
    : "Useful when you want the style pass and retouching to happen together.";
  const selectedBackgroundLabel = backgroundOptions.find((option) => option.id === backgroundMode)?.label || "Keep";

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    document.body.style.colorScheme = darkMode ? "dark" : "light";
  }, [darkMode]);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return undefined;
    }

    const nextPreviewUrl = URL.createObjectURL(file);
    setPreviewUrl(nextPreviewUrl);

    return () => URL.revokeObjectURL(nextPreviewUrl);
  }, [file]);

  useEffect(() => {
    return () => {
      Object.values(artEffectPreviewUrls).forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, [artEffectPreviewUrls]);

  useEffect(() => {
    if (!jobState || busyAction) {
      return;
    }

    setBrightness(jobState.brightness ?? 0);
    setContrast(jobState.contrast ?? 0);
    setDetailBoost(jobState.detailBoost ?? 0);
  }, [jobState, busyAction]);

  const syncJobState = useEffectEvent((data) => {
    startTransition(() => {
      setJobState(data);
      if (data?.jobId) {
        setResultUrl(`${getResultUrl(data.jobId)}?v=${Date.now()}`);
      }
    });
  });

  const waitForCompletion = async (activeJobId, successMessage, showSuccessToast = true) => {
    for (let attempt = 0; attempt < 45; attempt += 1) {
      const response = await getStatus(activeJobId);
      const nextJobState = response.data;
      syncJobState(nextJobState);

      if (nextJobState.status === "completed") {
        if (showSuccessToast && successMessage) {
          toast.success(successMessage);
        }
        return nextJobState;
      }

      if (nextJobState.status === "failed") {
        throw new Error(nextJobState.error || "Processing failed");
      }

      await sleep(1200);
    }

    throw new Error("The request took too long to finish.");
  };

  const handleUpload = async (nextFile) => {
    Object.values(artEffectPreviewUrls).forEach((url) => {
      URL.revokeObjectURL(url);
    });

    setBusyAction("upload");
    setError("");
    setFile(nextFile);
    setAppliedArtEffectId(null);
    setArtEffectPreviewUrls({});
    setArtEffectsGeneratedForJobId(null);

    startTransition(() => {
      setJobId(null);
      setJobState(null);
      setResultUrl(null);
    });

    try {
      const response = await uploadImage(nextFile);
      const nextJobId = response.data.jobId;
      setJobId(nextJobId);

      const statusResponse = await getStatus(nextJobId);
      syncJobState(statusResponse.data);
      toast.success("Selfie uploaded. You can start styling it now.");
    } catch (uploadError) {
      setError(uploadError.message);
      toast.error(uploadError.message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleClear = () => {
    Object.values(artEffectPreviewUrls).forEach((url) => {
      URL.revokeObjectURL(url);
    });

    setFile(null);
    setResultUrl(null);
    setJobId(null);
    setJobState(null);
    setError("");
    setBrightness(0);
    setContrast(0);
    setDetailBoost(0);
    setAppliedArtEffectId(null);
    setArtEffectPreviewUrls({});
    setArtEffectsGeneratedForJobId(null);
  };

  const runJobAction = async (actionKey, requestFn, successMessage) => {
    if (!jobId) {
      return null;
    }

    setBusyAction(actionKey);
    setError("");

    try {
      await requestFn();
      const completedState = await waitForCompletion(jobId, successMessage);
      return completedState;
    } catch (actionError) {
      setError(actionError.message);
      toast.error(actionError.message);
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveBackground = async () => {
    await runJobAction("remove-bg", () => removeBg(jobId), "Background removed.");
  };

  const handleApplyLook = async () => {
    await runJobAction(
      "apply-style",
      () =>
        applyStyle(jobId, {
          style: selectedStyle,
          backgroundMode,
          backgroundColor,
          brightness,
          contrast,
          detailBoost,
          outfitMode: "keep",
          outfitColor: "#334155",
          enhanceFace: enhanceOnApply,
        }),
      "Studio look ready."
    );
  };

  useEffect(() => {
    if (currentPage === "tool-remove-background") {
      setBackgroundMode("transparent");
    }
    if (currentPage === "tool-artistic-background-effects") {
      setBackgroundMode("studio");
      setSelectedArtEffect(artisticBackgroundEffects[0]);
      setAppliedArtEffectId(null);
    }
    if (currentPage === "tool-face-enhancement") {
      setFaceBrightness(8);
    }
    if (currentPage === "tool-change-shape") {
      setPreviewShape("circle");
    }
  }, [currentPage]);

  useEffect(() => {
    if (currentPage !== "tool-artistic-background-effects") {
      return;
    }

    if (!jobId || artEffectsGeneratedForJobId === jobId || busyAction) {
      return;
    }

    generateArtEffectPreviews(jobId);
  }, [artEffectsGeneratedForJobId, busyAction, currentPage, jobId]);

  const handleEnhanceFace = async () => {
    await runJobAction("enhance-face", () => enhanceFace(jobId), "Portrait enhancement finished.");
  };

  const handleApplyBackgroundOnly = async () => {
    await runJobAction(
      "apply-style",
      () =>
        applyStyle(jobId, {
          style: "original",
          backgroundMode: selectedArtEffect.mode,
          backgroundColor: selectedArtEffect.color || backgroundColor,
          brightness: 0,
          contrast: 0,
          detailBoost: 0,
          outfitMode: "keep",
          outfitColor: "#334155",
          enhanceFace: false,
        }),
      "Background effect applied."
    );
  };

  const handleApplyAndDownloadArtEffect = async (effect) => {
    const cachedPreview = artEffectPreviewUrls[effect.id];

    if (cachedPreview) {
      setSelectedArtEffect(effect);
      setAppliedArtEffectId(effect.id);
      setResultUrl(cachedPreview);
      downloadFromObjectUrl(cachedPreview, `result_${jobId}_${effect.id}.png`);
      toast.success(`${effect.label} downloaded.`);
      return;
    }

    if (!jobId || isBusy) {
      return;
    }

    setSelectedArtEffect(effect);

    const completedState = await runJobAction(
      "apply-style",
      () =>
        applyStyle(jobId, {
          style: "original",
          backgroundMode: effect.mode,
          backgroundColor: effect.color || backgroundColor,
          brightness: 0,
          contrast: 0,
          detailBoost: 0,
          outfitMode: "keep",
          outfitColor: "#334155",
          enhanceFace: false,
        }),
      `${effect.label} background applied.`
    );

    if (!completedState) {
      return;
    }

    try {
      setAppliedArtEffectId(effect.id);
      await downloadResult(jobId, `result_${jobId}_${effect.id}.png`);
      toast.success(`${effect.label} downloaded.`);
    } catch (downloadError) {
      setError(downloadError.message);
      toast.error(downloadError.message);
    }
  };

  const generateArtEffectPreviews = useEffectEvent(async (activeJobId) => {
    if (!activeJobId || busyAction) {
      return;
    }

    setBusyAction("batch-effects");
    setError("");

    const nextPreviewUrls = {};

    try {
      for (const effect of artisticBackgroundEffects) {
        setSelectedArtEffect(effect);

        await applyStyle(activeJobId, {
          style: "original",
          backgroundMode: effect.mode,
          backgroundColor: effect.color || backgroundColor,
          brightness: 0,
          contrast: 0,
          detailBoost: 0,
          outfitMode: "keep",
          outfitColor: "#334155",
          enhanceFace: false,
        });

        await waitForCompletion(activeJobId, "", false);
        const blob = await getResultBlob(activeJobId);
        nextPreviewUrls[effect.id] = window.URL.createObjectURL(blob);
      }

      setArtEffectPreviewUrls((previous) => {
        Object.values(previous).forEach((url) => {
          URL.revokeObjectURL(url);
        });
        return nextPreviewUrls;
      });

      const firstEffect = artisticBackgroundEffects[0];
      if (firstEffect && nextPreviewUrls[firstEffect.id]) {
        setSelectedArtEffect(firstEffect);
        setResultUrl(nextPreviewUrls[firstEffect.id]);
      }

      setArtEffectsGeneratedForJobId(activeJobId);
      toast.success("All artistic effect previews are ready.");
    } catch (previewError) {
      Object.values(nextPreviewUrls).forEach((url) => {
        URL.revokeObjectURL(url);
      });
      setError(previewError.message);
      toast.error(previewError.message);
    } finally {
      setBusyAction(null);
    }
  });

  const handleApplyFaceEnhancement = async () => {
    await runJobAction(
      "apply-style",
      () =>
        applyStyle(jobId, {
          style: "original",
          backgroundMode: "keep",
          backgroundColor,
          brightness: faceBrightness,
          contrast: 0,
          detailBoost: 0,
          outfitMode: "keep",
          outfitColor: "#334155",
          enhanceFace: true,
        }),
      "Face enhancement and brightness adjustment applied."
    );
  };

  const handleDownload = async () => {
    if (!jobId) {
      return;
    }

    try {
      await downloadResult(jobId);
      toast.success("Download started.");
    } catch (downloadError) {
      setError(downloadError.message);
      toast.error(downloadError.message);
    }
  };

  const currentStatusMessage = isBusy
    ? processingLabels[busyAction]
    : jobState?.step || "Upload a selfie or small group photo to start building a profile picture.";

  const isToolPage = currentPage.startsWith("tool-");
  const isEditorFamilyPage = currentPage === "editor" || isToolPage;
  const toolPageMeta = {
    "tool-remove-background": {
      title: "Remove Background Tool",
      copy: "Cleanly remove the background and export polished profile-ready cut-outs.",
      actionLabel: "Run Remove Background",
      action: handleRemoveBackground,
      icon: Scissors,
    },
    "tool-artistic-background-effects": {
      title: "Artistic Background Effects",
      copy: "Pick one of 10 artistic background looks and download exactly the one you want.",
      actionLabel: "Apply Background Effect",
      action: handleApplyBackgroundOnly,
      icon: Palette,
    },
    "tool-face-enhancement": {
      title: "Face Enhancement",
      copy: "Enhance the face and fine tune brightness for cleaner portraits.",
      actionLabel: "Apply Face Enhancement",
      action: handleApplyFaceEnhancement,
      icon: ScanFace,
    },
    "tool-change-shape": {
      title: "Image Shape Changer",
      copy: "Change the image frame shape for your profile output preview.",
      actionLabel: "Preview Shape",
      action: () => toast.success("Shape updated in preview."),
      icon: Crop,
    },
  };

  const quickEditCards = [
    {
      title: "Remove Background",
      copy: "Run clean cut-out before styling.",
      icon: Scissors,
      onClick: handleRemoveBackground,
      disabled: !jobId || isBusy,
    },
    {
      title: "Pattern Background",
      copy: "Switch to studio gradient backdrop.",
      icon: Palette,
      onClick: () => setBackgroundMode("studio"),
      disabled: isBusy,
    },
    {
      title: "Solid Color",
      copy: "Use your custom background color.",
      icon: SlidersHorizontal,
      onClick: () => setBackgroundMode("solid"),
      disabled: isBusy,
    },
    {
      title: "Artistic Effect",
      copy: "Apply cinematic tone with stronger detail.",
      icon: Sparkles,
      onClick: () => {
        setSelectedStyle("cinematic");
        setContrast(10);
        setDetailBoost(18);
        toast.success("Artistic preset applied.");
      },
      disabled: isBusy,
    },
  ];

  const backgroundPresetGallery = [
    { id: "sunshine", label: "Sunshine", className: "preset-bg-sun", mode: "solid", color: "#f1df03" },
    { id: "ice", label: "Ice Blue", className: "preset-bg-ice", mode: "solid", color: "#a9c8e8" },
    { id: "amber", label: "Amber", className: "preset-bg-amber", mode: "solid", color: "#d17b12" },
    { id: "rose", label: "Rose Wall", className: "preset-bg-rose", mode: "solid", color: "#d08b78" },
    { id: "violet", label: "Violet", className: "preset-bg-violet", mode: "solid", color: "#6459c4" },
    { id: "spot", label: "Spotlight", className: "preset-bg-spot", mode: "studio" },
  ];

  const applyBackgroundPreset = (preset) => {
    setBackgroundMode(preset.mode);
    if (preset.color) {
      setBackgroundColor(preset.color);
    }
    toast.success(`${preset.label} preset selected.`);
  };

  const homeToolCards = [
    {
      title: "Remove Background",
      copy: "Clean profile cut-out for LinkedIn and social media.",
      image: heroMosaicFallbacks.original,
      icon: Scissors,
      action: () => {
        navigate("/tools/remove-background");
      },
    },
    {
      title: "Artistic Background Effects",
      copy: "Apply one of 10 artistic backgrounds while keeping your subject untouched.",
      image: heroMosaicFallbacks.tune,
      icon: Palette,
      action: () => {
        navigate("/tools/artistic-background-effects");
      },
    },
    {
      title: "Face Enhancement",
      copy: "Enhance faces and adjust brightness in a dedicated portrait page.",
      image: heroMosaicFallbacks.cutout,
      icon: ScanFace,
      action: () => {
        navigate("/tools/face-enhancement");
      },
    },
    {
      title: "Change Shape",
      copy: "Try circle, rounded, portrait, diamond, or hex image shapes.",
      image: heroMosaicFallbacks.styled,
      icon: Crop,
      action: () => {
        navigate("/tools/change-shape");
      },
    },
  ];

  return (
    <div className="app-shell">
      <div className="ambient-orb ambient-orb-one" />
      <div className="ambient-orb ambient-orb-two" />

      <Header darkMode={darkMode} setDarkMode={setDarkMode} />

      <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 md:px-6">
        {currentPage === "home" ? (
        <section className="hero-shell mx-auto max-w-5xl space-y-8">
          <motion.div
            className="hero-copy px-1 pt-2 md:pt-6"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <p className="hero-kicker">Editorial-style profile builder for selfies and small group portraits</p>
            <h1 className="hero-title hero-display max-w-3xl">
              Build cleaner profile pictures with softer studio direction and
              <span className="hero-word"> quicker creative control.</span>
            </h1>
            <p className="hero-lead mt-6 max-w-2xl text-base leading-8 text-(--muted) md:text-lg">
              Upload one photo, polish the light, sharpen detail, switch backgrounds, and apply artistic looks from
              a single builder flow that stays connected to your Django workflow.
            </p>

            <div className="hero-actions mt-8 flex flex-wrap gap-3">
              <Button
                onClick={() => navigate("/editor")}
                variant="accent"
                size="lg"
                className="min-w-50"
              >
                Open Editor Page
              </Button>
              <Button
                onClick={() => navigate("/tools/remove-background")}
                variant="secondary"
                size="lg"
                className="min-w-57.5"
              >
                Open Tool Pages
              </Button>
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <span className="stat-chip">Choose Tool</span>
              <ArrowRight className="hidden h-4 w-4 self-center text-(--muted) md:block" />
              <span className="stat-chip">Upload</span>
              <ArrowRight className="hidden h-4 w-4 self-center text-(--muted) md:block" />
              <span className="stat-chip">Apply</span>
              <ArrowRight className="hidden h-4 w-4 self-center text-(--muted) md:block" />
              <span className="stat-chip">Download</span>
            </div>

            <div className="hero-highlights mt-8 grid gap-4 md:grid-cols-3">
              {heroHighlights.map((item) => (
                <div key={item.title} className="hero-note-card">
                  <p className="text-sm font-semibold text-(--ink)">{item.title}</p>
                  <p className="mt-2 text-sm leading-6 text-(--muted)">{item.copy}</p>
                </div>
              ))}
            </div>
          </motion.div>

          <motion.aside
            className="hero-visual relative"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08 }}
          >
            <div className="hero-mosaic hero-mosaic-ref">
              <div className="floating-note floating-note-top">
                <Sparkles className="h-4 w-4" />
                <span>Edit with AI Designer</span>
              </div>

              <div className="floating-note floating-note-left">
                <ShieldCheck className="h-4 w-4" />
                <span>Professional &amp; Creative</span>
              </div>

              <div className="floating-note floating-note-right">
                <Scissors className="h-4 w-4" />
                <span>{selectedBackgroundLabel} background</span>
              </div>

              <article className="mosaic-tile tile-a">
                <img src={previewUrl || heroMosaicFallbacks.original} alt="Original portrait sample" className="mosaic-photo" />
              </article>

              <article className="mosaic-tile tile-b">
                <img src={currentPreview || heroMosaicFallbacks.styled} alt="Styled portrait sample" className="mosaic-photo" />
              </article>

              <article className="mosaic-tile tile-c tile-compare">
                <img src={currentPreview || heroMosaicFallbacks.builder} alt="Portrait compare left" className="mosaic-photo split-left" />
                <img src={heroMosaicFallbacks.tune} alt="Portrait compare right" className="mosaic-photo split-right" />
                <span className="split-handle" />
              </article>

              <article className="mosaic-tile tile-d">
                <img src={heroMosaicFallbacks.cutout} alt="Creative portrait sample" className="mosaic-photo" />
              </article>

              <article className="mosaic-tile tile-e">
                <img src={currentPreview || previewUrl || heroMosaicFallbacks.original} alt="Cut-out portrait sample" className="mosaic-photo" />
              </article>

              <article className="mosaic-tile tile-f">
                <img src={currentPreview || heroMosaicFallbacks.styled} alt="Clean profile portrait" className="mosaic-photo" />
              </article>

              <article className="mosaic-tile tile-g tile-pattern">
                <img src={heroMosaicFallbacks.original} alt="Patterned portrait sample" className="mosaic-photo" />
              </article>

              <article className="mosaic-tile tile-h">
                <img src={currentPreview || previewUrl || heroMosaicFallbacks.builder} alt="Refined portrait sample" className="mosaic-photo" />
              </article>

              <article className="mosaic-tile tile-i">
                <img src={heroMosaicFallbacks.tune} alt="Background portrait sample" className="mosaic-photo" />
              </article>
            </div>
          </motion.aside>
        </section>

        ) : null}

        {currentPage === "upload" ? (
        <section className="mt-8 grid gap-6 xl:grid-cols-[1.12fr_0.88fr]">
          <div className="space-y-6">
            <div id="upload-workspace">
              <UploadCard
                file={file}
                previewUrl={previewUrl}
                uploading={busyAction === "upload"}
                hasUploaded={Boolean(jobId)}
                onUpload={handleUpload}
                onClear={handleClear}
              />
            </div>
          </div>

          <div className="space-y-6">
            <motion.section
              className="panel-surface p-6 md:p-8"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.12 }}
            >
              <p className="eyebrow mb-3">Upload Status</p>
              <h2 className="text-2xl font-semibold tracking-tight text-(--ink)">Upload first, then continue to editor.</h2>

              <div className="mt-5 rounded-3xl border border-(--line) bg-white/55 p-5 dark:bg-white/6">
                <p className="text-sm font-semibold text-(--ink)">{currentStatusMessage}</p>
                <p className="mt-2 text-sm text-(--muted)">Once uploaded, move to the Editor page for background, pattern, color, and artistic effects.</p>
              </div>

              <Button
                onClick={() => navigate("/editor")}
                icon={ArrowRight}
                variant="accent"
                className="mt-6 w-full"
              >
                Continue to Editor
              </Button>
            </motion.section>
          </div>
        </section>
        ) : null}

        {isEditorFamilyPage ? (
        <section className={`mt-8 grid gap-6 ${isToolPage ? "grid-cols-1" : "xl:grid-cols-[1.08fr_0.92fr]"}`}>
          <div className="space-y-6">

            {isToolPage ? (
              <motion.section
                id="steps"
                className="panel-surface p-6 md:p-8"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45 }}
              >
                <p className="eyebrow mb-3">Steps</p>
                <h2 className="text-2xl font-semibold tracking-tight text-(--ink)">How to use this tool page</h2>
                <div className="mt-4 grid gap-3 md:grid-cols-4">
                  <div className="option-card">
                    <p className="text-sm font-semibold text-(--ink)">1. Open Tool</p>
                    <p className="mt-1 text-xs text-(--muted)">Select one tool from the Tools menu.</p>
                  </div>
                  <div className="option-card">
                    <p className="text-sm font-semibold text-(--ink)">2. Upload Image</p>
                    <p className="mt-1 text-xs text-(--muted)">Upload directly on this page.</p>
                  </div>
                  <div className="option-card">
                    <p className="text-sm font-semibold text-(--ink)">3. Apply Tool</p>
                    <p className="mt-1 text-xs text-(--muted)">Run only this tool's action.</p>
                  </div>
                  <div className="option-card">
                    <p className="text-sm font-semibold text-(--ink)">4. Preview + Download</p>
                    <p className="mt-1 text-xs text-(--muted)">Check result and download PNG.</p>
                  </div>
                </div>
              </motion.section>
            ) : null}

            {isToolPage ? (
              <motion.section
                className="panel-surface p-6 md:p-8"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.01 }}
              >
                <p className="eyebrow mb-3">Tool Upload</p>
                <h2 className="text-2xl font-semibold tracking-tight text-(--ink)">Upload image for this tool</h2>
                <p className="mt-2 text-sm text-(--muted)">
                  Every tool page now has its own upload option, so you can upload and process from the same screen.
                </p>

                <div className="mt-5">
                  <UploadCard
                    file={file}
                    previewUrl={previewUrl}
                    uploading={busyAction === "upload"}
                    hasUploaded={Boolean(jobId)}
                    onUpload={handleUpload}
                    onClear={handleClear}
                  />
                </div>
              </motion.section>
            ) : null}

            {isToolPage ? (
              <motion.section
                className="panel-surface p-6 md:p-8"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.03 }}
              >
                <p className="eyebrow mb-3">Dedicated Tool Page</p>
                <h2 className="text-2xl font-semibold tracking-tight text-(--ink)">
                  {toolPageMeta[currentPage]?.title || "Editor Tool"}
                </h2>
                <p className="mt-3 text-sm leading-6 text-(--muted)">
                  {toolPageMeta[currentPage]?.copy || "Use this focused page to process the selected tool."}
                </p>

                {currentPage === "tool-remove-background" ? (
                  <Button
                    onClick={handleRemoveBackground}
                    icon={Scissors}
                    disabled={!jobId || isBusy}
                    loading={busyAction === "remove-bg"}
                    variant="accent"
                    className="mt-5"
                  >
                    Remove Background
                  </Button>
                ) : null}

                {currentPage === "tool-artistic-background-effects" ? (
                  <div className="mt-5 space-y-4">
                    <p className="mini-label">Background effects (10 presets)</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {artisticBackgroundEffects.map((effect) => {
                        const previewUrlForEffect = artEffectPreviewUrls[effect.id];
                        const isApplied = appliedArtEffectId === effect.id;
                        const isActive =
                          selectedArtEffect.id === effect.id ||
                          (effect.mode === "solid" &&
                            backgroundMode === "solid" &&
                            backgroundColor.toLowerCase() === effect.color?.toLowerCase()) ||
                          (effect.mode !== "solid" && backgroundMode === effect.mode);

                        return (
                          <div key={effect.id} className={`option-card ${isActive ? "option-card-active" : ""}`}>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedArtEffect(effect);
                                if (previewUrlForEffect) {
                                  setResultUrl(previewUrlForEffect);
                                }
                              }}
                              className="w-full text-left"
                            >
                              <div className="effect-thumb-shell">
                                {previewUrlForEffect ? (
                                  <img
                                    src={previewUrlForEffect}
                                    alt={`${effect.label} effect preview`}
                                    className="effect-thumb"
                                  />
                                ) : (
                                  <div className="effect-thumb-placeholder">
                                    {busyAction === "batch-effects" ? "Generating preview..." : "Preview pending"}
                                  </div>
                                )}
                              </div>

                              <p className="text-sm font-semibold text-(--ink)">{effect.label}</p>
                              <p className="mt-1 text-xs text-(--muted)">
                                {effect.mode === "solid" ? `Solid ${effect.color?.toUpperCase()}` : `${effect.mode} background`}
                              </p>
                            </button>

                            <Button
                              onClick={() => handleApplyAndDownloadArtEffect(effect)}
                              icon={Download}
                              disabled={!jobId || isBusy}
                              loading={busyAction === "apply-style" && isActive}
                              variant="secondary"
                              size="sm"
                              className={`mt-3 w-full effect-action-button ${isApplied ? "effect-action-applied" : "effect-action-idle"}`}
                            >
                              {isApplied ? "Applied + Download" : "Choose + Download"}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {currentPage === "tool-face-enhancement" ? (
                  <div className="mt-5 space-y-4">
                    <label className="control-panel">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-(--ink)">Brightness for face enhancement</p>
                          <p className="mt-1 text-xs leading-5 text-(--muted)">
                            Tune brightness while running face enhancement on the same page.
                          </p>
                        </div>
                        <span className="status-pill">{formatSignedValue(faceBrightness)}</span>
                      </div>
                      <input
                        type="range"
                        min="-20"
                        max="25"
                        step="1"
                        value={faceBrightness}
                        onChange={(event) => setFaceBrightness(Number(event.target.value))}
                        className="studio-slider mt-4"
                      />
                    </label>

                    <Button
                      onClick={handleApplyFaceEnhancement}
                      icon={ScanFace}
                      disabled={!jobId || isBusy}
                      loading={busyAction === "apply-style"}
                      variant="accent"
                      className="w-full"
                    >
                      Enhance Face + Apply Brightness
                    </Button>
                  </div>
                ) : null}

                {currentPage === "tool-change-shape" ? (
                  <div className="mt-5 space-y-4">
                    <p className="mini-label">Choose image shape</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {shapeOptions.map((shape) => (
                        <button
                          key={shape.id}
                          type="button"
                          onClick={() => setPreviewShape(shape.id)}
                          className={`option-card text-left ${previewShape === shape.id ? "option-card-active" : ""}`}
                        >
                          <p className="text-sm font-semibold text-(--ink)">{shape.label}</p>
                          <p className="mt-1 text-xs text-(--muted)">Preview in {shape.label.toLowerCase()} frame.</p>
                        </button>
                      ))}
                    </div>

                    <Button
                      onClick={() => toast.success("Shape updated in preview.")}
                      icon={Crop}
                      variant="secondary"
                      className="w-full"
                    >
                      Keep {previewShape} Shape
                    </Button>
                  </div>
                ) : null}
              </motion.section>
            ) : null}

            <StudioPreview
              originalPreview={previewUrl}
              currentPreview={currentPreview}
              jobState={jobState}
              onDownload={handleDownload}
              canDownload={Boolean(jobId && currentPreview)}
              previewShape={previewShape}
            />

            <motion.section
              id="studio-controls"
              className="panel-surface p-6 md:p-8"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.12 }}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="eyebrow mb-3">Processing Status</p>
                  <h2 className="text-2xl font-semibold tracking-tight text-(--ink)">Stay on a single page while the job updates.</h2>
                </div>
                <span className="status-pill">{jobState?.status || "idle"}</span>
              </div>

              <div className="mt-5 rounded-3xl border border-(--line) bg-white/55 p-5 dark:bg-white/6">
                {isBusy ? (
                  <Loader message={currentStatusMessage} />
                ) : (
                  <div>
                    <p className="text-sm font-semibold text-(--ink)">{currentStatusMessage}</p>
                    <p className="mt-1 text-sm text-(--muted)">
                      This mirrors your planned flow of upload, status polling, transformation, and download.
                    </p>
                  </div>
                )}
              </div>

              {isGroupMode ? (
                <div className="mt-4 rounded-[20px] border border-(--line) bg-amber-50/80 px-4 py-3 text-sm text-amber-900 dark:border-white/10 dark:bg-amber-300/10 dark:text-amber-100">
                  Group portrait mode is active. Background changes will use a softer framed blend to keep everyone in
                  the shot instead of a brittle full cut-out.
                </div>
              ) : null}

              {error ? (
                <div className="mt-4 rounded-[20px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
                  {error}
                </div>
              ) : null}

              {jobState?.history?.length ? (
                <div className="mt-6 space-y-3">
                  <p className="mini-label">Recent actions</p>
                  {jobState.history
                    .slice()
                    .reverse()
                    .map((entry) => (
                      <div key={`${entry.action}-${entry.timestamp}`} className="timeline-row">
                        <span className="timeline-dot" />
                        <div>
                          <p className="text-sm font-semibold text-(--ink)">{entry.detail}</p>
                          <p className="text-xs text-(--muted)">{entry.action}</p>
                        </div>
                      </div>
                    ))}
                </div>
              ) : null}
            </motion.section>
          </div>

          {!isToolPage ? (
          <div className="space-y-6">
            {currentPage === "editor" ? (
              <>
                <motion.section
                  className="panel-surface p-6 md:p-8"
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.06 }}
                >
                  <p className="eyebrow mb-3">Quick Action Cards</p>
                  <h2 className="text-2xl font-semibold tracking-tight text-(--ink)">Card format tools for background, remove BG, and artistic effects.</h2>
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {quickEditCards.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.title}
                          type="button"
                          onClick={item.onClick}
                          disabled={item.disabled}
                          className="option-card text-left"
                        >
                          <div className="flex items-center gap-3">
                            <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,rgba(15,118,110,0.16),rgba(245,158,11,0.2))] text-(--brand)">
                              <Icon className="h-5 w-5" />
                            </span>
                            <div>
                              <p className="text-sm font-semibold text-(--ink)">{item.title}</p>
                              <p className="text-xs text-(--muted)">{item.copy}</p>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </motion.section>

                <motion.section
                  className="panel-surface p-6 md:p-8"
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.1 }}
                >
                  <p className="eyebrow mb-3">Studio Controls</p>
                  <h2 className="text-2xl font-semibold tracking-tight text-(--ink) md:text-3xl">
                    Build the final look with a simple control stack.
                  </h2>
                  <p className="mt-3 text-sm leading-6 text-(--muted)">
                    The controls below now work more like a real profile picture builder: remove the background, tune the style, adjust brightness and detail, apply artistic effects, then download the result.
                  </p>

                  <div className="mt-6 grid gap-3 md:grid-cols-2">
                    <Button
                      onClick={handleRemoveBackground}
                      icon={Scissors}
                      disabled={!jobId || isBusy}
                      loading={busyAction === "remove-bg"}
                      variant="primary"
                      className="w-full"
                    >
                      {isGroupMode ? "Prepare Group Portrait" : "Remove Background"}
                    </Button>
                    <Button
                      onClick={handleEnhanceFace}
                      icon={ScanFace}
                      disabled={!jobId || isBusy}
                      loading={busyAction === "enhance-face"}
                      variant="secondary"
                      className="w-full"
                    >
                      {isGroupMode ? "Enhance Group" : "Enhance Face"}
                    </Button>
                  </div>

                  <div className="mt-8">
                    <p className="mini-label">Style presets</p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {styleOptions.map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => setSelectedStyle(option.id)}
                          className={`option-card ${selectedStyle === option.id ? "option-card-active" : ""}`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <p className="text-base font-semibold text-(--ink)">{option.label}</p>
                            {selectedStyle === option.id ? <span className="status-pill">Selected</span> : null}
                          </div>
                          <p className="mt-2 text-sm leading-6 text-(--muted)">{option.description}</p>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-8">
                    <p className="mini-label">Background mode</p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      {backgroundOptions.map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => setBackgroundMode(option.id)}
                          className={`option-card ${backgroundMode === option.id ? "option-card-active" : ""}`}
                        >
                          <p className="text-base font-semibold text-(--ink)">{option.label}</p>
                          <p className="mt-2 text-sm leading-6 text-(--muted)">{option.hint}</p>
                        </button>
                      ))}
                    </div>

                    {backgroundMode === "solid" ? (
                      <label className="mt-4 flex items-center gap-3 rounded-[20px] border border-(--line) bg-white/60 px-4 py-3 text-sm text-(--ink) dark:bg-white/6">
                        <span className="font-semibold">Solid background color</span>
                        <input type="color" value={backgroundColor} onChange={(event) => setBackgroundColor(event.target.value)} />
                        <span className="ml-auto text-(--muted)">{backgroundColor.toUpperCase()}</span>
                      </label>
                    ) : null}

                    <div className="mt-6">
                      <p className="mini-label">Background preview options</p>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {backgroundPresetGallery.map((preset) => {
                          const isSolidMatch =
                            preset.mode === "solid" &&
                            backgroundMode === "solid" &&
                            backgroundColor.toLowerCase() === preset.color?.toLowerCase();
                          const isModeMatch = preset.mode !== "solid" && backgroundMode === preset.mode;
                          const isActive = isSolidMatch || isModeMatch;

                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => applyBackgroundPreset(preset)}
                              className={`bg-preset-card ${isActive ? "bg-preset-card-active" : ""}`}
                            >
                              <div className={`bg-preset-preview ${preset.className}`}>
                                <img
                                  src={currentPreview || previewUrl || heroMosaicFallbacks.original}
                                  alt={`${preset.label} preview`}
                                  className="bg-preset-photo"
                                />
                              </div>
                              <p className="mt-2 text-sm font-semibold text-(--ink)">{preset.label}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="mt-8">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="mini-label">Profile builder adjustments</p>
                      <span className="status-pill">Brightness, contrast, and detail</span>
                    </div>

                    <div className="mt-3 space-y-3">
                      <label className="control-panel">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-(--ink)">Brightness</p>
                            <p className="mt-1 text-xs leading-5 text-(--muted)">
                              Lift darker selfies or pull back bright highlights.
                            </p>
                          </div>
                          <span className="status-pill">{formatSignedValue(brightness)}</span>
                        </div>
                        <input
                          type="range"
                          min="-30"
                          max="30"
                          step="1"
                          value={brightness}
                          onChange={(event) => setBrightness(Number(event.target.value))}
                          className="studio-slider mt-4"
                        />
                      </label>

                      <label className="control-panel">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-(--ink)">Contrast</p>
                            <p className="mt-1 text-xs leading-5 text-(--muted)">
                              Add punch for sharper profile photos or soften the scene.
                            </p>
                          </div>
                          <span className="status-pill">{formatSignedValue(contrast)}</span>
                        </div>
                        <input
                          type="range"
                          min="-25"
                          max="25"
                          step="1"
                          value={contrast}
                          onChange={(event) => setContrast(Number(event.target.value))}
                          className="studio-slider mt-4"
                        />
                      </label>

                      <label className="control-panel">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-(--ink)">Detail boost</p>
                            <p className="mt-1 text-xs leading-5 text-(--muted)">
                              Add a cleaner profile-picture finish without overdoing the sharpness.
                            </p>
                          </div>
                          <span className="status-pill">{Math.round(detailBoost)}</span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="40"
                          step="1"
                          value={detailBoost}
                          onChange={(event) => setDetailBoost(Number(event.target.value))}
                          className="studio-slider mt-4"
                        />
                      </label>
                    </div>
                  </div>

                  <label className="mt-6 flex items-center justify-between gap-4 rounded-[22px] border border-(--line) bg-white/60 px-4 py-4 dark:bg-white/6">
                    <div>
                      <p className="text-sm font-semibold text-(--ink)">{enhancementLabel}</p>
                      <p className="mt-1 text-xs leading-5 text-(--muted)">{enhancementHelp}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEnhanceOnApply((currentValue) => !currentValue)}
                      className={`toggle-switch ${enhanceOnApply ? "toggle-switch-on" : ""}`}
                    >
                      <span className="toggle-knob" />
                    </button>
                  </label>

                  <Button
                    onClick={handleApplyLook}
                    icon={Palette}
                    disabled={!jobId || isBusy}
                    loading={busyAction === "apply-style"}
                    variant="accent"
                    size="lg"
                    className="mt-6 w-full"
                  >
                    Apply Profile Builder Look
                  </Button>
                </motion.section>

                <motion.section
                  className="panel-surface p-6 md:p-8"
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.14 }}
                >
                  <p className="eyebrow mb-3">Architecture Snapshot</p>
                  <h2 className="text-2xl font-semibold tracking-tight text-(--ink)">This UI now reflects your stack more clearly.</h2>
                  <div className="mt-5 space-y-3">
                    {stackHighlights.map((item) => (
                      <div key={item.title} className="stack-card">
                        <div>
                          <p className="stack-title">{item.title}</p>
                          <p className="stack-copy">{item.copy}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.section>
              </>
            ) : (
              <motion.section
                className="panel-surface p-6 md:p-8"
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.06 }}
              >
                <p className="eyebrow mb-3">Tool Workflow</p>
                <h2 className="text-2xl font-semibold tracking-tight text-(--ink)">Dedicated page structure: upload, apply, preview.</h2>
                <p className="mt-3 text-sm leading-6 text-(--muted)">
                  Use this flow for every tool page:
                </p>

                <div className="mt-4 space-y-2 rounded-2xl border border-(--line) bg-white/60 p-4 text-sm text-(--ink) dark:bg-white/6">
                  <p>1. Upload an image in the Tool Upload section.</p>
                  <p>2. Run this specific tool only.</p>
                  <p>3. Review preview and download result.</p>
                </div>

                <div className="mt-5 space-y-3">
                  <Button
                    onClick={() => navigate("/upload")}
                    icon={ArrowRight}
                    variant="secondary"
                    className="w-full"
                  >
                    Open Upload Page
                  </Button>
                  <Button
                    onClick={() => navigate("/editor")}
                    icon={SlidersHorizontal}
                    variant="secondary"
                    className="w-full"
                  >
                    Open Full Editor
                  </Button>
                </div>
              </motion.section>
            )}
          </div>
          ) : null}
        </section>
        ) : null}

        {currentPage === "home" ? (
        <section className="mt-12">
          <div className="mb-5 flex items-center gap-3">
            <span className="rounded-full bg-green-500 px-4 py-1 text-xs font-bold uppercase tracking-wide text-white">Free</span>
            <h2 className="text-4xl font-semibold tracking-tight text-(--ink)">Basic Profile Picture Tools</h2>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
            {homeToolCards.map(({ title, copy, image, icon: Icon, action }, index) => (
              <motion.article
                key={title}
                className="panel-surface overflow-hidden p-5"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.1 + index * 0.05 }}
              >
                <div className="overflow-hidden rounded-3xl border border-(--line)">
                  <img src={image} alt={title} className="h-60 w-full object-cover" />
                </div>

                <h3 className="mt-5 text-[1.7rem] font-semibold tracking-tight text-(--ink)">{title}</h3>
                <p className="mt-2 text-base leading-7 text-(--muted)">{copy}</p>

                <button
                  type="button"
                  onClick={action}
                  className="mt-5 inline-flex items-center gap-2.5 rounded-2xl border border-(--line) bg-white/70 px-4 py-2.5 text-base font-semibold text-(--ink) transition hover:-translate-y-0.5 hover:bg-white dark:bg-white/8"
                >
                  <Icon className="h-5 w-5 text-(--brand)" />
                  Open Tool
                </button>
              </motion.article>
            ))}
          </div>
        </section>
        ) : null}

        <footer className="site-footer mt-14 rounded-[30px] border border-(--line) px-6 py-8">
          <div className="grid gap-6 md:grid-cols-3">
            <div>
              <p className="footer-title font-semibold text-(--ink)">Profile Picture Atelier</p>
              <p className="mt-2 text-sm leading-6 text-(--muted)">
                Professional portrait workflow with dedicated tools for background removal, background effects,
                face enhancement, and shape styling.
              </p>
            </div>

            <div>
              <p className="footer-subtitle font-semibold uppercase text-(--ink)">Navigation</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => navigate("/")} className="nav-link-pill">Home</button>
                <button type="button" onClick={() => navigate("/editor")} className="nav-link-pill">Editor</button>
              </div>
            </div>

            <div>
              <p className="footer-subtitle font-semibold uppercase text-(--ink)">Tools</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => navigate("/tools/remove-background")} className="nav-link-pill">Remove BG</button>
                <button type="button" onClick={() => navigate("/tools/artistic-background-effects")} className="nav-link-pill">Art BG</button>
                <button type="button" onClick={() => navigate("/tools/face-enhancement")} className="nav-link-pill">Face</button>
                <button type="button" onClick={() => navigate("/tools/change-shape")} className="nav-link-pill">Shape</button>
              </div>
            </div>
          </div>
        </footer>
      </main>

      <Toaster richColors position="top-right" />
    </div>
  );
}
