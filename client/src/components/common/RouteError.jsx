import { useEffect } from "react";
import { Link, useRouteError, isRouteErrorResponse } from "react-router-dom";
import { RefreshCw, TriangleAlert } from "lucide-react";
import Container from "./Container";
import Button from "./Button";

/**
 * Route-level error element. Without one, any render-time throw — most
 * commonly a chunk-load failure after a deploy, since every route is lazy —
 * blanks the entire page with no way to recover.
 */
export default function RouteError() {
  const error = useRouteError();

  // A failed dynamic import means the user is holding stale HTML that points
  // at chunks which no longer exist. A reload fetches the current build.
  const isChunkError =
    /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i
      .test(error?.message || "");

  const status = isRouteErrorResponse(error) ? error.status : null;

  // Stale chunks are fixed by a reload, so do it once automatically. The
  // session flag (per URL) stops a loop if the module is genuinely broken —
  // the second failure falls through to the manual "Reload page" screen.
  useEffect(() => {
    if (!isChunkError) return;
    const key = "cholan.chunkReload";
    const here = window.location.href;
    if (sessionStorage.getItem(key) === here) return;
    sessionStorage.setItem(key, here);
    window.location.reload();
  }, [isChunkError]);

  return (
    <Container className="py-20">
      <div className="mx-auto max-w-md text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-danger">
          <TriangleAlert className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-ink">
          {isChunkError ? "A new version is available" : status === 404 ? "Page not found" : "Something went wrong"}
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          {isChunkError
            ? "The site was updated while this page was open. Reload to get the latest version."
            : status === 404
              ? "We couldn't find the page you're looking for."
              : "This page ran into an unexpected error. Reloading usually fixes it."}
        </p>

        <div className="mt-5 flex items-center justify-center gap-3">
          <Button onClick={() => window.location.reload()} leftIcon={<RefreshCw className="h-4 w-4" />}>
            Reload page
          </Button>
          <Link to="/" className="btn-outline btn-md">Go home</Link>
        </div>

        {import.meta.env.DEV && error?.message && (
          <pre className="mt-6 overflow-x-auto rounded-lg bg-surface-muted p-3 text-left text-xs text-ink-secondary">
            {error.message}
          </pre>
        )}
      </div>
    </Container>
  );
}
