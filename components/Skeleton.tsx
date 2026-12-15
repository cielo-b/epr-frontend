import { Loading, Skeleton } from "./ui";

export { Skeleton };

/** Loading placeholder for a table area. */
export function TableSkeleton(_: { rows?: number; columns?: number }) {
    return (
        <div className="rounded-panel border border-line bg-surface">
            <Loading />
        </div>
    );
}
