import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api";

const api = axios.create({
  baseURL: API_BASE_URL,
});

const extractError = (error, fallback) => {
  return error.response?.data?.error || error.message || fallback;
};

export const uploadImage = async (file) => {
  const formData = new FormData();
  formData.append("image", file);

  try {
    return await api.post("/upload/", formData);
  } catch (error) {
    throw new Error(extractError(error, "Upload failed"));
  }
};

export const getStatus = async (jobId) => {
  try {
    return await api.get(`/status/${jobId}/`);
  } catch (error) {
    throw new Error(extractError(error, "Status check failed"));
  }
};

export const removeBg = async (jobId) => {
  try {
    return await api.post(`/remove-bg/${jobId}/`);
  } catch (error) {
    throw new Error(extractError(error, "Background removal failed"));
  }
};

export const applyStyle = async (jobId, payload) => {
  try {
    return await api.post(`/apply-style/${jobId}/`, payload);
  } catch (error) {
    throw new Error(extractError(error, "Style application failed"));
  }
};

export const enhanceFace = async (jobId) => {
  try {
    return await api.post(`/enhance-face/${jobId}/`);
  } catch (error) {
    throw new Error(extractError(error, "Face enhancement failed"));
  }
};

export const getResultUrl = (jobId) => {
  return `${API_BASE_URL}/result/${jobId}/`;
};

export const getResultBlob = async (jobId) => {
  try {
    const response = await api.get(`/result/${jobId}/`, {
      responseType: "blob",
    });

    return response.data;
  } catch (error) {
    throw new Error(extractError(error, "Failed to load result preview"));
  }
};

export const downloadResult = async (jobId, filename = `result_${jobId}.png`) => {
  try {
    const response = await api.get(`/result/${jobId}/`, {
      responseType: "blob",
    });

    const url = window.URL.createObjectURL(new Blob([response.data]));

    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    link.parentNode.removeChild(link);
    window.URL.revokeObjectURL(url);
  } catch (error) {
    throw new Error(extractError(error, "Download failed"));
  }
};
