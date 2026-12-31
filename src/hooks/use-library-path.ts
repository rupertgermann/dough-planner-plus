import { useLocation } from "react-router-dom";

export function useLibraryPath() {
  const { state, pathname, search } = useLocation();
  if (pathname === "/") return "/" + search;
  const path = state?.library;
  return typeof path === "string" && path.startsWith("/?") ? path : "/";
}
