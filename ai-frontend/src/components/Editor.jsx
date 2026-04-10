export default function Editor({ image, onRemoveBg, result, loading, jobId }) {
  const handleDownload = async () => {
    try {
      const { downloadResult } = await import("../services/api");
      await downloadResult(jobId);
    } catch (error) {
      alert("Download failed: " + error.message);
    }
  };

  return (
    <div>
      <h3>Preview</h3>

      {image && (
        <img src={URL.createObjectURL(image)} width="200" />
      )}

      <br /><br />

      <button 
        onClick={onRemoveBg}
        disabled={loading || !jobId}
        style={{
          padding: "10px 20px",
          backgroundColor: (loading || !jobId) ? "#ccc" : "#007bff",
          color: "white",
          border: "none",
          borderRadius: "4px",
          cursor: (loading || !jobId) ? "not-allowed" : "pointer",
          fontSize: "16px"
        }}
      >
        {loading ? "Processing..." : !jobId ? "Waiting for upload..." : "Remove Background"}
      </button>

      <br /><br />

      {result && (
        <div>
          <h3>Result</h3>
          <img src={result} width="200" />
          <br />
          <button
            onClick={handleDownload}
            style={{
              padding: "10px 20px",
              backgroundColor: "#28a745",
              color: "white",
              border: "none",
              borderRadius: "4px",
              cursor: "pointer",
              fontSize: "16px"
            }}
          >
            Download
          </button>
        </div>
      )}
    </div>
  );
}