/**
 * The retry timing every Moreflow SDK shares: the server's `Retry-After` delay
 * and a jittered exponential backoff that stops waiting the moment the caller aborts.
 */
/**
 * Seconds from a `Retry-After` header: delta seconds (`120`) or an HTTP date.
 * A blank, malformed or negative value is `undefined`; a date in the past is `0`.
 */
export declare function parseRetryAfterSeconds(header: string | null | undefined, now?: number): number | undefined;
/** A structured retry delay in seconds (for example `details.retryAfterSeconds`); anything else is `undefined`. */
export declare function retryDelaySeconds(value: unknown): number | undefined;
/** The server's delay from the header, else from the error details. */
export declare function retryAfterSecondsFrom(header: string | null | undefined, details: Record<string, unknown>): number | undefined;
export interface RetryDelayInput {
    /** Zero-based number of the attempt that just failed. */
    attempt: number;
    baseDelayMs: number;
    maxDelayMs: number;
    /** The server's delay; used as-is (capped) instead of the backoff. */
    retryAfterSeconds?: number | undefined;
    /** Returns [0, 1); defaults to `Math.random` (jitter needs no cryptographic randomness). */
    random?: (() => number) | undefined;
}
/**
 * Milliseconds to wait before the next attempt: the server's `Retry-After` when present,
 * else full-jitter exponential backoff between half and all of `baseDelayMs * 2^attempt`.
 * Never more than `maxDelayMs`.
 */
export declare function retryDelayMs(input: RetryDelayInput): number;
/**
 * Waits `milliseconds`, or rejects with the signal's reason as soon as it aborts
 * (immediately when it already has). Clears its timer either way.
 */
export declare function abortableSleep(milliseconds: number, signal?: AbortSignal | undefined): Promise<void>;
