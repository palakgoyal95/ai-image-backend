import axios from "axios";

const API = axios.create({
  baseURL: "http://127.0.0.1:8000/api",
});

export const uploadImage = (file) => {
  const formData = new FormData();
  formData.append("image", file);

  return API.post("/upload/", formData);
};

export const getStatus = (jobId) =>
  API.get(`/status/${jobId}/`);

export const removeBg = (jobId) =>
  API.post(`/remove-bg/${jobId}/`);

export const getResultUrl = (jobId) =>
  `http://127.0.0.1:8000/api/result/${jobId}/`;