import axios from "axios";
import { initialLang } from "./i18n/core";

export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";

const api = axios.create({
  baseURL: API_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Add token to requests
api.interceptors.request.use((config) => {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    // The API answers (errors, exports, certificates) in the language the person is using.
    config.headers["Accept-Language"] = initialLang();
  }
  // Files: let the browser write the multipart header with its boundary. Left as JSON (the
  // default above), axios would turn the form into JSON and the server would see no file.
  if (typeof FormData !== "undefined" && config.data instanceof FormData) {
    config.headers.delete?.("Content-Type");
  }
  return config;
});

// Handle token expiration (but don't force full reloads on login failures)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const requestUrl: string = error.config?.url || "";

      // For login endpoint, let the page handle the error (show toast, etc.)
      if (requestUrl.includes("/auth/login")) {
        return Promise.reject(error);
      }

      if (typeof window !== "undefined") {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        localStorage.removeItem("permissions");
        if (!window.location.pathname.startsWith("/login")) window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

export default api;
