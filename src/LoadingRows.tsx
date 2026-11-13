import { SkeletonBlock } from "@cosign/ui/SkeletonBlock";
export function LoadingRows({ label = "Loading", kind = "messages", count = 5 }: { label?: string; kind?: string; count?: number }) {
  return <div className={"loading-rows loading-" + kind} role="status" aria-label={label} aria-busy="true">
    {Array.from({ length: count }, (_, index) => <div className="loading-row" key={index}>
      <SkeletonBlock className="loading-avatar" corners="lg" />
      <div className="loading-copy"><SkeletonBlock className="loading-name" corners="sm" /><SkeletonBlock className={"loading-line line-" + index % 3} corners="sm" />{kind !== "people" && <SkeletonBlock className="loading-line short" corners="sm" />}</div>
    </div>)}
  </div>;
}
