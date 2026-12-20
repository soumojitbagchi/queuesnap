type Variant = "page" | "dashboard" | "discovery" | "details" | "auth" | "compact" | "list";

function Lines({ count = 3 }: { count?: number }) {
  return <div className="skeleton-lines">{Array.from({ length: count }, (_, i) => <span className={`skeleton-bar skeleton-line skeleton-line-${i + 1}`} key={i} />)}</div>;
}

export function LoadingSkeleton({ variant = "page", label = "Loading…" }: { variant?: Variant; label?: string }) {
  return <div className={`skeleton skeleton-${variant}`} role="status" aria-label={label}>
    <span className="skeleton-label">{label}</span>
    <div aria-hidden="true">
      {(variant === "compact" || variant === "list") ? <div className="skeleton-card"><Lines count={variant === "list" ? 3 : 2} /></div>
        : variant === "auth" ? <div className="skeleton-card skeleton-auth-card"><span className="skeleton-bar skeleton-heading" /><Lines count={2} /><span className="skeleton-bar skeleton-input" /><span className="skeleton-bar skeleton-input" /><span className="skeleton-bar skeleton-button" /></div>
        : variant === "discovery" ? <><span className="skeleton-bar skeleton-heading" /><Lines count={2} /><span className="skeleton-bar skeleton-input" /><div className="skeleton-columns"><span className="skeleton-bar skeleton-map" /><div className="skeleton-stack"><div className="skeleton-card"><Lines /></div><div className="skeleton-card"><Lines /></div></div></div></>
        : variant === "dashboard" || variant === "details" ? <><span className="skeleton-bar skeleton-eyebrow" /><span className="skeleton-bar skeleton-heading" /><Lines count={2} /><div className="skeleton-columns"><div className="skeleton-card skeleton-panel"><Lines /><div className="skeleton-card"><Lines count={2} /></div></div><div className="skeleton-card skeleton-aside"><Lines /></div></div></>
        : <><span className="skeleton-bar skeleton-eyebrow" /><span className="skeleton-bar skeleton-heading" /><Lines count={2} /><div className="skeleton-columns"><div className="skeleton-card skeleton-panel"><Lines /><span className="skeleton-bar skeleton-button" /></div><div className="skeleton-card skeleton-panel"><Lines /><span className="skeleton-bar skeleton-button" /></div></div></>}
    </div>
  </div>;
}

export function PageLoading({ variant = "page", label }: { variant?: Variant; label?: string }) {
  return <div className="site-shell"><header className="site-header"><span className="wordmark">xflow<span>.</span></span></header><main className="skeleton-page-main"><LoadingSkeleton variant={variant} label={label} /></main><footer className="site-footer"><span>One platform. Two different experiences.</span><span>Made for time well spent.</span></footer></div>;
}
