// In-app navigation without a page reload. src/App.tsx listens and picks the member or merchant app.

export function navigate(path: string): void {
  if (window.location.pathname === path) return;
  window.history.pushState(null, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}
