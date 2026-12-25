/**
 * The experiments of the current page view (docs/growth-loop.md G6, docs/website-analytics.md §7.3).
 * The served tracker keeps the page's assignments in memory (`getAssignments`), and a hosted form,
 * chatbot or booking page read returns its own `experiment: { key, variant }`. Everything here is kept
 * in memory for the page view: nothing is read from or written to storage, with or without consent,
 * so an SDK may send the assignments without the visitor's consent. Nothing here throws, and on a
 * server (no `window`) nothing is recorded.
 */
/** An experiment variant the visitor saw on the page: `{ experiment, variant }`. */
export type PageExperimentAssignment = {
    experiment: string;
    variant: string;
};
/**
 * The page's assignments, or [] on the server, without the tracker, and on any error. Never throws.
 */
export declare function pageExperimentAssignments(): PageExperimentAssignment[];
/**
 * The page view's visitor key: a random id kept in memory only, never stored, shared by every
 * Moreflow SDK bundle in this module instance. `undefined` on a server or without Web Crypto.
 */
export declare function pageVisitorKey(): string | undefined;
/** Reads a response's `experiment`; anything that is not `{ key, variant }` strings is no assignment. */
export declare function experimentFromResponse(body: unknown): PageExperimentAssignment | null;
/** The assignment of each rendered surface (form, chatbot, meeting type), by its id, for the page view. */
export declare function createExperimentRegistry(): {
    /** Keeps the surface's assignment; null or undefined (no experiment) forgets it. */
    remember(id: string, experiment: PageExperimentAssignment | null | undefined): void;
    get(id: string): PageExperimentAssignment | undefined;
};
/**
 * Records the exposure through the served tracker once per page view, surface and variant. Before the
 * tracker has loaded, the command goes on the loader's `moreflowAnalytics.q` queue, which the tracker
 * replays. Without a window or a tracker stub, nothing is recorded. Never throws.
 */
export declare function trackPageExposure(surface: string, experiment: PageExperimentAssignment): void;
/** The surface's own assignment first, then the page's; one entry per experiment key (the first wins). */
export declare function mergeExperimentVariants(surfaceAssignment: PageExperimentAssignment | undefined, pageAssignments: readonly PageExperimentAssignment[]): PageExperimentAssignment[];
