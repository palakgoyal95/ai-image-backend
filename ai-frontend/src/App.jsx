import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Header from "./components/Header";
import UploadCard from "./components/UploadCard";
import ResultCard from "./components/ResultCard";
import Button from "./components/Button";
import Loader from "./components/Loader";
import {
  uploadImage,
  getStatus,
  removeBg,
  getResultUrl,
  downloadResult,
} from "./services/api";
import { Zap, AlertCircle } from "lucide-react";

function App() {
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window !== "undefined") {
      return document.documentElement.classList.contains("dark");
    }
    return false;
  });

  const [jobId, setJobId] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add("dark");
      document.body.style.colorScheme = "dark";
    } else {
      document.documentElement.classList.remove("dark");
      document.body.style.colorScheme = "light";
    }
  }, [darkMode]);

  const handleUpload = async (uploadedFile) => {
    try {
      setUploading(true);
      setError(null);
      setJobId(null);
      setResult(null);
      setStatusMessage("Uploading your image...");

      console.log("Uploading file:", uploadedFile.name);
      const res = await uploadImage(uploadedFile);
      console.log("Upload response:", res.data);

      if (res.data.jobId) {
        setJobId(res.data.jobId);
        setStatusMessage("✓ Image uploaded successfully!");
        setTimeout(() => setStatusMessage(""), 2000);
        console.log("Job ID set to:", res.data.jobId);
      } else {
        setError("Upload succeeded but no job ID returned");
        console.error("No jobId in response:", res.data);
      }
    } catch (err) {
      setError(`Upload failed: ${err.message}`);
      console.error(err);
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveBg = async () => {
    try {
      setError(null);
      setProcessing(true);
      setLoading(true);
      setStatusMessage("Processing your image...");

      await removeBg(jobId);

      const interval = setInterval(async () => {
        try {
          const res = await getStatus(jobId);

          if (res.data.status === "completed") {
            setResult(getResultUrl(jobId));
            setStatusMessage("✓ Background removed successfully!");
            setProcessing(false);
            setLoading(false);
            clearInterval(interval);
          } else if (res.data.status === "failed") {
            setError(`Processing failed: ${res.data.error}`);
            setProcessing(false);
            setLoading(false);
            clearInterval(interval);
          }
        } catch (err) {
          console.error("Status check error:", err);
        }
      }, 2000);
    } catch (err) {
      setError(`Remove background failed: ${err.message}`);
      setProcessing(false);
      setLoading(false);
      console.error(err);
    }
  };

  const handleDownload = async () => {
    try {
      await downloadResult(jobId);
    } catch (err) {
      setError(`Download failed: ${err.message}`);
    }
  };

  const handleReset = () => {
    setJobId(null);
    setResult(null);
    setError(null);
    setStatusMessage("");
  };

  return (
    <div className="min-h-screen transition-colors duration-300">
      <Header darkMode={darkMode} setDarkMode={setDarkMode} />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16">
        {/* Error Alert */}
        <AnimatePresence>
          {error && (
            <motion.div
              className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 flex items-center gap-3"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-semibold text-red-900 dark:text-red-200">{error}</p>
              </div>
              <button
                onClick={() => setError(null)}
                className="text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300"
              >
                ✕
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Status Message */}
        <AnimatePresence>
          {statusMessage && (
            <motion.div
              className="mb-6 p-4 rounded-xl bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 flex items-center gap-3"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <Zap className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
              <p className="font-medium text-blue-900 dark:text-blue-200">{statusMessage}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Content */}
        <div className="space-y-8">
          {!result ? (
            <>
              {/* Upload Section */}
              <UploadCard
                onUpload={handleUpload}
                uploading={uploading}
                hasUploaded={!!jobId}
              />

              {/* Action Button */}
              {jobId && (
                <motion.div
                  className="flex justify-center"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <Button
                    onClick={handleRemoveBg}
                    disabled={!jobId || loading}
                    loading={loading}
                    size="lg"
                    variant="primary"
                  >
                    {loading ? "Processing..." : "Remove Background"}
                  </Button>
                </motion.div>
              )}

              {/* Loading State */}
              {processing && (
                <motion.div
                  className="flex justify-center py-12"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                >
                  <Loader message="Removing background..." />
                </motion.div>
              )}
            </>
          ) : (
            <>
              {/* Result Section */}
              <ResultCard
                result={result}
                jobId={jobId}
                onDownload={handleDownload}
              />

              {/* Reset Button */}
              <motion.div
                className="flex justify-center"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <Button
                  onClick={handleReset}
                  variant="secondary"
                  size="md"
                >
                  Process Another Image
                </Button>
              </motion.div>
            </>
          )}
        </div>

        {/* Footer */}
        <motion.footer
          className="mt-16 pt-8 border-t border-slate-200 dark:border-slate-700 text-center text-slate-500 dark:text-slate-400"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
        >
          <p>✨ Powered by AI • Remove backgrounds in seconds</p>
        </motion.footer>
      </main>
    </div>
  );
}

export default App;